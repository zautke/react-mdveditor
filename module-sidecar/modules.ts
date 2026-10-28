/**
 * Module service — turns a bare npm specifier into a browser-evaluable
 * CommonJS bundle, installing the package locally on first use.
 *
 *   1. Validate the specifier (it arrives from the browser — trust boundary).
 *   2. Resolve it with Node's module resolution against the cache directory.
 *      Packages that are not installed are `pnpm add`ed there, batched.
 *   3. Bundle it with esbuild as CommonJS, leaving the caller's peers (React)
 *      as `require()` calls so the caller supplies its own single instance.
 *   4. Cache the bundle on disk, keyed by specifier, externals and the
 *      installed package version.
 */

import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { promisify } from 'node:util'
import { build } from 'esbuild'

const execFileAsync = promisify(execFile)

/** Bump when bundling logic changes, so stale cached bundles are rebuilt. */
const BUNDLER_REVISION = '3'

/** An error carrying the HTTP status the server should answer with. */
export class ModuleError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface ParsedSpecifier {
  specifier: string
  packageName: string
}

const NAME_SEGMENT = '[A-Za-z0-9][A-Za-z0-9._~-]*'
const SPECIFIER_RE = new RegExp(
  `^((?:@${NAME_SEGMENT}/)?${NAME_SEGMENT})((?:/[A-Za-z0-9._~@+-]+)*)$`,
)

/**
 * Accepts only bare npm specifiers (`pkg`, `@scope/pkg`, either with a
 * subpath). Rejects paths, URLs, `..` segments and anything a shell or the
 * filesystem could misread — the package name is passed to `pnpm add`.
 */
export function parseSpecifier(specifier: string): ParsedSpecifier {
  const match = SPECIFIER_RE.exec(specifier)
  if (!match || match[2].split('/').some((segment) => segment === '.' || segment === '..')) {
    throw new ModuleError(400, `Invalid module specifier: '${specifier}'`)
  }
  return { specifier, packageName: match[1] }
}

/**
 * Installs packages into the cache directory with pnpm (the org's package
 * manager), in one run:
 * - `--ignore-scripts`: preview packages come from the browser; no lifecycle code runs.
 * - hoisted node_modules: loosely declared packages bundle the way they do from npm.
 * - the content-addressed store lives inside the cache, on the same filesystem,
 *   so packages shared between installs are hardlinked, not re-downloaded.
 * - `--ignore-workspace`: a cache dir inside a pnpm workspace (a native run
 *   from the repo) must never install into the workspace root.
 * - `--loglevel=error`: quiet on success, but the failure reason reaches the 502.
 * No shell: on Windows pnpm is a `.cmd` shim, so corepack's pnpm entry is run
 * with this Node binary instead (corepack ships with Node).
 */
export async function pnpmInstall(packageNames: string[], cacheDir: string): Promise<void> {
  const args = [
    'add', '--ignore-scripts', '--ignore-workspace', '--loglevel=error', '--config.node-linker=hoisted',
    '--store-dir', join(cacheDir, '.pnpm-store'), ...packageNames,
  ]
  const [command, commandArgs] =
    process.platform === 'win32'
      ? [process.execPath, [join(dirname(process.execPath), 'node_modules/corepack/dist/pnpm.js'), ...args]]
      : ['pnpm', args]
  await execFileAsync(command, commandArgs, {
    cwd: cacheDir,
    maxBuffer: 16 * 1024 * 1024,
    timeout: INSTALL_TIMEOUT_MS,
  }).catch((err: { stdout?: string; stderr?: string; message: string }) => {
    // pnpm prints its errors (ERR_PNPM_FETCH_404, …) to stdout; execFile's
    // message only carries stderr.
    throw new Error(String(err.stdout || err.stderr || '').trim() || err.message)
  })
}

/** How long a cold miss waits for the page's other parallel misses to arrive. */
const BATCH_WINDOW_MS = 50
/** A stalled registry must fail the waiting previews, not hold them forever. */
const INSTALL_TIMEOUT_MS = 120_000

export interface ModuleServiceOptions {
  cacheDir: string
  install?: (packageNames: string[], cacheDir: string) => Promise<void>
}

type Waiter = { resolve: () => void; reject: (err: unknown) => void }

export function createModuleService({ cacheDir, install = pnpmInstall }: ModuleServiceOptions) {
  const manifest = join(cacheDir, 'package.json')
  const bundleDir = join(cacheDir, '.bundles')
  mkdirSync(bundleDir, { recursive: true })
  if (!existsSync(manifest)) writeFileSync(manifest, '{ "private": true }\n')

  // One pnpm run at a time in the cache dir (it owns package.json and the
  // lockfile there). Misses are collected for BATCH_WINDOW_MS, and misses that
  // arrive while a run is going are installed together in the next run — a
  // document's imports cost one install, not the sum of serial ones.
  let pending = new Map<string, Waiter[]>()
  let draining = false

  function requestInstall(packageName: string): Promise<void> {
    return new Promise((resolve, reject) => {
      pending.set(packageName, [...(pending.get(packageName) ?? []), { resolve, reject }])
      if (!draining) void drain()
    })
  }

  async function installBatch(names: string[]): Promise<Map<string, unknown>> {
    const failures = new Map<string, unknown>()
    try {
      await install(names, cacheDir)
    } catch (err) {
      if (names.length === 1) failures.set(names[0], err)
      // One bad name (a typo'd import) fails the whole pnpm run; retry the rest
      // one by one so the valid packages still install.
      else for (const name of names) {
        try { await install([name], cacheDir) } catch (single) { failures.set(name, single) }
      }
    }
    return failures
  }

  async function drain(): Promise<void> {
    draining = true
    try {
      while (pending.size > 0) {
        await new Promise((r) => setTimeout(r, BATCH_WINDOW_MS))
        const batch = pending
        pending = new Map()
        try {
          const names = [...batch.keys()].filter((name) => installedVersion(name) === null)
          const failures = names.length > 0 ? await installBatch(names) : new Map<string, unknown>()
          for (const [name, waiters] of batch) {
            for (const w of waiters) {
              if (failures.has(name)) w.reject(failures.get(name))
              else w.resolve()
            }
          }
        } catch (err) {
          // e.g. a half-written package.json: fail this batch, keep serving.
          for (const waiters of batch.values()) for (const w of waiters) w.reject(err)
        }
      }
    } finally {
      draining = false
    }
  }

  function installedVersion(packageName: string): string | null {
    const pkgJson = join(cacheDir, 'node_modules', packageName, 'package.json')
    if (!existsSync(pkgJson)) return null
    return (JSON.parse(readFileSync(pkgJson, 'utf8')) as { version?: string }).version ?? '0'
  }

  /**
   * Node's resolver decides whether the specifier is satisfiable. A package
   * that is absent is installed (once, even under concurrent requests); a
   * subpath that an installed package does not have is a 404.
   */
  async function ensureResolvable({
    specifier,
    packageName,
  }: ParsedSpecifier): Promise<{ version: string; importOnly: boolean }> {
    const resolve = () => createRequire(manifest).resolve(specifier)

    if (installedVersion(packageName) === null) {
      try {
        await requestInstall(packageName)
      } catch (err) {
        throw new ModuleError(502, `pnpm add ${packageName} failed: ${(err as Error).message}`)
      }
    }

    const version = installedVersion(packageName)
    if (version === null) throw new ModuleError(404, `Package not found: '${packageName}'`)

    try {
      resolve()
      return { version, importOnly: false }
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      // ESM-only exports maps have no "require" condition; the package and
      // subpath exist, and the bundle entry must import them (see bundle()).
      if (code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') {
        throw new ModuleError(404, `Cannot resolve '${specifier}': ${(err as Error).message}`)
      }
      return { version, importOnly: true }
    }
  }

  async function bundle(specifier: string, external: string[], importOnly: boolean): Promise<string> {
    // Exact-match externals. esbuild's `external` option also swallows
    // subpaths ('react-dom' would externalize 'react-dom/client', leaving a
    // bundle that only requires itself), and the entry is never its own peer.
    const peers = new Set(external.filter((peer) => peer !== specifier))
    const result = await build({
      // A require() entry keeps CommonJS packages' exports exactly as they
      // are. Import-only packages need an ESM entry so esbuild resolves them
      // with the "import" condition; it emits __esModule interop either way.
      stdin: importOnly
        ? {
            contents: `import * as ns from ${JSON.stringify(specifier)}
export * from ${JSON.stringify(specifier)}
export default ns.default`,
            resolveDir: cacheDir,
            sourcefile: 'entry.mjs',
          }
        : {
            contents: `module.exports = require(${JSON.stringify(specifier)})`,
            resolveDir: cacheDir,
            sourcefile: 'entry.cjs',
          },
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'browser',
      target: 'es2022',
      minify: true,
      plugins: [
        {
          name: 'exact-externals',
          setup(onBuild) {
            onBuild.onResolve({ filter: /.*/ }, (args) =>
              peers.has(args.path) ? { path: args.path, external: true } : undefined,
            )
          },
        },
      ],
      // ponytail: package CSS is dropped; inject it if a package ever needs it.
      loader: { '.css': 'empty' },
      define: { 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
      logLevel: 'silent',
    }).catch((err: Error) => {
      throw new ModuleError(422, `Bundling '${specifier}' failed: ${err.message}`)
    })
    return result.outputFiles[0].text
  }

  async function getBundle(specifier: string, external: string[]): Promise<string> {
    const parsed = parseSpecifier(specifier)
    for (const peer of external) parseSpecifier(peer)

    const { version, importOnly } = await ensureResolvable(parsed)
    const key = createHash('sha1')
      .update(`${BUNDLER_REVISION}|${specifier}|${[...external].sort().join(',')}|${version}`)
      .digest('hex')
    const cached = join(bundleDir, `${key}.js`)
    if (existsSync(cached)) return readFileSync(cached, 'utf8')

    const code = await bundle(specifier, external, importOnly)
    writeFileSync(cached, code)
    return code
  }

  return { getBundle }
}

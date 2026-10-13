/**
 * Module service — turns a bare npm specifier into a browser-evaluable
 * CommonJS bundle, installing the package locally on first use.
 *
 *   1. Validate the specifier (it arrives from the browser — trust boundary).
 *   2. Resolve it with Node's module resolution against the cache directory.
 *      A package that is not installed is `npm install`ed there.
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
 * filesystem could misread — the package name is passed to `npm install`.
 */
export function parseSpecifier(specifier: string): ParsedSpecifier {
  const match = SPECIFIER_RE.exec(specifier)
  if (!match || match[2].split('/').some((segment) => segment === '.' || segment === '..')) {
    throw new ModuleError(400, `Invalid module specifier: '${specifier}'`)
  }
  return { specifier, packageName: match[1] }
}

/**
 * Installs one package into the cache directory, lifecycle scripts off, no
 * shell. Windows ships npm as `npm.cmd`, which only runs through a shell, so
 * there npm's own CLI script is run with this Node binary instead.
 */
export async function npmInstall(packageName: string, cacheDir: string): Promise<void> {
  const args = ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save', packageName]
  const [command, commandArgs] =
    process.platform === 'win32'
      ? [process.execPath, [join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), ...args]]
      : ['npm', args]
  await execFileAsync(command, commandArgs, { cwd: cacheDir })
}

export interface ModuleServiceOptions {
  cacheDir: string
  install?: (packageName: string, cacheDir: string) => Promise<void>
}

export function createModuleService({ cacheDir, install = npmInstall }: ModuleServiceOptions) {
  const manifest = join(cacheDir, 'package.json')
  const bundleDir = join(cacheDir, '.bundles')
  mkdirSync(bundleDir, { recursive: true })
  if (!existsSync(manifest)) writeFileSync(manifest, '{ "private": true }\n')

  // ponytail: one global install lock — npm must not run twice in one
  // directory. Per-package locks if install throughput ever matters.
  let installQueue: Promise<unknown> = Promise.resolve()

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
      const run = installQueue.then(async () => {
        if (installedVersion(packageName) === null) await install(packageName, cacheDir)
      })
      installQueue = run.catch(() => undefined)
      try {
        await run
      } catch (err) {
        throw new ModuleError(502, `npm install ${packageName} failed: ${(err as Error).message}`)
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

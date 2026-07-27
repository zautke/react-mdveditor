const DEFAULT_TIMEOUT_MS = 3_000
const DEFAULT_STARTUP_WAIT_MS = 60_000
const DEFAULT_RETRY_DELAY_MS = 1_000

/**
 * Single-shot readiness probe. Rejects on the first failure — use it when the
 * sidecar is already expected to be up (host workflows, tests).
 */
export async function assertSidecarHealthy(origin, {
  fetchImpl = fetch,
  timeoutMs = Number.parseInt(process.env.MDE_DB_HEALTH_TIMEOUT_MS ?? '', 10) || DEFAULT_TIMEOUT_MS,
} = {}) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetchImpl(`${origin}/health`, { signal: controller.signal })
    const payload = await response.json().catch(() => null)
    if (!response.ok || payload?.status !== 'ready' || payload?.database !== 'ready') {
      throw new Error(`Database sidecar at ${origin} is not ready`)
    }
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Retrying readiness gate for dev-server startup.
 *
 * WHY THIS EXISTS: vite.config.ts awaits this while loading the config, so a
 * rejection kills the dev server before it binds. Under `restart: unless-stopped`
 * that turns one unlucky probe into an unbounded crash loop. The single-shot
 * probe is only safe when the sidecar is guaranteed up, and it is not: compose
 * `depends_on: service_healthy` orders `compose up`, but the Docker daemon
 * restarts containers by restart POLICY alone, so on a daemon/machine restart
 * frontend-dev routinely races ahead of db-sidecar.
 *
 * Retries until `totalWaitMs` elapses, then rejects — a genuinely missing or
 * misconfigured sidecar still fails loudly, it just no longer loses the race.
 */
export async function waitForSidecarHealthy(origin, {
  fetchImpl = fetch,
  timeoutMs = Number.parseInt(process.env.MDE_DB_HEALTH_TIMEOUT_MS ?? '', 10) || DEFAULT_TIMEOUT_MS,
  totalWaitMs = Number.parseInt(process.env.MDE_DB_HEALTH_WAIT_MS ?? '', 10) || DEFAULT_STARTUP_WAIT_MS,
  retryDelayMs = DEFAULT_RETRY_DELAY_MS,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  onRetry = undefined,
} = {}) {
  const deadline = now() + totalWaitMs
  let attempt = 0
  let lastError

  for (;;) {
    attempt += 1
    try {
      await assertSidecarHealthy(origin, { fetchImpl, timeoutMs })
      return
    } catch (error) {
      lastError = error
      if (now() >= deadline) break
      onRetry?.({ attempt, error })
      await sleep(retryDelayMs)
    }
  }

  throw new Error(
    `Database sidecar at ${origin} did not become ready within ${totalWaitMs}ms ` +
      `(${attempt} attempt${attempt === 1 ? '' : 's'}): ${lastError?.message ?? lastError}`,
  )
}

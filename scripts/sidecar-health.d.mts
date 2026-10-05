export declare function assertSidecarHealthy(
  origin: string,
  options?: {
    fetchImpl?: typeof fetch
    timeoutMs?: number
  },
): Promise<void>

export declare function waitForSidecarHealthy(
  origin: string,
  options?: {
    fetchImpl?: typeof fetch
    timeoutMs?: number
    totalWaitMs?: number
    retryDelayMs?: number
    now?: () => number
    sleep?: (ms: number) => Promise<void>
    onRetry?: (info: { attempt: number; error: Error }) => void
  },
): Promise<void>

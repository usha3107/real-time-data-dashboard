/**
 * Executes an asynchronous function with exponential backoff retries.
 *
 * @param fn - The asynchronous function to execute.
 * @param maxAttempts - Maximum number of retry attempts before giving up.
 * @param baseDelayMs - The initial delay in milliseconds before the first retry.
 * @param onRetry - Optional callback triggered on each retry attempt.
 * @returns The resolved value of the function.
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts: number,
  baseDelayMs: number,
  onRetry?: (attempt: number, maxAttempts: number, error: any, delayMs: number) => void
): Promise<T> {
  let attempt = 0;

  while (true) {
    attempt++;
    try {
      return await fn();
    } catch (error: any) {
      if (attempt >= maxAttempts) {
        console.error(`[Retry] All ${maxAttempts} retry attempts exhausted. Final failure error:`, error);
        throw error;
      }

      // Calculate exponential backoff delay: baseDelayMs * 2 ^ (attempt - 1)
      const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
      
      console.warn(
        `[Retry] Attempt ${attempt}/${maxAttempts} failed. Retrying in ${delayMs}ms. Error: ${error?.message || error}`
      );

      if (onRetry) {
        onRetry(attempt, maxAttempts, error, delayMs);
      }

      // Wait before next attempt
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
}

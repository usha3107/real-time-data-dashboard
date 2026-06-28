import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { withRetry } from '../src/utils/Retry';

describe('withRetry Utility', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should resolve immediately if the function succeeds on the first attempt', async () => {
    const fn = vi.fn().mockResolvedValue('success-data');
    const resultPromise = withRetry(fn, 3, 500);

    // Should resolve immediately since it succeeds
    await expect(resultPromise).resolves.toBe('success-data');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should retry up to maxAttempts on failure and then throw the final error', async () => {
    const error = new Error('Network error');
    const fn = vi.fn().mockRejectedValue(error);

    const resultPromise = withRetry(fn, 3, 100);
    // Assign assertion to register catch handler before advancing timers
    const assertion = expect(resultPromise).rejects.toThrow('Network error');

    // Run ticks to process 1st attempt failure
    await vi.runAllTicks();
    // Advance timers by 1st delay (100ms) to trigger 2nd attempt
    await vi.advanceTimersByTimeAsync(100);
    // Advance timers by 2nd delay (200ms) to trigger 3rd attempt
    await vi.advanceTimersByTimeAsync(200);

    await assertion;
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('should calculate exponential backoff delay correctly (baseDelayMs * 2^(attempt-1))', async () => {
    const fn = vi.fn()
      .mockRejectedValueOnce(new Error('Fail 1'))
      .mockRejectedValueOnce(new Error('Fail 2'))
      .mockResolvedValueOnce('resolved-on-3rd');

    const onRetry = vi.fn();
    const baseDelayMs = 500;
    
    const resultPromise = withRetry(fn, 4, baseDelayMs, onRetry);

    // Attempt 1: fails immediately. schedules retry in 500ms
    await vi.runAllTicks();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();

    // Advance 500ms to trigger Attempt 2
    await vi.advanceTimersByTimeAsync(500);
    expect(fn).toHaveBeenCalledTimes(2);
    // onRetry callback is triggered for the first failed attempt (before retry delay)
    expect(onRetry).toHaveBeenCalledWith(1, 4, expect.any(Error), 500);

    // Attempt 2: fails. schedules retry in 1000ms (500 * 2^1)
    await vi.runAllTicks();
    // Advance 1000ms to trigger Attempt 3
    await vi.advanceTimersByTimeAsync(1000);
    
    expect(fn).toHaveBeenCalledTimes(3);
    expect(onRetry).toHaveBeenLastCalledWith(2, 4, expect.any(Error), 1000);

    // Attempt 3 succeeds and resolves
    await expect(resultPromise).resolves.toBe('resolved-on-3rd');
  });
});

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CircuitBreaker } from '../src/utils/CircuitBreaker';

describe('CircuitBreaker Class', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should start in CLOSED state and execute function successfully', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 5000 });
    const fn = vi.fn().mockResolvedValue('data');

    expect(cb.getState()).toBe('CLOSED');
    const result = await cb.execute(fn);

    expect(result).toBe('data');
    expect(fn).toHaveBeenCalledTimes(1);
    expect(cb.getFailureCount()).toBe(0);
  });

  it('should trip to OPEN after failureThreshold consecutive failures', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 3, resetTimeoutMs: 5000 });
    const fn = vi.fn().mockRejectedValue(new Error('fail'));

    // 1st failure
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    expect(cb.getState()).toBe('CLOSED');
    expect(cb.getFailureCount()).toBe(1);

    // 2nd failure
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    expect(cb.getState()).toBe('CLOSED');
    expect(cb.getFailureCount()).toBe(2);

    // 3rd failure - should trip the circuit to OPEN
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    expect(cb.getState()).toBe('OPEN');
    expect(cb.getFailureCount()).toBe(3);
  });

  it('should fast-fail when state is OPEN without invoking the protected function', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 5000 });
    const fn = vi.fn().mockRejectedValue(new Error('fail'));

    // Trip the circuit
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    expect(cb.getState()).toBe('OPEN');

    // Reset calls spy count
    fn.mockClear();

    // Call while OPEN - should throw 'Circuit is OPEN' and not call fn
    const protectedFn = vi.fn().mockResolvedValue('success');
    await expect(cb.execute(protectedFn)).rejects.toThrow('Circuit is OPEN');
    
    expect(protectedFn).not.toHaveBeenCalled();
  });

  it('should transition to HALF_OPEN when resetTimeoutMs expires', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 5000 });
    const fn = vi.fn().mockRejectedValue(new Error('fail'));

    // Trip the circuit
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    expect(cb.getState()).toBe('OPEN');

    // Advance time by 4999ms (1ms short of timeout)
    await vi.advanceTimersByTimeAsync(4999);
    expect(cb.getState()).toBe('OPEN');

    // Advance 1ms more to expire the timeout
    await vi.advanceTimersByTimeAsync(1);
    
    // getState() checks and transitions lazily
    expect(cb.getState()).toBe('HALF_OPEN');
  });

  it('should transition to CLOSED if a trial request succeeds in HALF_OPEN', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 5000 });
    const fn = vi.fn().mockRejectedValue(new Error('fail'));

    // Trip the circuit
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    expect(cb.getState()).toBe('OPEN');

    // Wait for cooldown
    await vi.advanceTimersByTimeAsync(5000);
    expect(cb.getState()).toBe('HALF_OPEN');

    // Execute a successful request in HALF_OPEN
    const testFn = vi.fn().mockResolvedValue('trial-success');
    const result = await cb.execute(testFn);

    expect(result).toBe('trial-success');
    expect(cb.getState()).toBe('CLOSED');
    expect(cb.getFailureCount()).toBe(0);
  });

  it('should transition back to OPEN if a trial request fails in HALF_OPEN', async () => {
    const cb = new CircuitBreaker({ failureThreshold: 2, resetTimeoutMs: 5000 });
    const fn = vi.fn().mockRejectedValue(new Error('fail'));

    // Trip the circuit
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    await expect(cb.execute(fn)).rejects.toThrow('fail');
    expect(cb.getState()).toBe('OPEN');

    // Wait for cooldown
    await vi.advanceTimersByTimeAsync(5000);
    expect(cb.getState()).toBe('HALF_OPEN');

    // Execute a failing trial request in HALF_OPEN
    const testFn = vi.fn().mockRejectedValue(new Error('trial-failure'));
    await expect(cb.execute(testFn)).rejects.toThrow('trial-failure');

    expect(cb.getState()).toBe('OPEN');
    // Cooldown is set again
    expect(cb.getRemainingTimeoutMs()).toBe(5000);
  });
});

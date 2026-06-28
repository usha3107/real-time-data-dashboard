export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitBreakerOptions {
  failureThreshold: number; // e.g., 5 consecutive failures
  resetTimeoutMs: number;   // e.g., 30000ms (30 seconds)
  onStateChange?: (state: CircuitState) => void;
}

/**
 * A state machine that protects external calls from continuous failure.
 */
export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failureCount: number = 0;
  private nextAttemptTime: number = 0;

  constructor(private options: CircuitBreakerOptions) {}

  /**
   * Executes the provided function through the circuit breaker.
   */
  public async execute<T>(fn: () => Promise<T>): Promise<T> {
    const now = Date.now();

    // Check current state. If OPEN, check if resetTimeoutMs has passed.
    if (this.state === 'OPEN') {
      if (now >= this.nextAttemptTime) {
        this.transitionTo('HALF_OPEN');
      } else {
        // Fast fail: throw a "Circuit is OPEN" error immediately
        throw new Error('Circuit is OPEN');
      }
    }

    try {
      const result = await fn();
      
      // On Success: Reset failure count and transition to CLOSED.
      if (this.state === 'HALF_OPEN') {
        this.transitionTo('CLOSED');
      } else {
        this.failureCount = 0;
      }
      return result;
    } catch (error) {
      // On Failure: Increment failure count.
      this.failureCount++;
      
      // If HALF_OPEN fails, it trips back to OPEN immediately.
      // If CLOSED exceeds failureThreshold, it transitions to OPEN.
      if (this.state === 'HALF_OPEN' || this.failureCount >= this.options.failureThreshold) {
        this.transitionTo('OPEN');
      }
      
      throw error;
    }
  }

  /**
   * Internal helper to handle transitions and log them.
   */
  private transitionTo(newState: CircuitState) {
    const oldState = this.state;
    this.state = newState;
    
    if (newState === 'OPEN') {
      this.nextAttemptTime = Date.now() + this.options.resetTimeoutMs;
    } else if (newState === 'CLOSED') {
      this.failureCount = 0;
      this.nextAttemptTime = 0;
    } else if (newState === 'HALF_OPEN') {
      this.nextAttemptTime = 0;
    }

    console.log(`[CircuitBreaker] State transitioned from ${oldState} to ${newState}`);
    
    if (this.options.onStateChange) {
      this.options.onStateChange(newState);
    }
  }

  /**
   * Checks the current state, resolving any expired timeouts lazily.
   */
  public getState(): CircuitState {
    if (this.state === 'OPEN' && Date.now() >= this.nextAttemptTime) {
      this.transitionTo('HALF_OPEN');
    }
    return this.state;
  }

  /**
   * Gets the remaining time in milliseconds until the circuit tries to reset.
   */
  public getRemainingTimeoutMs(): number {
    if (this.state !== 'OPEN') return 0;
    return Math.max(0, this.nextAttemptTime - Date.now());
  }

  public getFailureCount(): number {
    return this.failureCount;
  }

  public getNextAttemptTime(): number {
    return this.nextAttemptTime;
  }
}

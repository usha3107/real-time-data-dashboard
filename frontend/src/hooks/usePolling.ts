import { useState, useEffect, useRef, useCallback } from 'react';
import { CircuitBreaker, CircuitState } from '../utils/CircuitBreaker';
import { withRetry } from '../utils/Retry';

export interface DataPoint {
  timestamp: number;
  value: number;
  metricName: string;
  status: string;
  host: string;
}

export interface RetryState {
  attempt: number;
  maxAttempts: number;
  errorMsg: string;
}

interface UsePollingProps {
  apiUrl: string;
  pollIntervalMs: number;
  maxRetries: number;
  baseDelayMs: number;
  failureThreshold: number;
  resetTimeoutMs: number;
  selectedMode: string;
}

export function usePolling({
  apiUrl,
  pollIntervalMs,
  maxRetries,
  baseDelayMs,
  failureThreshold,
  resetTimeoutMs,
  selectedMode,
}: UsePollingProps) {
  const [dataPoints, setDataPoints] = useState<DataPoint[]>([]);
  const [breakerState, setBreakerState] = useState<CircuitState>('CLOSED');
  const [retryState, setRetryState] = useState<RetryState | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [logs, setLogs] = useState<{ id: string; time: string; text: string; type: 'success' | 'warn' | 'error' | 'info' }[]>([]);

  // Logging utility
  const addLog = useCallback((text: string, type: 'success' | 'warn' | 'error' | 'info' = 'info') => {
    const time = new Date().toLocaleTimeString();
    const id = `${Date.now()}-${Math.random()}`;
    setLogs((prev) => [{ id, time, text, type }, ...prev].slice(0, 50)); // Limit to 50 logs
  }, []);

  // Persist CircuitBreaker across renders
  const breakerRef = useRef<CircuitBreaker | null>(null);
  if (!breakerRef.current) {
    breakerRef.current = new CircuitBreaker({
      failureThreshold,
      resetTimeoutMs,
      onStateChange: (state) => {
        setBreakerState(state);
        addLog(`[Circuit] State changed to ${state}`, state === 'CLOSED' ? 'success' : state === 'OPEN' ? 'error' : 'warn');
      },
    });
  }
  const breaker = breakerRef.current;

  // Manual or automatic poll function
  const triggerPoll = useCallback(async () => {
    setIsLoading(true);
    // Clear transient retry state on new execution
    setRetryState(null);

    const fetchData = async (): Promise<DataPoint> => {
      // Create client-side timeout of 2.5 seconds to detect server hang
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      try {
        const response = await fetch(`${apiUrl}?mode=${selectedMode}`, {
          signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        return await response.json();
      } catch (err: any) {
        clearTimeout(timeoutId);
        if (err.name === 'AbortError') {
          throw new Error('Connection timeout (2500ms exceeded)');
        }
        throw err;
      }
    };

    try {
      const data = await breaker.execute(async () => {
        return await withRetry(
          fetchData,
          maxRetries,
          baseDelayMs,
          (attempt, max, err, delay) => {
            setRetryState({ attempt, maxAttempts: max, errorMsg: err.message || String(err) });
            addLog(`[Retry] Attempt ${attempt}/${max} failed. Retrying in ${delay}ms...`, 'warn');
          }
        );
      });

      // Clear any errors & retry status on successful execution
      setLastError(null);
      setRetryState(null);
      setDataPoints((prev) => {
        const updated = [...prev, data];
        return updated.slice(-20); // Keep only the latest 20 data points
      });
      addLog(`[Fetch] Data successfully retrieved. Value: ${data.value}%`, 'success');
    } catch (err: any) {
      // Execution failed (either Circuit OPEN fast-fail or Max Retries Exhausted)
      const errorMsg = err.message || String(err);
      setLastError(errorMsg);
      setRetryState(null);
      
      if (errorMsg === 'Circuit is OPEN') {
        addLog(`[Circuit] Fast-failed request (Circuit is OPEN).`, 'error');
      } else {
        addLog(`[Fetch] Call failed: ${errorMsg}`, 'error');
      }
    } finally {
      setIsLoading(false);
    }
  }, [apiUrl, selectedMode, maxRetries, baseDelayMs, breaker, addLog]);

  // Handle setInterval polling
  useEffect(() => {
    // Initial fetch
    triggerPoll();

    const intervalId = setInterval(() => {
      // If the circuit is OPEN, check if we need to transition to HALF_OPEN
      // This allows the badge to update dynamically even between polling intervals
      const state = breaker.getState();
      setBreakerState(state);

      triggerPoll();
    }, pollIntervalMs);

    return () => clearInterval(intervalId);
  }, [triggerPoll, pollIntervalMs, breaker]);

  const clearLogs = useCallback(() => setLogs([]), []);

  return {
    dataPoints,
    breakerState,
    retryState,
    lastError,
    isLoading,
    logs,
    clearLogs,
    triggerPoll,
    breaker,
  };
}

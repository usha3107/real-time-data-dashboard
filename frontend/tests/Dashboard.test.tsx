import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Dashboard } from '../src/components/Dashboard';

// Mock Recharts ResponsiveContainer to prevent size-calculation errors in JSDOM
vi.mock('recharts', async (importOriginal) => {
  const original = await importOriginal<typeof import('recharts')>();
  return {
    ...original,
    ResponsiveContainer: ({ children }: any) => <div data-testid="mock-responsive-container">{children}</div>,
  };
});

describe('Dashboard Integration Test', () => {
  const mockApiData = {
    timestamp: 1719575000000,
    value: 58.7,
    metricName: 'Resource Utilization (%)',
    status: 'healthy',
    host: 'srv-prod-east-01',
  };

  beforeEach(() => {
    vi.useFakeTimers();

    // Directly assign to import.meta.env to ensure variables are stubbed correctly in test build
    import.meta.env.VITE_API_URL = 'http://localhost:5000/api/data';
    import.meta.env.VITE_POLL_INTERVAL_MS = '3000';
    import.meta.env.VITE_MAX_RETRIES = '2';
    import.meta.env.VITE_BASE_DELAY_MS = '50';
    import.meta.env.VITE_FAILURE_THRESHOLD = '2';
    import.meta.env.VITE_RESET_TIMEOUT_MS = '2000';

    // Silence logs during testing
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should render the dashboard layout and successfully load initial metrics', async () => {
    // Switch to real timers for this test so React Testing Library can resolve rendering normally
    vi.useRealTimers();

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => mockApiData,
    } as Response);

    render(<Dashboard />);

    // Wait a brief tick for the initial fetch to resolve and render
    await vi.waitFor(() => {
      expect(screen.getByText('58.7%')).toBeInTheDocument();
    });

    expect(screen.getByText('System Resource Monitor')).toBeInTheDocument();
    expect(screen.getByText('CLOSED (SYSTEM OK)')).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('should visually display retry attempts and transition to OPEN state upon consecutive failures', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Backend Crashed'));

    render(<Dashboard />);

    // Trigger first poll execution's initial attempt (t=0)
    await vi.runAllTicks();
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // After 1st failure, it should attempt retry 2 in VITE_BASE_DELAY_MS (50ms)
    // Let's advance timers by 50ms to run retry (t=50)
    await vi.advanceTimersByTimeAsync(50);
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // Both attempts of the first poll cycle fail. Failure count of CircuitBreaker becomes 1.
    // The second poll is scheduled in 3000ms.
    // We are at t=50ms, so we advance by 2950ms to hit t=3000ms.
    // This triggers the 2nd poll cycle's first attempt.
    await vi.advanceTimersByTimeAsync(2950);
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // 2nd poll cycle's first attempt fails. It schedules a retry in 50ms (at t=3050ms).
    // Let's advance by 50ms to trigger that retry.
    await vi.advanceTimersByTimeAsync(50);
    expect(fetchSpy).toHaveBeenCalledTimes(4);

    // Second poll cycle also fails completely. Failure count of CircuitBreaker becomes 2.
    // Since failureThreshold is 2, the circuit breaker trips to OPEN.
    // Advance timers by another 100ms to let all asynchronous rejections and React state hooks settle
    await vi.advanceTimersByTimeAsync(100);

    // Verify UI updates state badge and shows OPEN overlay
    expect(screen.getByText('OPEN (FAST-FAILING)')).toBeInTheDocument();
    expect(screen.getByText('Circuit Breaker Tripped (OPEN)')).toBeInTheDocument();
    expect(screen.getByText(/Network requests are blocked/i)).toBeInTheDocument();
  });
});

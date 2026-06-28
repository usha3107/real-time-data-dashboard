import React, { useState, useEffect, useRef } from 'react';
import { usePolling } from '../hooks/usePolling';
import { StatusBadge } from './StatusBadge';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Play, RotateCcw, AlertTriangle, Shield, Settings, Server, Terminal, Info } from 'lucide-react';

export const Dashboard: React.FC = () => {
  // Read config values from import.meta.env or default values
  const API_URL = (import.meta.env.VITE_API_URL as string) || 'http://localhost:5000/api/data';
  const POLL_INTERVAL = Number(import.meta.env.VITE_POLL_INTERVAL_MS) || 3000;
  const MAX_RETRIES = Number(import.meta.env.VITE_MAX_RETRIES) || 3;
  const BASE_DELAY = Number(import.meta.env.VITE_BASE_DELAY_MS) || 500;
  const FAILURE_THRESHOLD = Number(import.meta.env.VITE_FAILURE_THRESHOLD) || 3;
  const RESET_TIMEOUT = Number(import.meta.env.VITE_RESET_TIMEOUT_MS) || 10000;

  const [selectedMode, setSelectedMode] = useState<string>('success');
  const [remainingCooldown, setRemainingCooldown] = useState<number>(0);
  const logTerminalEndRef = useRef<HTMLDivElement>(null);

  // Invoke our custom polling hook
  const {
    dataPoints,
    breakerState,
    retryState,
    isLoading,
    logs,
    clearLogs,
    triggerPoll,
    breaker,
  } = usePolling({
    apiUrl: API_URL,
    pollIntervalMs: POLL_INTERVAL,
    maxRetries: MAX_RETRIES,
    baseDelayMs: BASE_DELAY,
    failureThreshold: FAILURE_THRESHOLD,
    resetTimeoutMs: RESET_TIMEOUT,
    selectedMode,
  });

  // Track Remaining OPEN cooldown countdown
  useEffect(() => {
    let timerId: any;
    if (breakerState === 'OPEN') {
      const updateCooldown = () => {
        const remaining = breaker.getRemainingTimeoutMs();
        setRemainingCooldown(Math.round(remaining / 1000));
        
        if (remaining > 0) {
          timerId = setTimeout(updateCooldown, 1000);
        } else {
          setRemainingCooldown(0);
        }
      };
      updateCooldown();
    } else {
      setRemainingCooldown(0);
    }
    return () => clearTimeout(timerId);
  }, [breakerState, breaker]);

  // Handle auto-scrolling log terminal
  useEffect(() => {
    if (logTerminalEndRef.current && typeof logTerminalEndRef.current.scrollIntoView === 'function') {
      logTerminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  // Sync mode changes with the backend mock API globally
  const handleModeChange = async (mode: string) => {
    setSelectedMode(mode);
    try {
      await fetch(API_URL.replace('/api/data', '/api/mode'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode }),
      });
    } catch (err) {
      console.error('Failed to sync mode with backend:', err);
    }
  };

  const currentVal = dataPoints[dataPoints.length - 1]?.value ?? '--';

  return (
    <div className="dashboard-grid">
      {/* Top Header Card */}
      <header className="glass-panel header-card">
        <div className="header-info">
          <h1>System Resource Monitor</h1>
          <p className="subtitle">Resilient live telemetry using Circuit Breaker & Exponential Backoff</p>
        </div>
        <div className="header-status">
          <span className="api-endpoint-text">
            <Server size={14} style={{ marginRight: '4px' }} />
            {API_URL}
          </span>
          <StatusBadge state={breakerState} />
        </div>
      </header>

      {/* KPI Stats Row */}
      <div className="stats-row">
        <div className="glass-panel stat-card">
          <div className="stat-label">Utilization</div>
          <div className={`stat-value ${breakerState === 'OPEN' ? 'error-text' : 'primary-text'}`}>
            {breakerState === 'OPEN' ? 'OFFLINE' : `${currentVal}%`}
          </div>
          <div className="stat-desc">
            {dataPoints.length > 0 ? `Latest data from ${dataPoints[dataPoints.length - 1].host}` : 'Awaiting data...'}
          </div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-label">Circuit Failures</div>
          <div className="stat-value warning-text">
            {breaker.getFailureCount()} <span className="stat-max">/ {FAILURE_THRESHOLD}</span>
          </div>
          <div className="stat-desc">Consecutive failures to trip the circuit</div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-label">Exponential Backoff</div>
          <div className="stat-value info-text">
            {MAX_RETRIES} <span className="stat-max">tries</span>
          </div>
          <div className="stat-desc">Base delay: {BASE_DELAY}ms (Doubles on failure)</div>
        </div>

        <div className="glass-panel stat-card">
          <div className="stat-label">Cooldown</div>
          <div className="stat-value countdown-value">
            {breakerState === 'OPEN' ? `${remainingCooldown}s` : 'Inactive'}
          </div>
          <div className="stat-desc">Time remaining before trial request</div>
        </div>
      </div>

      {/* Main Panel: Interactive Chart & Configuration Controls */}
      <div className="main-content-layout">
        {/* Left Column: Chart Card */}
        <div className="glass-panel chart-card">
          <div className="card-header">
            <h2>Real-time Telemetry (CPU Load)</h2>
            <div className="chart-actions">
              {isLoading && <span className="loading-spinner-small" />}
              <button className="btn-icon" onClick={triggerPoll} disabled={breakerState === 'OPEN' || isLoading} title="Force manual trigger">
                <Play size={14} />
              </button>
            </div>
          </div>

          <div className="chart-container-relative">
            {/* Warning overlays */}
            {breakerState === 'OPEN' && (
              <div className="chart-overlay error-overlay animate-fade-in">
                <Shield size={40} className="overlay-icon error-icon" />
                <h3>Circuit Breaker Tripped (OPEN)</h3>
                <p>
                  API has exceeded the threshold of {FAILURE_THRESHOLD} consecutive failures.
                  Network requests are blocked (Fast-failing) for another{' '}
                  <span className="bold-highlight">{remainingCooldown} seconds</span>.
                </p>
                <div className="overlay-progress-bar">
                  <div 
                    className="overlay-progress-fill" 
                    style={{ width: `${(remainingCooldown / (RESET_TIMEOUT / 1000)) * 100}%` }}
                  />
                </div>
              </div>
            )}

            {retryState && (
              <div className="chart-overlay warning-overlay animate-pulse-border">
                <AlertTriangle size={24} className="overlay-icon warning-icon" />
                <div className="overlay-text-group">
                  <h4>Retrying API Connection ({retryState.attempt} / {retryState.maxAttempts})</h4>
                  <p className="subtext">
                    Attempt failed: <span className="italic-error">"{retryState.errorMsg}"</span>. Backing off exponentially...
                  </p>
                </div>
              </div>
            )}

            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={dataPoints.map(d => ({ ...d, timeLabel: new Date(d.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }))} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#2a2f3b" />
                <XAxis dataKey="timeLabel" stroke="#718096" tick={{ fill: '#718096', fontSize: 11 }} />
                <YAxis domain={[0, 100]} stroke="#718096" tick={{ fill: '#718096', fontSize: 11 }} />
                <Tooltip 
                  contentStyle={{ backgroundColor: '#171923', borderColor: '#2d3748', borderRadius: '8px', color: '#fff' }}
                  labelStyle={{ fontWeight: 'bold', color: '#a0aec0' }}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#3182ce"
                  strokeWidth={3}
                  dot={{ r: 4, stroke: '#3182ce', strokeWidth: 1, fill: '#1a202c' }}
                  activeDot={{ r: 7 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right Column: Controls Configuration */}
        <div className="glass-panel controls-card">
          <div className="card-header">
            <h2>
              <Settings size={16} style={{ marginRight: '6px' }} />
              API Failure Simulator
            </h2>
          </div>
          <p className="controls-description">
            Control the backend service's behavior to test the frontend's resilience state machine in real time.
          </p>

          <div className="radio-group">
            <label className={`radio-label ${selectedMode === 'success' ? 'active' : ''}`}>
              <input
                type="radio"
                name="api-mode"
                value="success"
                checked={selectedMode === 'success'}
                onChange={() => handleModeChange('success')}
              />
              <div className="radio-text">
                <span className="radio-title success-text">Force Success (200 OK)</span>
                <span className="radio-desc">Normal operating conditions. Serves organic metrics.</span>
              </div>
            </label>

            <label className={`radio-label ${selectedMode === 'fail' ? 'active' : ''}`}>
              <input
                type="radio"
                name="api-mode"
                value="fail"
                checked={selectedMode === 'fail'}
                onChange={() => handleModeChange('fail')}
              />
              <div className="radio-text">
                <span className="radio-title error-text">Force Failures (500/503)</span>
                <span className="radio-desc">Simulates a crashed or overloaded database backend.</span>
              </div>
            </label>

            <label className={`radio-label ${selectedMode === 'timeout' ? 'active' : ''}`}>
              <input
                type="radio"
                name="api-mode"
                value="timeout"
                checked={selectedMode === 'timeout'}
                onChange={() => handleModeChange('timeout')}
              />
              <div className="radio-text">
                <span className="radio-title warning-text">Force High Latency (Timeout)</span>
                <span className="radio-desc">Simulates network lag. Express will take 10s to reply.</span>
              </div>
            </label>

            <label className={`radio-label ${selectedMode === 'random' ? 'active' : ''}`}>
              <input
                type="radio"
                name="api-mode"
                value="random"
                checked={selectedMode === 'random'}
                onChange={() => handleModeChange('random')}
              />
              <div className="radio-text">
                <span className="radio-title info-text">Unstable Connection (Random)</span>
                <span className="radio-desc">Blends success, crashes, and delays randomly.</span>
              </div>
            </label>
          </div>
        </div>
      </div>

      {/* Log Console Window & Explainer Text */}
      <div className="bottom-layout-grid">
        {/* Terminal Log Panel */}
        <div className="glass-panel logs-panel">
          <div className="card-header">
            <h2 className="terminal-title">
              <Terminal size={15} style={{ marginRight: '6px' }} />
              Observability Logger (Browser Console Sync)
            </h2>
            <button className="btn-clear" onClick={clearLogs}>
              <RotateCcw size={12} style={{ marginRight: '4px' }} />
              Clear Console
            </button>
          </div>
          <div className="terminal-container">
            {logs.length === 0 ? (
              <div className="terminal-placeholder">No logged events yet. Polling will commence shortly...</div>
            ) : (
              logs.map((log) => (
                <div key={log.id} className={`terminal-line log-${log.type}`}>
                  <span className="log-timestamp">[{log.time}]</span>
                  <span className="log-text">{log.text}</span>
                </div>
              ))
            )}
            <div ref={logTerminalEndRef} />
          </div>
        </div>

        {/* Explainers / Theory Panel */}
        <div className="glass-panel explainer-panel">
          <div className="card-header">
            <h2>
              <Info size={16} style={{ marginRight: '6px' }} />
              Resilience Patterns Architecture
            </h2>
          </div>
          <div className="explainer-content">
            <div className="pattern-desc">
              <h4>1. Circuit Breaker State Machine</h4>
              <p>
                Protects the application from calling broken services. When failures exceed the threshold,
                the circuit trips <strong>OPEN</strong>. Further calls fail-fast client-side immediately, conserving resources.
                After a cooldown timeout, it enters <strong>HALF-OPEN</strong> to run test probes. If a probe succeeds, it closes.
              </p>
            </div>
            <div className="pattern-desc">
              <h4>2. Exponential Backoff Retry</h4>
              <p>
                Recovers from transient errors. Upon failure, it increments retry wait times exponentially:
                <br />
                <code>Delay = BaseDelay * 2^(attempt - 1)</code>. This avoids hammering recovering servers.
              </p>
            </div>
            <div className="pattern-desc">
              <h4>3. Composed Stack</h4>
              <p>
                The retry pattern lives inside the Circuit Breaker. The breaker monitors only final, exhausted retry failures.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
export default Dashboard;

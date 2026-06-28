import express, { Request, Response } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Global state for simulating service modes
type ServiceMode = 'success' | 'fail' | 'timeout' | 'random';
let currentMode: ServiceMode = 'success';

// Generate organic mock data using a simple sine wave + noise model
let step = 0;
function generateMockData() {
  step += 0.2;
  const baseValue = 50 + Math.sin(step) * 20;
  const noise = (Math.random() - 0.5) * 5;
  const value = Math.max(0, Math.min(100, Math.round((baseValue + noise) * 10) / 10));
  
  return {
    timestamp: Date.now(),
    value,
    metricName: "Resource Utilization (%)",
    status: "healthy",
    host: "srv-prod-east-01"
  };
}

// GET current mode
app.get('/api/mode', (req: Request, res: Response) => {
  res.json({ mode: currentMode });
});

// POST to change mode globally
app.post('/api/mode', (req: Request, res: Response) => {
  const { mode } = req.body;
  if (mode === 'success' || mode === 'fail' || mode === 'timeout' || mode === 'random') {
    currentMode = mode;
    console.log(`[Mock API] Service mode globally set to: ${mode}`);
    res.json({ success: true, mode: currentMode });
  } else {
    res.status(400).json({ error: 'Invalid mode. Choose success, fail, timeout, or random.' });
  }
});

// Main data endpoint
app.get('/api/data', async (req: Request, res: Response) => {
  // Mode can be overridden per request via query parameter '?mode=...'
  const modeParam = req.query.mode as string;
  let activeMode: ServiceMode = currentMode;
  
  if (modeParam === 'success' || modeParam === 'fail' || modeParam === 'timeout' || modeParam === 'random') {
    activeMode = modeParam;
  }

  // If mode is 'random', decide what to do
  if (activeMode === 'random') {
    const rand = Math.random();
    if (rand < 0.4) {
      activeMode = 'success';
    } else if (rand < 0.7) {
      activeMode = 'fail';
    } else {
      activeMode = 'timeout';
    }
  }

  console.log(`[Mock API] Handling request. Active mode: ${activeMode.toUpperCase()}`);

  if (activeMode === 'fail') {
    const errorCodes = [500, 503];
    const code = errorCodes[Math.floor(Math.random() * errorCodes.length)];
    res.status(code).json({
      error: code === 500 ? 'Internal Server Error' : 'Service Unavailable',
      message: 'Simulated backend service failure.'
    });
    return;
  }

  if (activeMode === 'timeout') {
    // Simulate high latency / connection timeout by delaying response by 10s
    // Client-side timeouts should trigger well before 10s (e.g. 2s or 3s)
    setTimeout(() => {
      if (!res.headersSent) {
        res.json(generateMockData());
      }
    }, 10000);
    return;
  }

  // Default: Success
  res.json(generateMockData());
});

app.listen(PORT, () => {
  console.log(`[Mock API] Server is running on port ${PORT}`);
  console.log(`[Mock API] Default service mode: ${currentMode}`);
});

import './config/env.js';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { testDbConnection } from './config/db.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import facilityRoutes from './routes/facilityRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import stockHistoryRoutes from './routes/stockHistoryRoutes.js';
import expiryRoutes from './routes/expiryRoutes.js';
import forecastingRoutes from './routes/forecastingRoutes.js';
import shortageRoutes from './routes/shortageRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import procurementRoutes from './routes/procurementRoutes.js';
import networkRoutes from './routes/networkRoutes.js';
import redistributionRoutes from './routes/redistributionRoutes.js';
import transferRoutes from './routes/transferRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import adminRoutes from './routes/adminRoutes.js';

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    code: 'RATE_LIMITED',
    message: 'Too many login attempts. Please wait a few minutes and try again.',
  },
});

const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 45,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    ok: false,
    code: 'RATE_LIMITED',
    message: 'Too many AI requests. Please wait a moment and try again.',
  },
});

const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: '1mb' }));

/**
 * GET /api/health
 * Reports API status and tests MySQL connectivity cleanly without crashing startup.
 */
app.get('/api/health', async (_req, res) => {
  const dbStatus = await testDbConnection();
  return res.status(200).json({
    ok: true,
    service: 'medbridge-api',
    routes: [
      'auth',
      'facility',
      'dashboard',
      'inventory',
      'stock-history',
      'expiry',
      'forecasting',
      'shortages',
      'ai',
      'procurement',
      'network',
      'redistribution',
      'transfers',
      'notifications',
      'settings',
      'admin',
    ],
    timestamp: new Date().toISOString(),
    database: dbStatus,
  });
});

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/facility', facilityRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/stock-history', stockHistoryRoutes);
app.use('/api/expiry', expiryRoutes);
app.use('/api/forecasting', forecastingRoutes);
app.use('/api/shortages', shortageRoutes);
app.use('/api/ai', aiLimiter, aiRoutes);
app.use('/api/procurement', procurementRoutes);
app.use('/api/network', networkRoutes);
app.use('/api/redistribution', redistributionRoutes);
app.use('/api/transfers', transferRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/admin', adminRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

const PORT = Number(process.env.PORT || 4000);

const isDirectExecution =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  app.listen(PORT, () => {
    console.log(`[MEDBRIDGE API] Listening on http://localhost:${PORT}`);
  });
}

export default app;

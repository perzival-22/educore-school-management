import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';
import config from './config/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import logger from './utils/logger.js';
import routes from './routes/index.js';

const app: Express = express();
const allowedOrigins = config.cors.origin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Middleware: Security Headers
app.use(helmet());

// Middleware: CORS
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
    optionsSuccessStatus: 200,
  }),
);

// Middleware: Request Logging
app.use(
  morgan(':method :url :status :response-time ms - :res[content-length]', {
    skip: (req) => {
      // Skip logging for health checks
      return req.path === '/health' || req.path === '/';
    },
  }),
);

// Middleware: Body Parser
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Middleware: Cookie Parser
app.use(cookieParser());

// Middleware: Rate Limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later',
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  skip: (req) => req.path === '/health', // Skip rate limiting for health checks
});
app.use(limiter);

// Health Check Endpoint
app.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'educore-api',
    timestamp: new Date().toISOString(),
    environment: config.server.nodeEnv,
  });
});

// API Routes
app.use('/api', routes);

// 404 Handler
app.use((req: Request, res: Response) => {
  res.status(404).json({
    error: {
      message: `Route ${req.method} ${req.path} not found`,
      statusCode: 404,
      timestamp: new Date().toISOString(),
    },
  });
});

// Global Error Handler (must be last)
app.use(errorHandler);

// Server Startup
const startServer = () => {
  const port = config.server.port;
  const host = config.server.host;

  try {
    app.listen(port, host, () => {
      console.log(`EduCore API running on http://${host}:${port}`);
      logger.info(`Server running on ${host}:${port} in ${config.server.nodeEnv} mode`, {
        host,
        port,
        nodeEnv: config.server.nodeEnv,
        corsOrigins: allowedOrigins,
      });
    });
  } catch (error) {
    logger.error('Failed to start server', error);
    process.exit(1);
  }
};

// Handle Uncaught Exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', error);
  process.exit(1);
});

// Handle Unhandled Promise Rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at', reason, {
    promise: String(promise),
  });
  process.exit(1);
});

// Graceful Shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT signal received: closing HTTP server');
  process.exit(0);
});

startServer();

export default app;

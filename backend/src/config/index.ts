import 'dotenv/config';

interface Config {
  database: {
    url: string;
  };
  jwt: {
    secret: string;
    refreshSecret: string;
    expiresIn: string;
    refreshExpiresIn: string;
  };
  server: {
    port: number;
    host: string;
    nodeEnv: 'development' | 'production' | 'test';
  };
  cors: {
    origin: string;
  };
  files: {
    maxSize: number;
  };
}

const getEnv = (key: string, defaultValue?: string): string => {
  const value = process.env[key];
  if (!value && !defaultValue) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value || defaultValue || '';
};

const config: Config = {
  database: {
    url: getEnv('DATABASE_URL'),
  },
  jwt: {
    secret: getEnv('JWT_SECRET', 'dev-secret-key-change-in-production'),
    refreshSecret: getEnv('JWT_REFRESH_SECRET', 'dev-refresh-secret-change-in-production'),
    expiresIn: '1h',
    refreshExpiresIn: '7d',
  },
  server: {
    port: parseInt(process.env.PORT || process.env.API_PORT || '4000', 10),
    host: getEnv('API_HOST', '0.0.0.0'),
    nodeEnv: (getEnv('NODE_ENV', 'development') as 'development' | 'production' | 'test'),
  },
  cors: {
    origin:
      process.env.CLIENT_ORIGIN ||
      getEnv('CORS_ORIGIN', 'http://localhost:5173,http://127.0.0.1:5173'),
  },
  files: {
    maxSize: parseInt(getEnv('MAX_FILE_SIZE', '52428800'), 10), // 50MB
  },
};

export default config;

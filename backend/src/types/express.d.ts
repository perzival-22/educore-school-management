import type { AuthUser } from './express.js';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      ip?: string;
    }
  }
}

export {};

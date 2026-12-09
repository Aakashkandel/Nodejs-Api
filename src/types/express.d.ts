import type { Role } from '../generated/prisma/client.js';

/** The logged-in user, attached to the request by the `authenticate` middleware. */
export interface AuthUser {
  userId: string;
  sessionId: string;
  role: Role;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthUser;
  }
}

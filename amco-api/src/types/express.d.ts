import type { Roles } from '@prisma/client';

declare module 'express-serve-static-core' {
  interface Request {
    user?: { id: string; role: Roles; site?: string };
  }
}

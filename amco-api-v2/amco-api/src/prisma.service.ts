// src/prisma/prisma.service.ts
import { INestApplication, Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect();
  }

  // Use Node signals; no typing issues.
  async enableShutdownHooks(app: INestApplication) {
    const cleanup = async () => {
      try { await this.$disconnect(); } catch {}
      await app.close();
      process.exit(0);
    };

    process.on('SIGINT', cleanup);   // Ctrl+C
    process.on('SIGTERM', cleanup);  // systemd/pm2 stop
    process.on('beforeExit', async () => { await this.$disconnect(); });
  }
}

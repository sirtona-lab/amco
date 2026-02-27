// src/main.ts
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync, mkdirSync } from 'fs';
import { join } from 'path';
import { Roles } from '@prisma/client';

async function bootstrap() {
  const uploadsDir = join(process.cwd(), 'uploads');
  if (!existsSync(uploadsDir)) {
    mkdirSync(uploadsDir, { recursive: true });
  }

  const app = await NestFactory.create<NestExpressApplication>(AppModule, { cors: false });

  app.useStaticAssets(join(process.cwd(), 'uploads'), {
    prefix: '/uploads',
  });

  app.use((req: any, _res, next) => {
    if (!req.user) {
      const role = req.header('x-amco-role') as Roles | undefined;
      if (role) {
        req.user = {
          id: req.header('x-amco-user-id') ?? 'demo-user',
          role,
          site: req.header('x-amco-site') ?? undefined,
        };
      }
    }
    next();
  });

  // Config first
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableCors({
    origin: [
      'https://amco.sirtona.co',
      "http://37.60.234.31",
      "http://37.60.234.31:3000",
      'http://localhost:5173', // Vite
      'http://localhost:5174',
      'http://localhost:3000', // Next/React dev
    ],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-AMCO-ROLE", "X-AMCO-USER-ID", "X-AMCO-SITE"],
    credentials: true,
  });

  // One listen only
  const PORT = Number(process.env.PORT) || 3000;
  const HOST = process.env.HOST || '0.0.0.0'; // 0.0.0.0 => reachable from network
  await app.listen(PORT, HOST);

  console.log(`✅ API running on http://${HOST}:${PORT} (prefix: /api)`);
}
bootstrap();

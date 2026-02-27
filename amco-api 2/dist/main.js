"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const app_module_1 = require("./app.module");
const common_1 = require("@nestjs/common");
const fs_1 = require("fs");
const path_1 = require("path");
async function bootstrap() {
    const uploadsDir = (0, path_1.join)(__dirname, '..', 'uploads');
    if (!(0, fs_1.existsSync)(uploadsDir)) {
        (0, fs_1.mkdirSync)(uploadsDir, { recursive: true });
    }
    const app = await core_1.NestFactory.create(app_module_1.AppModule, { cors: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new common_1.ValidationPipe({ whitelist: true, transform: true }));
    app.enableCors({
        origin: [
            'https://amco.sirtona.co',
            'http://localhost:5173',
            'http://localhost:5174',
            'http://localhost:3000',
        ],
        credentials: true,
    });
    const PORT = Number(process.env.PORT) || 3000;
    const HOST = process.env.HOST || '0.0.0.0';
    await app.listen(PORT, HOST);
    console.log(`✅ API running on http://${HOST}:${PORT} (prefix: /api)`);
}
bootstrap();
//# sourceMappingURL=main.js.map
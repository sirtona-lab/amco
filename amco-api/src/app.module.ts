import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrModule } from './pr/pr.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { MulterModule } from '@nestjs/platform-express';
import { join } from 'path';
import { InventoryModule } from './inventory/inventory.module';
import { MaterialRequestModule } from './material-request/material-request.module';
import { MaterialRequestSivModule } from './material-request-siv/material-request-siv.module';
import { VendorModule } from './vendor/vendor.module';
import { BudgetModule } from './budget/budget.module';
import { NotificationsModule } from './notifications/notifications.module';
import { ReturnNotesModule } from './return-notes/return-notes.module';

@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'uploads'),
      serveRoot: '/uploads',
    }),
    MulterModule.register({ dest: join(process.cwd(), 'uploads') }),   // base folder
    PrModule,
    InventoryModule,
    MaterialRequestModule,
    MaterialRequestSivModule,
    VendorModule,
    BudgetModule,
    NotificationsModule,
    ReturnNotesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

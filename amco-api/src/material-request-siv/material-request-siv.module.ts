import { Module } from '@nestjs/common';
import { MaterialRequestSivService } from './material-request-siv.service';
import { MaterialRequestSivController } from './material-request-siv.controller';
import { PrismaService } from '../prisma.service';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [NotificationsModule],
  controllers: [MaterialRequestSivController],
  providers: [MaterialRequestSivService, PrismaService],
  exports: [MaterialRequestSivService],
})
export class MaterialRequestSivModule {}

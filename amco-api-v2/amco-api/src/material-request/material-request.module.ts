import { Module } from '@nestjs/common';
import { MaterialRequestService } from './material-request.service';
import { MaterialRequestController } from './material-request.controller';
import { PrismaService } from '../prisma.service';
import { PrModule } from '../pr/pr.module';

@Module({
  imports: [PrModule],
  controllers: [MaterialRequestController],
  providers: [MaterialRequestService, PrismaService],
})
export class MaterialRequestModule {}

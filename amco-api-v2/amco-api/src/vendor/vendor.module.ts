import { Module } from '@nestjs/common';
import { VendorService } from './vendor.service';
import { VendorController } from './vendor.controller';
import { PrismaService } from '../prisma.service';
import { RolesGuard } from '../auth/roles.decorator';

@Module({
  controllers: [VendorController],
  providers: [VendorService, PrismaService, RolesGuard],
})
export class VendorModule {}

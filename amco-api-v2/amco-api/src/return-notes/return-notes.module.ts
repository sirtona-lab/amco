import { Module } from '@nestjs/common';
import { ReturnNotesService } from './return-notes.service';
import { ReturnNotesController } from './return-notes.controller';
import { PrismaService } from '../prisma.service';

@Module({
  controllers: [ReturnNotesController],
  providers: [ReturnNotesService, PrismaService],
})
export class ReturnNotesModule {}

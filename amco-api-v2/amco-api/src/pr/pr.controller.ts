// src/pr/pr.controller.ts
import {
  Body, Controller, Delete, Get, Param, Post, Patch,
  UsePipes, ValidationPipe, UploadedFile, UseInterceptors,
  ParseFilePipe, MaxFileSizeValidator, FileTypeValidator, UseGuards, Req, Query
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { PrService } from './pr.service';
import { CreatePrDto } from './dto/create-pr.dto';
import type { Express } from 'express';
import { diskStorage } from 'multer';
import { extname } from 'path';
import { Roles as RequireRoles, RolesGuard } from 'src/auth/roles.decorator';


import { Prisma } from '@prisma/client'; 
import { PRStage, Roles } from '@prisma/client';  // ✅ Prisma namespace
import { UpdatePrLinesDto } from './dto/update-pr-lines.dto';

type Role = Roles;                 // ✅ type alias
type AuthedUser = { id: string; role: Role; site?: string };



const tmpDisk = diskStorage({
  destination: 'uploads/tmp',                 // temp dir
  filename: (_req, file, cb) => {
    const base = `${Date.now()}-${Math.random().toString(36).slice(2,8)}`;
    cb(null, base + (extname(file.originalname) || ''));
  },
});

@Controller('prs')
@UseGuards(RolesGuard) // and your AuthGuard // final path is /api/prs if you set a global prefix
export class PrController {
  constructor(private readonly prService: PrService) {}

  @Post()
  @UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
  create(@Body() dto: CreatePrDto, @Req() req) {
    return this.prService.create(dto, req.user as AuthedUser);
  }

  @Get()
  findAll(@Req() req) {
    return this.prService.findAll(req.user);
  }

  @Get('next-ref')
  nextRef(@Query('date') date?: string) {
    return this.prService.previewNextReference(date);
  }

  // Returns only PRs the current user can act on
  @Get('my-queue')
  async myQueue(@Req() req) {
    return this.prService.getQueue(req.user);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.prService.findOne(id);
  }

  // ---------- Attachments ----------

  // POST /api/prs/:id/attachments  (multipart/form-data; field name = "file")
  @Post(':id/attachments')
  @RequireRoles('FinancePayment')
  @UseInterceptors(FileInterceptor('file', { storage: tmpDisk, limits: { fileSize: 5 * 1024 * 1024 } }))
  async upload(
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 })],
      }),
    )
    file: Express.Multer.File,
    @Req() req,
    @Body('caption') caption?: string,
  ) {
    return this.prService.addAttachment(id, file, caption, req.user);
  }

  // GET /api/prs/:id/attachments
  @Get(':id/attachments')
  listAttachments(@Param('id') id: string) {
    return this.prService.listAttachments(id);
  }

  // DELETE /api/prs/attachments/:attId
  @Delete('attachments/:attId')
  removeAttachment(@Param('attId') attId: string) {
    return this.prService.removeAttachment(attId);
  }

  // ---------- Vendor Payment Slips ----------
  @Post(':id/payment-slips')
  @RequireRoles('FinancePayment', 'FinanceBudget')
  @UseInterceptors(FileInterceptor('file', { storage: tmpDisk, limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadPaymentSlip(
    @Param('id') id: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 })],
      }),
    )
    file: Express.Multer.File,
    @Body('vendorId') vendorId?: string,
    @Body('vendorName') vendorName?: string,
    @Body('caption') caption?: string,
    @Req() req?,
  ) {
    return this.prService.uploadPaymentSlip(id, { vendorId, vendorName, caption, file, actor: req?.user });
  }

  @Get(':id/payment-slips')
  listPaymentSlips(@Param('id') id: string) {
    return this.prService.listPaymentSlips(id);
  }

  @Delete('payment-slips/:slipId')
  @RequireRoles('FinancePayment', 'FinanceBudget')
  deletePaymentSlip(@Param('slipId') slipId: string) {
    return this.prService.removePaymentSlip(slipId);
  }

  @Patch(':id/lines')
  @RequireRoles('ProcurementOfficer', 'FieldProcurement', 'LogisticsManager', 'FinancePayment', 'OfficeManager')
  updateLines(@Param('id') id: string, @Body() dto: UpdatePrLinesDto, @Req() req) {
    return this.prService.updateLines(id, req.user, dto);
  }

  @Post(':id/lines/:lineId/receipt')
  @RequireRoles('FieldProcurement')
  @UseInterceptors(FileInterceptor('file', { storage: tmpDisk, limits: { fileSize: 5 * 1024 * 1024 } }))
  uploadLineReceipt(
    @Param('id') prId: string,
    @Param('lineId') lineId: string,
    @UploadedFile(
      new ParseFilePipe({ validators: [new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 })] }),
    )
    file: Express.Multer.File,
    @Req() req,
  ) {
    return this.prService.uploadLineReceipt(prId, lineId, req.user, file);
  }

  // Approve current stage
  @Post(':id/approve')
  async approve(@Param('id') id: string, @Req() req, @Body('comment') comment?: string) {
    return this.prService.advance(id, req.user, { action: 'approve', comment });
  }

  // Reject: goes backwards (default to ProcurementOfficer; or sendBackTo param)
  @Post(':id/reject')
  async reject(@Param('id') id: string, @Req() req, @Body() body: { comment?: string; sendBackTo?: Roles }) {
    return this.prService.advance(id, req.user, { action: 'reject', comment: body.comment, sendBackTo: body.sendBackTo });
  }
}

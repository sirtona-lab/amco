import { Controller, Get, Patch, Param, Req, UseGuards } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { RolesGuard } from '../auth/roles.decorator';

@Controller('notifications')
@UseGuards(RolesGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@Req() req) {
    return this.notifications.listForUser(req.user ?? {});
  }

  @Patch(':id/read')
  markRead(@Param('id') id: string, @Req() req) {
    return this.notifications.markRead(id, req.user ?? {});
  }

  @Patch('read-all')
  markAll(@Req() req) {
    return this.notifications.markAllAsRead(req.user ?? {});
  }
}

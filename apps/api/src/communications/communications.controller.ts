import {
  Controller,
  Get,
  Header,
  Body,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CsrfOriginGuard } from '../auth/guards/csrf-origin.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedRequest } from '../auth/types/authenticated-request.types.js';
import { CommunicationsService } from './communications.service.js';
import { AnnouncementUserDto, EmailPreferenceDto, NotificationIdDto, NotificationPageDto, PassengerAnnouncementDto } from './communications.dto.js';

@Controller('api/notifications')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@UsePipes(new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  validationError: { target: false, value: false },
}))
@Roles('CUSTOMER')
export class NotificationsController {
  constructor(private readonly communications: CommunicationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() req: AuthenticatedRequest, @Query() query: NotificationPageDto) {
    return this.communications.list(req.auth.userId, query.page, query.limit);
  }

  @Get('unread-count')
  @Header('Cache-Control', 'no-store')
  unreadCount(@Req() req: AuthenticatedRequest) {
    return this.communications.unreadCount(req.auth.userId);
  }

  @Get('email-preferences')
  @Header('Cache-Control', 'no-store')
  preferences(@Req() req: AuthenticatedRequest) {
    return this.communications.preferences(req.auth.userId);
  }

  @Put('email-preferences')
  @UseGuards(CsrfOriginGuard)
  updatePreferences(@Req() req: AuthenticatedRequest, @Body() body: EmailPreferenceDto) {
    return this.communications.updatePreferences(req.auth.userId, body);
  }

  @Patch(':id/read')
  @UseGuards(CsrfOriginGuard)
  markRead(@Req() req: AuthenticatedRequest, @Param() { id }: NotificationIdDto) {
    return this.communications.markRead(req.auth.userId, id);
  }

  @Post('read-all')
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  markAllRead(@Req() req: AuthenticatedRequest) {
    return this.communications.markAllRead(req.auth.userId);
  }
}

@Controller('api/admin/notifications')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@UsePipes(new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  validationError: { target: false, value: false },
}))
@Roles('ADMIN')
export class AdminNotificationsController {
  constructor(private readonly communications: CommunicationsService) {}

  @Post(':userId/announcements')
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  announce(@Param() { userId }: AnnouncementUserDto, @Body() body: PassengerAnnouncementDto) {
    return this.communications.announce(userId, body);
  }
}
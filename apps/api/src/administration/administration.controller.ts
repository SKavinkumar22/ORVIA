import {
  Controller,
  Get,
  Header,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { AdministrationService } from './administration.service.js';

@Controller('api/admin')
@UseGuards(
  ThrottlerGuard,
  JwtAuthGuard,
  RolesGuard,
)
export class AdministrationController {
  constructor(
    private readonly administration: AdministrationService,
  ) {}

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN')
  overview() {
    return this.administration.overview();
  }

  @Get('passengers')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'SUPPORT_AGENT')
  passengers(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('search') search: unknown,
    @Query('status') status: unknown,
  ) {
    return this.administration.passengers(
      page, limit, search, status,
    );
  }

  @Get('finance')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'FINANCE_MANAGER')
  finance(
    @Query('from') from: unknown,
    @Query('to') to: unknown,
  ) {
    return this.administration.finance(from, to);
  }

  @Get('operations')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'MISSION_MANAGER')
  operations() {
    return this.administration.operations();
  }

  @Get('commerce')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'INVENTORY_MANAGER')
  commerce() {
    return this.administration.commerce();
  }

  @Get('training')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'TRAINER')
  training() {
    return this.administration.training();
  }

  @Get('communications')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN')
  communications() {
    return this.administration.communications();
  }

  @Get('audit')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN')
  audit(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
  ) {
    return this.administration.audit(page, limit);
  }
}

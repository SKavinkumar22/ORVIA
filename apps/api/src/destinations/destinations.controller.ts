import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CsrfOriginGuard } from '../auth/guards/csrf-origin.guard.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import type { AuthenticatedRequest } from '../auth/types/authenticated-request.types.js';
import { CreateDestinationDto, DestinationQueryDto, DestinationSlugDto, UpdateDestinationDto } from './destination.dto.js';
import { DestinationsService } from './destinations.service.js';

@Controller('api/destinations')
@UseGuards(ThrottlerGuard)
@UsePipes(new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  validationError: { target: false, value: false },
}))
export class DestinationsController {
  constructor(private readonly destinations: DestinationsService) {}

  @Get()
  list(@Query() query: DestinationQueryDto) {
    return this.destinations.list(query);
  }

  @Get('admin/catalog')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  adminList(@Query() query: DestinationQueryDto) {
    return this.destinations.list(query, true);
  }

  @Get('admin/catalog/:slug')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  adminDetail(@Param() { slug }: DestinationSlugDto) {
    return this.destinations.detail(slug, true);
  }

  @Get(':slug')
  detail(@Param() { slug }: DestinationSlugDto) {
    return this.destinations.detail(slug);
  }

  @Post()
  @UseGuards(CsrfOriginGuard, JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  create(@Req() request: AuthenticatedRequest, @Body() body: CreateDestinationDto) {
    return this.destinations.create(request.auth.userId, body);
  }

  @Patch(':slug')
  @UseGuards(CsrfOriginGuard, JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  update(@Req() request: AuthenticatedRequest, @Param() { slug }: DestinationSlugDto, @Body() body: UpdateDestinationDto) {
    return this.destinations.update(request.auth.userId, slug, body);
  }
}

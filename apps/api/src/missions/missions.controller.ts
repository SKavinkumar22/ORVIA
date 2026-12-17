import {
  Header,
  Body,
  Controller,
  Get,
  Param,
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
import {
  CatalogQuery,
  ClassesQuery,
  DepartureDto,
  DepartureParam,
  DeparturesQuery,
  MissionDto,
  MissionQuery,
  SlugParam,
  SpacecraftDto,
  TravelClassDto,
} from './mission.dto.js';
import { MissionAdminService } from './mission-admin.service.js';
import { MissionsService } from './missions.service.js';

const catalogValidation = new ValidationPipe({
  transform: true,
  whitelist: true,
  forbidNonWhitelisted: true,
  validationError: { target: false, value: false },
});

@Controller('api')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { ttl: 60_000, limit: 90 } })
@UsePipes(catalogValidation)
export class MissionsController {
  constructor(private readonly catalog: MissionsService) {}

  @Get('spacecraft')
  spacecraft(@Query() query: CatalogQuery) {
    return this.catalog.spacecraftList(query);
  }

  @Get('spacecraft/:slug')
  spacecraftDetail(@Param() param: SlugParam) {
    return this.catalog.spacecraftDetail(param.slug);
  }

  @Get('missions')
  missions(@Query() query: MissionQuery) {
    return this.catalog.list(query);
  }

  @Get('missions/:slug')
  mission(@Param() param: SlugParam) {
    return this.catalog.detail(param.slug);
  }

  @Get('missions/:slug/departures')
  departures(@Param() param: SlugParam, @Query() query: DeparturesQuery) {
    return this.catalog.departures(param.slug, query);
  }

  @Get('missions/:slug/classes')
  classes(@Param() param: SlugParam, @Query() query: ClassesQuery) {
    return this.catalog.classes(param.slug, query.departureId);
  }

  @Get('missions/:slug/itinerary')
  itinerary(@Param() param: SlugParam) {
    return this.catalog.itinerary(param.slug);
  }

  @Get('travel-classes')
  travelClasses(@Query() query: CatalogQuery) {
    return this.catalog.travelClasses(query);
  }
}

@Controller('api/admin')
@UseGuards(ThrottlerGuard, CsrfOriginGuard, JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@UsePipes(catalogValidation)
export class MissionAdminController {
  constructor(private readonly admin: MissionAdminService, private readonly catalog: MissionsService) {}

  @Get('missions')
  list(@Query() query: MissionQuery) {
    return this.catalog.list(query, true);
  }

  @Get('missions/:slug')
  @Header('Cache-Control', 'no-store')
  catalogueDetail(@Param() param: SlugParam) {
    return this.admin.catalogue(param.slug);
  }

  @Get('missions/:slug/departures')
  @Header('Cache-Control', 'no-store')
  departureList(@Param() param: SlugParam) {
    return this.admin.departures(param.slug);
  }

  @Put('spacecraft/:slug')
  spacecraft(
    @Req() request: AuthenticatedRequest,
    @Param() param: SlugParam,
    @Body() body: SpacecraftDto,
  ) {
    return this.admin.spacecraft(request.auth!.userId, param.slug, body);
  }

  @Put('travel-classes/:slug')
  travelClass(
    @Req() request: AuthenticatedRequest,
    @Param() param: SlugParam,
    @Body() body: TravelClassDto,
  ) {
    return this.admin.travelClass(request.auth!.userId, param.slug, body);
  }

  @Put('missions/:slug')
  mission(
    @Req() request: AuthenticatedRequest,
    @Param() param: SlugParam,
    @Body() body: MissionDto,
  ) {
    return this.admin.mission(request.auth!.userId, param.slug, body);
  }

  @Post('missions/:slug/departures')
  createDeparture(
    @Req() request: AuthenticatedRequest,
    @Param() param: SlugParam,
    @Body() body: DepartureDto,
  ) {
    return this.admin.departure(request.auth!.userId, param.slug, body);
  }

  @Put('missions/:slug/departures/:departureId')
  updateDeparture(
    @Req() request: AuthenticatedRequest,
    @Param() param: DepartureParam,
    @Body() body: DepartureDto,
  ) {
    return this.admin.departure(
      request.auth!.userId,
      param.slug,
      body,
      param.departureId,
    );
  }
}

import {
  Controller,
  Get,
  Header,
  UseGuards,
} from '@nestjs/common';

import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { RolesGuard } from './guards/roles.guard.js';
import { Roles } from './decorators/roles.decorator.js';

@Controller('api/auth/access')
@UseGuards(
  ThrottlerGuard,
  JwtAuthGuard,
  RolesGuard,
)
export class RoleAccessController {
  @Get('passenger')
  @Header('Cache-Control', 'no-store')
  @Roles('CUSTOMER')
  passengerAccess() {
    return {
      success: true,
      access: 'PASSENGER',
    };
  }

  @Get('admin')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN')
  adminAccess() {
    return {
      success: true,
      access: 'ADMIN',
    };
  }

  @Get('staff')
  @Header('Cache-Control', 'no-store')
  @Roles(
    'ADMIN',
    'MISSION_MANAGER',
    'TRAINER',
    'MEDICAL_OFFICER',
    'SUPPORT_AGENT',
    'INVENTORY_MANAGER',
    'FINANCE_MANAGER',
  )
  staffAccess() {
    return {
      success: true,
      access: 'STAFF',
    };
  }
}
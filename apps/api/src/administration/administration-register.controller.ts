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
import {
  AdministrationRegisterService,
} from './administration-register.service.js';

@Controller('api/admin/registers')
@UseGuards(
  ThrottlerGuard,
  JwtAuthGuard,
  RolesGuard,
)
export class AdministrationRegisterController {
  constructor(
    private readonly registers:
      AdministrationRegisterService,
  ) {}

  @Get('reservations')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'MISSION_MANAGER', 'SUPPORT_AGENT')
  reservations(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('search') search: unknown,
  ) {
    return this.registers.reservations(
      page, limit, search,
    );
  }

  @Get('missions')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'MISSION_MANAGER')
  missions(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('search') search: unknown,
  ) {
    return this.registers.missions(
      page, limit, search,
    );
  }

  @Get('payments')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'FINANCE_MANAGER')
  payments(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('from') from: unknown,
    @Query('to') to: unknown,
    @Query('outcome') outcome: unknown,
    @Query('currency') currency: unknown,
    @Query('kind') kind: unknown,
  ) {
    return this.registers.payments(
      page, limit, from, to, outcome, currency, kind,
    );
  }

  @Get('refunds')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'FINANCE_MANAGER')
  refunds(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('from') from: unknown,
    @Query('to') to: unknown,
    @Query('currency') currency: unknown,
  ) {
    return this.registers.refunds(
      page, limit, from, to, currency,
    );
  }

  @Get('refunds/export')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="orvia-simulated-refunds.csv"')
  @Roles('ADMIN', 'FINANCE_MANAGER')
  exportRefunds(
    @Query('from') from: unknown,
    @Query('to') to: unknown,
    @Query('currency') currency: unknown,
  ) {
    return this.registers.refundsCsv(from, to, currency);
  }

  @Get('products')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'INVENTORY_MANAGER')
  products(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('search') search: unknown,
  ) {
    return this.registers.products(
      page, limit, search,
    );
  }

  @Get('inventory')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'INVENTORY_MANAGER')
  inventory(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('search') search: unknown,
  ) {
    return this.registers.inventory(
      page, limit, search,
    );
  }

  @Get('stock-movements')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'INVENTORY_MANAGER')
  stockMovements(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('sku') sku: unknown,
  ) {
    return this.registers.stockMovements(page, limit, sku);
  }

  @Get('orders')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'INVENTORY_MANAGER')
  orders(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
  ) {
    return this.registers.orders(page, limit);
  }

  @Get('readiness')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'MEDICAL_OFFICER')
  readiness(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
  ) {
    return this.registers.readiness(page, limit);
  }

  @Get('enrolments')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'TRAINER')
  enrolments(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
    @Query('state') state: unknown,
  ) {
    return this.registers.enrolments(page, limit, state);
  }

  @Get('outbox')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN')
  outbox(
    @Query('page') page: unknown,
    @Query('limit') limit: unknown,
  ) {
    return this.registers.outbox(page, limit);
  }

  @Get('payments/export')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header(
    'Content-Disposition',
    'attachment; filename="orvia-simulated-payments.csv"',
  )
  @Roles('ADMIN', 'FINANCE_MANAGER')
  exportPayments(
    @Query('from') from: unknown,
    @Query('to') to: unknown,
    @Query('outcome') outcome: unknown,
    @Query('currency') currency: unknown,
    @Query('kind') kind: unknown,
  ) {
    return this.registers.financialCsv(from, to, outcome, currency, kind);
  }
}

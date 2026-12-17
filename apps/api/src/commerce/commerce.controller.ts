import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Patch,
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
import type { AuthenticatedRequest as Request } from '../auth/types/authenticated-request.types.js';

import {
  CartEdit,
  Saved,
  Purchase,
  Adjustment,
  OrderId,
  Page,
  PaidOrderCancellation,
  CreateProduct,
  UpdateProduct,
  CreateVariant,
  UpdateVariant,
  ProductSlug,
  ProductVariantParams,
} from './commerce.dto.js';
import { CommerceService } from './commerce.service.js';

@Controller('api/commerce')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard)
@Throttle({ default: { ttl: 60000, limit: 100 } })
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    validationError: { target: false, value: false },
  }),
)
@Roles('CUSTOMER')
export class CommerceController {
  constructor(private readonly store: CommerceService) {}
  @Get()
  @Header('Cache-Control', 'no-store')
  shop(@Req() r: Request) {
    return this.store.shop(r.auth.userId);
  }
  @Post('wishlist')
  @UseGuards(CsrfOriginGuard)
  save(@Req() r: Request, @Body() b: Saved) {
    return this.store.save(r.auth.userId, b);
  }
  @Post('cart')
  @UseGuards(CsrfOriginGuard)
  cart(@Req() r: Request, @Body() b: CartEdit) {
    return this.store.edit(r.auth.userId, b);
  }
  @Post('checkout')
  @UseGuards(CsrfOriginGuard)
  checkout(@Req() r: Request, @Body() b: Purchase) {
    return this.store.checkout(r.auth.userId, b);
  }
  @Get('orders')
  @Header('Cache-Control', 'no-store')
  orders(@Req() r: Request, @Query() q: Page) {
    return this.store.orders(r.auth.userId, q.page);
  }
  @Get('orders/:id')
  @Header('Cache-Control', 'no-store')
  detail(@Req() r: Request, @Param() p: OrderId) {
    return this.store.detail(r.auth.userId, p.id);
  }
  @Post('orders/:id/cancel')
  @UseGuards(CsrfOriginGuard)
  cancel(@Req() r: Request, @Param() p: OrderId) {
    return this.store.cancel(r.auth.userId, p.id);
  }
  @Post('orders/:id/cancel-paid')
  @UseGuards(CsrfOriginGuard)
  @Throttle({ default: { ttl: 60000, limit: 8 } })
  cancelPaid(@Req() r: Request, @Param() p: OrderId, @Body() b: PaidOrderCancellation) {
    return this.store.cancelPaid(r.auth.userId, p.id, b);
  }
  @Post('orders/:id/fulfill')
  @Roles('ADMIN', 'INVENTORY_MANAGER')
  @UseGuards(CsrfOriginGuard)
  fulfill(@Param() p: OrderId) {
    return this.store.fulfill(p.id);
  }
  @Get('inventory')
  @Roles('ADMIN', 'INVENTORY_MANAGER')
  @Header('Cache-Control', 'no-store')
  inventory() {
    return this.store.inventory();
  }
  @Post('inventory')
  @Roles('ADMIN', 'INVENTORY_MANAGER')
  @UseGuards(CsrfOriginGuard)
  adjust(@Req() r: Request, @Body() b: Adjustment) {
    return this.store.adjust(r.auth.userId, b);
  }
}

@Controller('api/commerce/admin')
@UseGuards(JwtAuthGuard, RolesGuard, ThrottlerGuard, CsrfOriginGuard)
@UsePipes(
  new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
    validationError: { target: false, value: false },
  }),
)
@Roles('ADMIN', 'INVENTORY_MANAGER')
export class CommerceAdminController {
  constructor(private readonly store: CommerceService) {}

  @Post('products')
  createProduct(@Body() body: CreateProduct) {
    return this.store.createProduct(body);
  }

  @Patch('products/:slug')
  updateProduct(@Param() params: ProductSlug, @Body() body: UpdateProduct) {
    return this.store.updateProduct(params.slug, body);
  }

  @Post('products/:slug/variants')
  addVariant(@Param() params: ProductSlug, @Body() body: CreateVariant) {
    return this.store.addVariant(params.slug, body);
  }

  @Patch('products/:slug/variants/:sku')
  updateVariant(@Param() params: ProductVariantParams, @Body() body: UpdateVariant) {
    return this.store.updateVariant(params.slug, params.sku, body);
  }
}

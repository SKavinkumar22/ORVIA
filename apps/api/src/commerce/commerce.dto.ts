import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsUUID,
  Matches,
  Min,
  Max,
  NotEquals,
  IsString,
  MinLength,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
export class Saved {
  @Matches(/^[a-z-]{1,60}$/) slug!: string;
  @IsBoolean() saved!: boolean;
}
class StockKey {
  @Matches(/^[A-Z0-9-]{1,60}$/) sku!: string;
}
export class CartEdit extends StockKey {
  @IsInt() @Min(0) @Max(10) quantity!: number;
  @IsOptional() @IsBoolean() move?: boolean;
}
export class Purchase {
  @IsUUID('4') requestId!: string;
  @Matches(/^[0-9a-f]{64}$/) cartHash!: string;
  @IsIn(['SPACEPORT', 'SIMULATED_DELIVERY']) preference!:
    'SPACEPORT' | 'SIMULATED_DELIVERY';
}
export class Adjustment extends StockKey {
  @IsUUID('4') requestId!: string;
  @IsInt() @Min(-10000) @Max(10000) @NotEquals(0) delta!: number;
}
export class OrderId {
  @IsUUID('4') id!: string;
}
export class PaidOrderCancellation {
  @IsUUID('4') requestId!: string;
  @IsString() @MinLength(3) @MaxLength(240) reason!: string;
}
export class Page {
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
}

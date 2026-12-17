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
  IsArray,
  ArrayMaxSize,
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

const productSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const productImage = /^\/media\/products\/[a-z0-9-]+\.png$/;

export class CreateProduct {
  @Matches(productSlug) @MaxLength(60) slug!: string;
  @IsString() @MinLength(2) @MaxLength(100) name!: string;
  @IsIn(['APPAREL', 'EQUIPMENT', 'PERSONAL_CARE', 'NUTRITION', 'ACCESSORIES', 'COLLECTIBLES']) category!:
    'APPAREL' | 'EQUIPMENT' | 'PERSONAL_CARE' | 'NUTRITION' | 'ACCESSORIES' | 'COLLECTIBLES';
  @IsString() @MinLength(2) @MaxLength(300) summary!: string;
  @IsString() @MinLength(2) @MaxLength(4000) description!: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000) priceMinor!: number;
  @IsArray() @ArrayMaxSize(8) @Matches(productImage, { each: true }) images!: string[];
  @IsBoolean() featured!: boolean;
  @IsBoolean() essential!: boolean;
  @IsBoolean() active!: boolean;
}

export class UpdateProduct {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) name?: string;
  @IsOptional() @IsIn(['APPAREL', 'EQUIPMENT', 'PERSONAL_CARE', 'NUTRITION', 'ACCESSORIES', 'COLLECTIBLES']) category?:
    'APPAREL' | 'EQUIPMENT' | 'PERSONAL_CARE' | 'NUTRITION' | 'ACCESSORIES' | 'COLLECTIBLES';
  @IsOptional() @IsString() @MinLength(2) @MaxLength(300) summary?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(4000) description?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000000) priceMinor?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(8) @Matches(productImage, { each: true }) images?: string[];
  @IsOptional() @IsBoolean() featured?: boolean;
  @IsOptional() @IsBoolean() essential?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class CreateVariant {
  @Matches(/^[A-Z0-9-]{1,60}$/) sku!: string;
  @IsString() @MinLength(1) @MaxLength(100) label!: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(1000000) openingStock!: number;
}

export class ProductSlug {
  @Matches(productSlug) @MaxLength(60) slug!: string;
}

export class ProductVariantParams extends ProductSlug {
  @Matches(/^[A-Z0-9-]{1,60}$/) sku!: string;
}

export class UpdateVariant {
  @IsString() @MinLength(1) @MaxLength(100) label!: string;
}
export class Page {
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) page = 1;
}

import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUrl, Length, Matches, Max, Min, ValidateIf } from 'class-validator';
import { DestinationCategory, DestinationStatus } from '../generated/prisma/enums.js';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const localMedia = /^\/media\/explorer\/[a-z0-9-]+\.webp$/;

export class DestinationSlugDto {
  @Matches(slug)
  @Length(1, 80)
  slug!: string;
}

export class DestinationQueryDto {
  @IsOptional()
  @IsString()
  @Length(1, 80)
  q?: string;

  @IsOptional()
  @IsEnum(DestinationCategory)
  category?: DestinationCategory;

  @IsOptional()
  @IsEnum(DestinationStatus)
  status?: DestinationStatus;

  @IsOptional()
  @IsEnum({ TRUE: 'true', FALSE: 'false' })
  featured?: 'true' | 'false';

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  page = 1;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;
}

export class CreateDestinationDto extends DestinationSlugDto {
  @IsString()
  @Length(1, 100)
  name!: string;

  @IsEnum(DestinationCategory)
  category!: DestinationCategory;

  @IsString()
  @Length(1, 1400)
  description!: string;

  @ValidateIf((_, value: unknown) => value !== null)
  @IsNumber()
  @Min(0)
  radiusKm!: number | null;

  @ValidateIf((_, value: unknown) => value !== null)
  @IsNumber()
  @Min(0)
  gravityMs2!: number | null;

  @IsString()
  @Length(1, 400)
  atmosphere!: string;

  @IsString()
  @Length(1, 200)
  temperature!: string;

  @IsNumber()
  @Min(0)
  referenceDistanceKm!: number;

  @IsString()
  @Length(1, 200)
  distanceBasis!: string;

  @IsArray()
  @ArrayMaxSize(8)
  @IsUrl({ protocols: ['https'], require_protocol: true }, { each: true })
  scienceSources!: string[];

  @IsOptional()
  @Matches(localMedia)
  photoPath?: string;

  @IsOptional()
  @Matches(localMedia)
  texturePath?: string;

  @IsInt()
  @Min(1)
  @Max(1000000)
  simulatedDurationHours!: number;

  @IsArray()
  @ArrayMaxSize(12)
  @IsString({ each: true })
  @Length(1, 160, { each: true })
  experiences!: string[];

  @IsEnum(DestinationStatus)
  status!: DestinationStatus;

  @IsBoolean()
  featured!: boolean;
}

export class UpdateDestinationDto {
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsEnum(DestinationStatus)
  status?: DestinationStatus;

  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  featured?: boolean;
}

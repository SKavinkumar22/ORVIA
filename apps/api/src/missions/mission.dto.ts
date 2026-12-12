import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export const missionStatuses = ['CONCEPT', 'SIMULATION', 'ARCHIVED'] as const;
export const departureStatuses = [
  'SCHEDULED',
  'UNAVAILABLE',
  'CANCELLED',
] as const;
const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const day = /^\d{4}-\d{2}-\d{2}$/;
const utcInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?Z$/;
const Provided = () => ValidateIf((_, value) => value !== undefined);

export class SlugParam {
  @IsString() @MaxLength(80) @Matches(slug) slug!: string;
}

export class DepartureParam extends SlugParam {
  @IsUUID() departureId!: string;
}

export class CatalogQuery {
  @Provided() @IsString() @MaxLength(100) q?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 20;
  @IsIn(['name', '-name']) sort: 'name' | '-name' = 'name';
}

export class MissionQuery extends CatalogQuery {
  @Provided() @IsString() @MaxLength(80) @Matches(slug) destination?: string;
  @Provided() @IsString() @MaxLength(80) @Matches(slug) spacecraft?: string;
  @Provided() @IsString() @MaxLength(80) @Matches(slug) travelClass?: string;
  @Provided() @IsIn(['CONCEPT', 'SIMULATION']) status?:
    'CONCEPT' | 'SIMULATION';
  @Provided() @IsDateString({ strict: true }) @Matches(day) from?: string;
  @Provided() @IsDateString({ strict: true }) @Matches(day) to?: string;
  @Provided()
  @IsIn(departureStatuses)
  departureStatus?: (typeof departureStatuses)[number];
}

export class DeparturesQuery {
  @Provided() @IsUUID() departureId?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 20;
  @IsIn(['date', '-date']) sort: 'date' | '-date' = 'date';
  @Provided() @IsDateString({ strict: true }) @Matches(day) from?: string;
  @Provided() @IsDateString({ strict: true }) @Matches(day) to?: string;
  @Provided()
  @IsIn(departureStatuses)
  status?: (typeof departureStatuses)[number];
}

export class ClassesQuery {
  @Provided() @IsUUID() departureId?: string;
}

class DetailDto {
  @IsString() @MinLength(1) @MaxLength(100) label!: string;
  @IsString() @MinLength(1) @MaxLength(1600) detail!: string;
}

class RequirementDto {
  @IsString() @MaxLength(80) @Matches(slug) code!: string;
  @IsString() @MinLength(1) @MaxLength(1600) detail!: string;
}

class StopDto {
  @IsString() @MinLength(1) @MaxLength(120) title!: string;
  @IsString() @MinLength(1) @MaxLength(1600) detail!: string;
}

class CompatibilityDto {
  @IsString() @MaxLength(80) @Matches(slug) travelClass!: string;
  @IsString() @MinLength(1) @MaxLength(1600) accommodation!: string;
}

class InventoryDto {
  @IsString() @MaxLength(80) @Matches(slug) travelClass!: string;
  @IsInt() @Min(0) @Max(10000) capacity!: number;
  @IsString() @Matches(/^\d{1,16}$/) priceMinor!: string;
}

export class SpacecraftDto {
  @IsString() @MinLength(1) @MaxLength(100) name!: string;
  @IsString() @MinLength(1) @MaxLength(160) category!: string;
  @IsString() @MinLength(1) @MaxLength(2000) description!: string;
  @IsInt() @Min(1) @Max(10000) passengerCapacity!: number;
  @IsInt() @Min(1) @Max(1000) crewCapacity!: number;
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique((item: DetailDto) => item?.label)
  @ValidateNested({ each: true })
  @Type(() => DetailDto)
  specifications!: DetailDto[];
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique((item: DetailDto) => item?.label)
  @ValidateNested({ each: true })
  @Type(() => DetailDto)
  facilities!: DetailDto[];
}

export class TravelClassDto {
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsInt() @Min(1) @Max(1000) rank!: number;
  @IsString() @MinLength(1) @MaxLength(1600) accommodation!: string;
  @IsString() @MinLength(1) @MaxLength(1600) privacy!: string;
  @IsString() @MinLength(1) @MaxLength(1600) observation!: string;
  @IsString() @MinLength(1) @MaxLength(1600) hospitality!: string;
  @IsString() @MinLength(1) @MaxLength(1600) concierge!: string;
  @IsString() @MinLength(1) @MaxLength(1600) storage!: string;
}

export class MissionDto {
  @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @IsString() @MinLength(1) @MaxLength(2000) description!: string;
  @IsString() @MaxLength(80) @Matches(slug) destination!: string;
  @IsString() @MaxLength(80) @Matches(slug) spacecraft!: string;
  @IsIn(missionStatuses) status!: (typeof missionStatuses)[number];
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => StopDto)
  itinerary!: StopDto[];
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique((item: RequirementDto) => item?.code)
  @ValidateNested({ each: true })
  @Type(() => RequirementDto)
  requirements!: RequirementDto[];
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique((item: CompatibilityDto) => item?.travelClass)
  @ValidateNested({ each: true })
  @Type(() => CompatibilityDto)
  classes!: CompatibilityDto[];
}

export class DepartureDto {
  @IsString()
  @IsDateString({ strict: true })
  @Matches(utcInstant)
  departureAt!: string;
  @IsInt() @Min(1) @Max(10_000_000) durationMinutes!: number;
  @IsIn(departureStatuses) status!: (typeof departureStatuses)[number];
  @IsString() @IsIn(Intl.supportedValuesOf('currency')) currency!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique((item: InventoryDto) => item?.travelClass)
  @ValidateNested({ each: true })
  @Type(() => InventoryDto)
  inventory!: InventoryDto[];
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique((item: RequirementDto) => item?.code)
  @ValidateNested({ each: true })
  @Type(() => RequirementDto)
  requirements!: RequirementDto[];
}

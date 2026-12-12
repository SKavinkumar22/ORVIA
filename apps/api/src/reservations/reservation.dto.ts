import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsIn, IsInt, IsOptional, IsUUID, Matches, Max, Min } from 'class-validator';

export class CreateHoldDto {
  @IsUUID('4') departureId!: string;
  @Matches(/^[a-z0-9-]{1,80}$/) travelClass!: string;
  @IsInt() @Min(1) @Max(10000) position!: number;
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(6) @ArrayUnique()
  @IsInt({ each: true }) @Min(1, { each: true }) @Max(10000, { each: true })
  positions?: number[];
  @IsUUID('4') requestId!: string;
}

export class HoldIdDto {
  @IsUUID('4') id!: string;
}

export class ReferenceDto {
  @Matches(/^ORV-[A-F0-9]{24}$/) reference!: string;
}

export class ConfirmReservationDto {
  @IsIn([true]) passengerReviewed!: true;
  @Matches(/^(0|[1-9][0-9]{0,19})$/) expectedPriceMinor!: string;
  @Matches(/^[A-Z]{3}$/) expectedCurrency!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(5)
  @Matches(/^(?=.*[\p{L}\p{N}])[^\p{C}]{1,100}$/u, { each: true })
  travelerNames?: string[];
}

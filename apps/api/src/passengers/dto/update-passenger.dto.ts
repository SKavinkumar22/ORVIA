import { Transform } from 'class-transformer';

import {
  IsString,
  Length,
  MaxLength,
  Matches,
  ValidateIf,
} from 'class-validator';

function trim(value: unknown): unknown {
  return typeof value === 'string'
    ? value.trim()
    : value;
}

export class UpdatePassengerDto {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @Length(1, 100)
  firstName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @Length(1, 100)
  lastName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @Matches(/^(?:\+[1-9]\d{7,14})?$/, {
    message: 'Use an international phone number or an empty value.',
  })
  phone?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @MaxLength(100)
  nationality?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @MaxLength(100)
  country?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @MaxLength(100)
  city?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @MaxLength(100)
  timezone?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => trim(value))
  @IsString()
  @Length(2, 20)
  @Matches(/^[a-zA-Z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$/)
  language?: string;
}
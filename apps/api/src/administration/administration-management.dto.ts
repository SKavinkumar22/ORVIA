import {
  IsIn,
  IsString,
  IsUUID,
  Length,
} from 'class-validator';

export class PassengerIdDto {
  @IsUUID()
  id!: string;
}

export class PassengerStatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED'])
  status!: 'ACTIVE' | 'SUSPENDED';

  @IsString()
  @Length(5, 240)
  reason!: string;
}

export class RevokePassengerSessionsDto {
  @IsString()
  @Length(5, 240)
  reason!: string;
}

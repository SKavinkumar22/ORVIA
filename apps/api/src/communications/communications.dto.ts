import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';

export class NotificationPageDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(10000) page = 1;
  @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 20;
}

export class NotificationIdDto {
  @IsUUID('4') id!: string;
}

export class EmailPreferenceDto {
  @IsBoolean() transactionalEmail!: boolean;
  @IsBoolean() announcementEmail!: boolean;
}

export class PassengerAnnouncementDto {
  @IsUUID('4') requestId!: string;
  @IsString() @MinLength(2) @MaxLength(120) title!: string;
  @IsString() @MinLength(2) @MaxLength(1000) body!: string;
}

export class AnnouncementUserDto {
  @IsUUID('4') userId!: string;
}
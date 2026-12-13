import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';

export class Traveller {
  @IsUUID('4') id!: string;
}
export class SessionFilter {
  @Matches(/^[a-z]{1,30}$/) code!: string;
}
export class Registration {
  @IsUUID('4') sessionId!: string;
  @IsUUID('4') requestId!: string;
  @IsOptional() @IsUUID('4') replace?: string;
}
export class Booking {
  @IsUUID('4') bookingId!: string;
}
export class Attendance extends Booking {
  @IsIn(['IN_PROGRESS', 'COMPLETED', 'MISSED']) state!:
    'IN_PROGRESS' | 'COMPLETED' | 'MISSED';
}
export class Assessment {
  @IsIn([
    'PENDING_REVIEW',
    'DEMO_ASSESSMENT_COMPLETED',
    'DEMO_FOLLOW_UP_REQUIRED',
  ])
  state!:
    'PENDING_REVIEW' | 'DEMO_ASSESSMENT_COMPLETED' | 'DEMO_FOLLOW_UP_REQUIRED';
}

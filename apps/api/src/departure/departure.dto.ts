import { IsIn } from 'class-validator';
import { IsBoolean, IsUUID, IsInt, Min, Max, Matches } from 'class-validator';

export class TravellerParam {
  @IsUUID('4')
  id!: string;
}

export class ChecklistInput {
  @IsBoolean()
  simulationAcknowledged!: boolean;

  @IsBoolean()
  itineraryReviewed!: boolean;

  @IsBoolean()
  departureInstructionsReviewed!: boolean;
}

export class BaggageInput {
  @IsInt()
  @Min(0)
  @Max(6)
  bags!: number;

  @IsInt()
  @Min(0)
  @Max(60000)
  weightGrams!: number;

  @IsBoolean()
  acknowledged!: boolean;
}

export class BoardingReferenceInput {
  @Matches(/^ORV-BP-[A-F0-9]{24}$/)
  reference!: string;
}

export class PreferenceInput {
  @IsIn(['STANDARD', 'VEGETARIAN', 'VEGAN', 'NO_PREFERENCE'])
  meal!: 'STANDARD' | 'VEGETARIAN' | 'VEGAN' | 'NO_PREFERENCE';

  @IsIn(['WATER', 'JUICE', 'TEA', 'COFFEE', 'NO_PREFERENCE'])
  beverage!: 'WATER' | 'JUICE' | 'TEA' | 'COFFEE' | 'NO_PREFERENCE';

  @IsIn(['STANDARD', 'SOFT', 'REST'])
  lighting!: 'STANDARD' | 'SOFT' | 'REST';

  @IsIn(['STANDARD', 'COOL', 'WARM'])
  temperature!: 'STANDARD' | 'COOL' | 'WARM';

  @IsIn(['OBSERVATION', 'EDUCATIONAL', 'ENTERTAINMENT', 'QUIET', 'NO_PREFERENCE'])
  entertainment!: 'OBSERVATION' | 'EDUCATIONAL' | 'ENTERTAINMENT' | 'QUIET' | 'NO_PREFERENCE';

  @IsBoolean()
  quietRest!: boolean;
}

export class HospitalityInput {
  @IsUUID('4')
  requestId!: string;

  @IsIn([
    'meal-service',
    'refreshments',
    'cabin-assistance',
    'premium-dining',
    'private-dining',
    'personal-concierge',
    'bespoke-hospitality',
  ])
  serviceCode!: string;
}

export class HospitalityCancelInput {
  @IsUUID('4')
  id!: string;
}

export class HospitalityStatusInput extends HospitalityCancelInput {
  @IsIn(['ACCEPTED', 'COMPLETED', 'CANCELLED'])
  status!: 'ACCEPTED' | 'COMPLETED' | 'CANCELLED';
}

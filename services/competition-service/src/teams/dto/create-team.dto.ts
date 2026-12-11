import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';

// "  Red   Lions " -> "Red Lions"
export const cleanName = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

// " rl " -> "RL"
export const cleanShortName = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

export const TEAM_NAME_PATTERN = /^[\p{L}\p{N} .'_-]+$/u;
export const TEAM_NAME_MESSAGE = "name may only contain letters, numbers, spaces and . ' _ -";
export const SHORT_NAME_PATTERN = /^[A-Z0-9]{2,5}$/;
export const SHORT_NAME_MESSAGE = 'shortName must be 2-5 letters or digits';

export class CreateTeamDto {
  @Transform(cleanName)
  @IsString()
  @Length(3, 50)
  @Matches(TEAM_NAME_PATTERN, { message: TEAM_NAME_MESSAGE })
  name: string;

  @IsOptional()
  @Transform(cleanShortName)
  @Matches(SHORT_NAME_PATTERN, { message: SHORT_NAME_MESSAGE })
  shortName?: string;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  logoUrl?: string;

  // players to invite right away (each one accepts or rejects); the creator is the leader
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(49)
  @IsUUID('all', { each: true })
  inviteUserIds?: string[];
}

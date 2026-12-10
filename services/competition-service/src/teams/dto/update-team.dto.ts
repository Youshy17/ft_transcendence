import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, IsUUID, Length, Matches, MaxLength, ValidateIf } from 'class-validator';
import {
  cleanName,
  cleanShortName,
  SHORT_NAME_MESSAGE,
  SHORT_NAME_PATTERN,
  TEAM_NAME_MESSAGE,
  TEAM_NAME_PATTERN,
} from './create-team.dto.js';

/**
 * Every field is optional. For shortName, logoUrl and captainId,
 * null CLEARS the value; leaving the field out keeps it. name can't be cleared.
 */
export class UpdateTeamDto {
  @ValidateIf((o) => o.name !== undefined)
  @Transform(cleanName)
  @IsString()
  @Length(3, 50)
  @Matches(TEAM_NAME_PATTERN, { message: TEAM_NAME_MESSAGE })
  name?: string;

  @IsOptional()
  @Transform(cleanShortName)
  @Matches(SHORT_NAME_PATTERN, { message: SHORT_NAME_MESSAGE })
  shortName?: string | null;

  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(500)
  logoUrl?: string | null;

  // must be a member of the team
  @IsOptional()
  @IsUUID()
  captainId?: string | null;
}

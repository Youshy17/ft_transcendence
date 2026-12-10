import { PartialType } from '@nestjs/mapped-types';
import { CreateTournamentDto } from './create-tournament.dto.js';

/**
 * draft: every field can change.
 * registration open/closed: only name, description and dates.
 * later: nothing.
 */
export class UpdateTournamentDto extends PartialType(CreateTournamentDto) {}

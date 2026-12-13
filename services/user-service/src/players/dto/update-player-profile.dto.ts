import { PartialType } from '@nestjs/mapped-types';
import { CreatePlayerProfileDto } from './create-player-profile.dto.js';

// null is refused: every field of a player profile is required
export class UpdatePlayerProfileDto extends PartialType(CreatePlayerProfileDto, { skipNullProperties: false }) {}

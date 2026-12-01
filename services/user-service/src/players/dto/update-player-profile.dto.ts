import { PartialType } from '@nestjs/mapped-types';
import { CreatePlayerProfileDto } from './create-player-profile.dto.js';

export class UpdatePlayerProfileDto extends PartialType(CreatePlayerProfileDto) {}
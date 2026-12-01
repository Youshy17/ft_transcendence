import { Expose, Type } from 'class-transformer';
import { PlayerPosition } from '../../common/enums/player-position.enum.js';
import { PreferredFoot } from '../../common/enums/preferred-foot.enum.js';
import { PlayerStatsResponseDto } from './player-stats-response.dto.js';

export class PlayerResponseDto {
    @Expose() id: string;
    @Expose() userId: string;
    @Expose() position: PlayerPosition;
    @Expose() preferredFoot: PreferredFoot;
    @Expose() height: number;
    @Expose() weight: number;
    @Expose() jerseyNumber: number;
    @Expose() teamIds?: string[];
    @Expose() createdAt: Date;
    @Expose() updatedAt: Date;

    @Expose()
    @Type(() => PlayerStatsResponseDto)
    stats?: PlayerStatsResponseDto;
}
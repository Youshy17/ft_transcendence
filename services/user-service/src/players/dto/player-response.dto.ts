import { Expose } from 'class-transformer';
import { PlayerPosition } from '../../common/enums/player-position.enum.js';
import { PreferredFoot } from '../../common/enums/preferred-foot.enum.js';

export class PlayerResponseDto {
    @Expose() id: string;
    @Expose() userId: string;
    @Expose() position: PlayerPosition;
    @Expose() preferredFoot: PreferredFoot;
    @Expose() height: number;
    @Expose() weight: number;
    @Expose() jerseyNumber: number;
    @Expose() createdAt: Date;
    @Expose() updatedAt: Date;
}

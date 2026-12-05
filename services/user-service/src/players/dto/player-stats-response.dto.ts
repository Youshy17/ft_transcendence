import { Expose } from 'class-transformer';

export class PlayerStatsResponseDto {
    @Expose() matchesPlayed: number;
    @Expose() starts: number;
    @Expose() goals: number;
    @Expose() assists: number;
    @Expose() yellowCards: number;
    @Expose() redCards: number;
}
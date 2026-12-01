import { IsInt, Min, IsOptional } from 'class-validator';

export class UpdatePlayerStatsDto {
    @IsOptional()
    @IsInt() 
    @Min(0) 
    goals?: number;

    @IsOptional()
    @IsInt()
    @Min(0)
    starts?: number;
    
    @IsOptional()
    @IsInt()
    @Min(0)
    assists?: number;
    
    @IsOptional()
    @IsInt()
    @Min(0)
    yellowCards?: number;
    
    @IsOptional()
    @IsInt()
    @Min(0)
    redCards?: number;
    
    @IsOptional()
    @IsInt()
    @Min(0)
    matchesPlayed?: number;
}

import { Expose } from 'class-transformer';

export class PublicUserResponseDto {
    @Expose() id: string;
    @Expose() username: string;
    @Expose() firstName: string;
    @Expose() lastName: string;
    @Expose() nationality: string;
    @Expose() avatar?: string;
    @Expose() bio?: string;
}
import { Expose, Transform } from 'class-transformer';
import { avatarUrl } from '../../avatars/avatar-image.js';

export class PublicUserResponseDto {
    @Expose() id: string;
    @Expose() username: string;
    @Expose() firstName: string;
    @Expose() lastName: string;
    @Expose() nationality: string;
    @Expose() @Transform(({ obj }) => avatarUrl(obj.avatarFile)) avatarUrl: string;
    @Expose() bio?: string;
}
import { Expose, Transform } from 'class-transformer';
import { avatarUrl } from '../../avatars/avatar-image.js';
import { UserRole } from '../../common/enums/user-role.enum.js';

export class UserResponseDto 
{
  @Expose() id: string;
  @Expose() email: string;
  @Expose() firstName: string;
  @Expose() lastName: string;
  @Expose() username: string;
  @Expose() dateOfBirth: string;
  @Expose() nationality: string;
  @Expose() @Transform(({ obj }) => avatarUrl(obj.avatarFile)) avatarUrl: string;
  @Expose() bio?: string | null;
  @Expose() roles: UserRole[];
  @Expose() isVerified: boolean;
  @Expose() createdAt: Date;
}
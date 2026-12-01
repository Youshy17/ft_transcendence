import { Expose } from 'class-transformer';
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
  @Expose() avatar?: string | null;
  @Expose() bio?: string | null;
  @Expose() role: UserRole[];
  @Expose() isVerified: boolean;
  @Expose() createdAt: Date;
}
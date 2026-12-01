import {
  IsString, MaxLength, Matches,
  IsDateString, IsOptional, IsUrl, IsNotEmpty,
} from 'class-validator';

export class CreateUserDto {
  
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  firstName: string;
 
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  lastName: string;
  
  @IsString()
  @Matches(/^[a-zA-Z0-9_]{3,50}$/, {
    message: 'username must be 3-50 chars: letters, numbers, underscore',
  })
  username: string;
  
  @IsDateString()
  dateOfBirth: string;
  
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  nationality: string;

  @IsOptional()
  @IsUrl()
  @MaxLength(500)
  avatar?: string;

  @IsOptional()
  @IsString()
  bio?: string;
}
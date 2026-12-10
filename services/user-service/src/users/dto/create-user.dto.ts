import { Transform } from 'class-transformer';
import { IsString, MaxLength, Matches, IsOptional, IsUrl, IsNotEmpty } from 'class-validator';
import { IsBirthDate } from '../../common/decorators/is-birth-date.decorator.js';
import { cleanText } from '../../common/transforms.js';

export class CreateUserDto {
  
  @Transform(cleanText)
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  firstName: string;
 
  @Transform(cleanText)
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  lastName: string;
  
  @IsString()
  @Matches(/^[a-zA-Z0-9_]{3,50}$/, {
    message: 'username must be 3-50 chars: letters, numbers, underscore',
  })
  username: string;
  
  @IsBirthDate()
  dateOfBirth: string;
  
  @Transform(cleanText)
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
  @MaxLength(500)
  bio?: string | null;
}
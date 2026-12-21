import { Transform } from 'class-transformer';
import { IsString, MaxLength, Matches, IsOptional, IsNotEmpty } from 'class-validator';
import { IsBirthDate } from '../../common/decorators/is-birth-date.decorator.js';
import { cleanText } from '../../common/transforms.js';

/** letters of any alphabet, with one hyphen, space or apostrophe between two letters: Jean-Luc, Mary Ann, O'Brien */
const NAME = /^\p{L}[\p{L}\p{M}]*(?:[-' ’]\p{L}[\p{L}\p{M}]*)*$/u;
const NAME_MESSAGE = '$property may only hold letters, with one hyphen, space or apostrophe between two letters';

export class CreateUserDto {

  @Transform(cleanText)
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  @Matches(NAME, { message: NAME_MESSAGE })
  firstName: string;

  @Transform(cleanText)
  @IsNotEmpty()
  @IsString()
  @MaxLength(100)
  @Matches(NAME, { message: NAME_MESSAGE })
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
  @IsString()
  @MaxLength(500)
  bio?: string | null;
}
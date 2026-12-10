import { Transform } from 'class-transformer';
import { ArrayContains, ArrayUnique, IsArray, IsEnum, IsString, Length } from 'class-validator';
import { ApiScope } from '../entities/api-key.entity.js';

export class CreateApiKeyDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 50)
  name: string;

  // ["read"] or ["read", "write"]
  @IsArray()
  @ArrayUnique()
  @IsEnum(ApiScope, { each: true })
  @ArrayContains([ApiScope.READ], { message: 'scopes must be ["read"] or ["read", "write"]' })
  scopes: ApiScope[];
}

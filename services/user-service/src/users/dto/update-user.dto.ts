import { PartialType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto.js';

// null is refused unless the field is optional (PartialType skips null by default)
export class UpdateUserDto extends PartialType(CreateUserDto, { skipNullProperties: false }) {}

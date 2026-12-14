import { ValidationError, ValidationPipe } from '@nestjs/common';
import { badRequest } from './errors.js';

/** nested errors -> { name: ['...'], 'seeds.0.seed': ['...'] } */
function flatten(errors: ValidationError[], prefix = '', out: Record<string, string[]> = {}) {
  for (const e of errors) {
    const path = prefix ? `${prefix}.${e.property}` : e.property;
    if (e.constraints) out[path] = Object.values(e.constraints);
    if (e.children?.length) flatten(e.children, path, out);
  }
  return out;
}

/** DTO validation; failures become 400 invalid_input with details.fields */
export const validationPipe = () =>
  new ValidationPipe({
    whitelist: true,
    transform: true,
    exceptionFactory: (errors) => {
      const fields = flatten(errors);
      const first = Object.values(fields)[0]?.[0];
      return badRequest('invalid_input', first ?? 'The request is not valid.', { fields });
    },
  });

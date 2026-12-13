import { registerDecorator, ValidationOptions } from 'class-validator';

/** a real calendar day, YYYY-MM-DD, from 1900 until today */
export function isBirthDate(value: unknown, today = new Date()): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value) return false; // 2001-02-30
  return value >= '1900-01-01' && value <= today.toISOString().slice(0, 10);
}

export function IsBirthDate(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isBirthDate',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (value: unknown) => isBirthDate(value),
        defaultMessage: () => `${propertyName} must be a real date, YYYY-MM-DD, that is not in the future`,
      },
    });
}

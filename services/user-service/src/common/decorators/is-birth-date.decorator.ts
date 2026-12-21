import { registerDecorator, ValidationOptions } from 'class-validator';

const MIN_AGE = 12;
const MAX_AGE = 120; // the oldest person ever recorded lived to 122; nobody alive today is over 120

/** full years between two YYYY-MM-DD days; born on 29 February, the birthday is on 1 March in other years */
const ageOn = (birth: string, day: string) =>
  Number(day.slice(0, 4)) - Number(birth.slice(0, 4)) - (day.slice(5) < birth.slice(5) ? 1 : 0);

/** a real calendar day, YYYY-MM-DD, of someone aged 12 to 120 today (in UTC) */
export function isBirthDate(value: unknown, today = new Date()): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const day = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== value) return false; // 2001-02-30
  const age = ageOn(value, today.toISOString().slice(0, 10));
  return age >= MIN_AGE && age <= MAX_AGE;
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
        defaultMessage: () => `${propertyName} must be a real date, YYYY-MM-DD, for an age from ${MIN_AGE} to ${MAX_AGE}`,
      },
    });
}

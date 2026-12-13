/** copies the dto's values into the entity and returns the names of the fields that really changed */
export function applyChanges<T extends object>(entity: T, dto: object): string[] {
  const changed: string[] = [];
  for (const [field, value] of Object.entries(dto)) {
    if (value === undefined || entity[field] === value) continue;
    entity[field] = value;
    changed.push(field);
  }
  return changed;
}

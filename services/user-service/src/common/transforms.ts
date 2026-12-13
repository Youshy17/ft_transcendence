/** @Transform(cleanText): '  Ana   Maria ' -> 'Ana Maria', so a name made of spaces counts as empty */
export const cleanText = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value;

export enum SortOrder {
  ASC = 'asc',
  DESC = 'desc',
}

/** 'asc' -> 'ASC' for TypeORM */
export const toSqlOrder = (o: SortOrder): 'ASC' | 'DESC' => (o === SortOrder.DESC ? 'DESC' : 'ASC');

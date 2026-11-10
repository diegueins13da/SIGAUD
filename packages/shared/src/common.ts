import { z } from 'zod';

/** Fecha de negocio sin hora: `YYYY-MM-DD` (05 §1). */
export const dateOnlySchema = z.iso.date();

export const uuidSchema = z.uuid();

/** Paginación: `?page=1&pageSize=25`, máximo 100 (05 §1). */
export const MAX_PAGE_SIZE = 100;
export const DEFAULT_PAGE_SIZE = 25;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** Respuesta paginada `{ data, page, pageSize, total }`. */
export function paginatedSchema<T extends z.ZodType>(item: T) {
  return z.object({
    data: z.array(item),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE),
    total: z.number().int().min(0),
  });
}

/** Respuesta de éxito `{ data }`. */
export function dataSchema<T extends z.ZodType>(item: T) {
  return z.object({ data: item });
}

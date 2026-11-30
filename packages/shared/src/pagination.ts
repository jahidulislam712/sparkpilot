import { z } from "zod";

const searchSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(200).optional(),
);

export const paginationSchema = z
  .object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    cursor: z.string().trim().min(1).max(512).optional(),
    sort: z
      .string()
      .regex(/^[A-Za-z][A-Za-z0-9_]*(?::(?:asc|desc))?$/)
      .optional(),
    search: searchSchema,
  })
  .superRefine((query, context) => {
    if (query.page !== undefined && query.cursor !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["cursor"],
        message: "Use either page or cursor pagination, not both",
      });
    }
  });

export type PaginationParams = z.output<typeof paginationSchema>;

export interface PagePaginatedResult<T> {
  data: T[];
  pagination: {
    mode: "page";
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface CursorPaginatedResult<T> {
  data: T[];
  pagination: {
    mode: "cursor";
    limit: number;
    cursor: string | null;
    nextCursor: string | null;
    hasMore: boolean;
  };
}

export type PaginatedResult<T> = PagePaginatedResult<T> | CursorPaginatedResult<T>;

export function paginate<T>(
  rows: readonly T[],
  params: PaginationParams,
  metadata: { total: number } | { cursorFor: (item: T) => string },
): PaginatedResult<T> {
  const data = rows.slice(0, params.limit);

  if (params.cursor !== undefined) {
    if (!("cursorFor" in metadata)) {
      throw new TypeError("Cursor pagination requires cursorFor metadata");
    }

    const hasMore = rows.length > params.limit;
    let nextCursor: string | null = null;

    if (hasMore) {
      const lastItem = data[data.length - 1];
      if (lastItem === undefined) {
        throw new Error("Cannot create next cursor for an empty page");
      }

      nextCursor = metadata.cursorFor(lastItem);
      if (nextCursor.length === 0 || nextCursor.length > 512) {
        throw new RangeError("Generated cursor must contain 1 to 512 characters");
      }
    }

    return {
      data,
      pagination: {
        mode: "cursor",
        limit: params.limit,
        cursor: params.cursor,
        nextCursor,
        hasMore,
      },
    };
  }

  if (!("total" in metadata)) {
    throw new TypeError("Page pagination requires total metadata");
  }
  if (!Number.isSafeInteger(metadata.total) || metadata.total < 0) {
    throw new RangeError("Pagination total must be a non-negative safe integer");
  }

  const page = params.page ?? 1;
  const totalPages = Math.ceil(metadata.total / params.limit);

  return {
    data,
    pagination: {
      mode: "page",
      page,
      limit: params.limit,
      total: metadata.total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
}

import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../lib/api-client";
import { createQueryClient, getQueryClient } from "../lib/query-client";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

import { toast } from "sonner";

afterEach(() => {
  vi.mocked(toast.error).mockClear();
});

describe("query client error handling", () => {
  it("toasts query errors only when cached data exists", async () => {
    const queryClient = createQueryClient();
    const forbidden = new ApiError({
      status: 403,
      code: "FORBIDDEN",
      message: "Not allowed",
      details: null,
    });

    await expect(
      queryClient.fetchQuery({
        queryKey: ["initial-error"],
        queryFn: async () => {
          throw forbidden;
        },
        retry: false,
      }),
    ).rejects.toBe(forbidden);
    expect(toast.error).not.toHaveBeenCalled();

    queryClient.setQueryData(["cached-error"], { value: 1 });
    await expect(
      queryClient.fetchQuery({
        queryKey: ["cached-error"],
        queryFn: async () => {
          throw forbidden;
        },
        staleTime: 0,
        retry: false,
      }),
    ).rejects.toBe(forbidden);
    expect(toast.error).toHaveBeenCalledWith("Not allowed", {
      description: "FORBIDDEN",
    });

    queryClient.clear();
  });

  it("never toasts 401 errors and hides server error details", async () => {
    const queryClient = createQueryClient();
    queryClient.setQueryData(["unauthorized"], { value: 1 });
    await expect(
      queryClient.fetchQuery({
        queryKey: ["unauthorized"],
        queryFn: async () => {
          throw new ApiError({
            status: 401,
            code: "INVALID_ACCESS_TOKEN",
            message: "Expired",
            details: null,
          });
        },
        staleTime: 0,
        retry: false,
      }),
    ).rejects.toBeInstanceOf(ApiError);

    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationFn: async () => {
        throw new ApiError({
          status: 401,
          code: "INVALID_ACCESS_TOKEN",
          message: "Expired",
          details: null,
        });
      },
    });
    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(ApiError);
    expect(toast.error).not.toHaveBeenCalled();

    queryClient.setQueryData(["server-error"], { value: 1 });
    await expect(
      queryClient.fetchQuery({
        queryKey: ["server-error"],
        queryFn: async () => {
          throw new ApiError({
            status: 503,
            code: "INTERNAL_SERVER_ERROR",
            message: "Sensitive server text",
            details: null,
          });
        },
        staleTime: 0,
        retry: false,
      }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Something went wrong. Please try again.");
    queryClient.clear();
  });

  it("uses request-local clients on the server and one client in the browser", () => {
    vi.stubGlobal("window", undefined);
    expect(getQueryClient()).not.toBe(getQueryClient());

    vi.stubGlobal("window", {});
    expect(getQueryClient()).toBe(getQueryClient());
  });

  it("does not retry 4xx API errors", async () => {
    const queryClient = createQueryClient();
    let attempts = 0;

    await expect(
      queryClient.fetchQuery({
        queryKey: ["no-retry"],
        queryFn: async () => {
          attempts += 1;
          throw new ApiError({
            status: 403,
            code: "FORBIDDEN",
            message: "Not allowed",
            details: null,
          });
        },
      }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(attempts).toBe(1);
    queryClient.clear();
  });

  it("skips mutation toasts when meta.silent is true", async () => {
    const queryClient = createQueryClient();
    const mutation = queryClient.getMutationCache().build(queryClient, {
      meta: { silent: true },
      mutationFn: async () => {
        throw new ApiError({
          status: 400,
          code: "VALIDATION_ERROR",
          message: "Handled locally",
          details: null,
        });
      },
    });

    await expect(mutation.execute(undefined)).rejects.toBeInstanceOf(ApiError);
    expect(toast.error).not.toHaveBeenCalled();
    queryClient.clear();
  });
});

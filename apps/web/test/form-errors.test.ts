import { describe, expect, it, vi } from "vitest";
import type { UseFormSetError } from "react-hook-form";

import { ApiError } from "../lib/api-client";
import { applyApiFormErrors } from "../lib/form-errors";

interface SampleForm {
  email: string;
  password: string;
}

describe("applyApiFormErrors", () => {
  it("maps validation details onto matching form fields", () => {
    const setErrorMock = vi.fn();
    const setError: UseFormSetError<SampleForm> = setErrorMock;
    const error = new ApiError({
      status: 400,
      code: "VALIDATION_ERROR",
      message: "Request validation failed",
      details: [
        { field: "email", message: "Invalid email address" },
        { field: "ignoredField", message: "Ignored" },
      ],
    });

    const result = applyApiFormErrors(
      error,
      setError,
      new Set<keyof SampleForm>(["email", "password"]),
    );

    expect(setErrorMock).toHaveBeenCalledTimes(1);
    expect(setErrorMock).toHaveBeenCalledWith("email", {
      type: "server",
      message: "Invalid email address",
    });
    expect(result).toEqual({
      code: "VALIDATION_ERROR",
      message: "Please review the highlighted fields and try again.",
    });
  });

  it("masks 5xx errors and preserves domain error codes", () => {
    const setError: UseFormSetError<SampleForm> = vi.fn();

    const serverError = new ApiError({
      status: 500,
      code: "INTERNAL_SERVER_ERROR",
      message: "Database stack details",
      details: null,
    });
    expect(applyApiFormErrors(serverError, setError, new Set(["email"]))).toEqual({
      code: "INTERNAL_SERVER_ERROR",
      message: "Something went wrong. Please try again.",
    });

    const conflictError = new ApiError({
      status: 409,
      code: "EMAIL_ALREADY_REGISTERED",
      message: "Email address is already registered",
      details: null,
    });
    expect(applyApiFormErrors(conflictError, setError, new Set(["email"]))).toEqual({
      code: "EMAIL_ALREADY_REGISTERED",
      message: "Email address is already registered",
    });
  });
});

"use client";

import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { ApiError } from "./api-client";

interface ValidationIssueDetail {
  field: string;
  message: string;
}

function isValidationIssue(value: unknown): value is ValidationIssueDetail {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as ValidationIssueDetail).field === "string" &&
    typeof (value as ValidationIssueDetail).message === "string"
  );
}

export interface NormalizedFormError {
  code?: string;
  message: string;
}

export function applyApiFormErrors<TFieldValues extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<TFieldValues>,
  allowedFields: ReadonlySet<string>,
): NormalizedFormError {
  if (!(error instanceof ApiError)) {
    return {
      message: error instanceof Error ? error.message : "An unexpected error occurred.",
    };
  }

  if (error.status >= 500) {
    return {
      code: error.code,
      message: "Something went wrong. Please try again.",
    };
  }

  if (error.code === "VALIDATION_ERROR" && Array.isArray(error.details)) {
    let mappedField = false;

    for (const issue of error.details) {
      if (!isValidationIssue(issue)) {
        continue;
      }

      const field = issue.field as Path<TFieldValues>;
      if (allowedFields.has(field)) {
        setError(field, { type: "server", message: issue.message });
        mappedField = true;
      }
    }

    if (mappedField) {
      return {
        code: error.code,
        message: "Please review the highlighted fields and try again.",
      };
    }
  }

  return {
    code: error.code,
    message: error.message,
  };
}

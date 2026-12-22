import { ApiError } from "./api-client";

export type VerifyEmailFailureKind = "expired" | "invalid" | "other";

export function getVerifyEmailFailureKind(error: unknown): VerifyEmailFailureKind {
  if (!(error instanceof ApiError)) {
    return "other";
  }

  if (error.code === "VERIFICATION_TOKEN_EXPIRED") {
    return "expired";
  }

  if (error.code === "VERIFICATION_TOKEN_INVALID") {
    return "invalid";
  }

  if (error.status === 0 || error.status >= 500) {
    return "other";
  }

  return "invalid";
}

export function getVerifyEmailFailureText(kind: VerifyEmailFailureKind): string {
  switch (kind) {
    case "expired":
      return "This verification link has expired. Request a new email below.";
    case "invalid":
      return "This verification link is invalid or has already been used.";
    case "other":
      return "Something went wrong, try again";
  }
}

import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import VerifyEmailPage from "../app/(auth)/verify-email/page";
import { ApiError } from "../lib/api-client";
import { renderWithProviders } from "./test-utils";

vi.mock("next/link", () => ({
  default: ({ children, href, ...props }: { children: ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const verifyEmailToken = vi.fn();
const resendVerificationEmail = vi.fn();

vi.mock("../lib/auth-api", () => ({
  verifyEmailToken: (...args: unknown[]) => verifyEmailToken(...args),
  resendVerificationEmail: (...args: unknown[]) => resendVerificationEmail(...args),
}));

function setLocation({ hash = "", search = "", pathname = "/verify-email" } = {}) {
  window.history.replaceState(null, "", `${pathname}${search}${hash}`);
}

beforeEach(() => {
  verifyEmailToken.mockReset();
  resendVerificationEmail.mockReset();
  setLocation();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("VerifyEmailPage", () => {
  it("ignores a query-string token and shows the resend form", async () => {
    setLocation({ search: "?token=from-query" });

    renderWithProviders(<VerifyEmailPage />);

    expect(await screen.findByRole("heading", { name: "Verify your email" })).toBeInTheDocument();
    expect(screen.getByLabelText("Resend verification email")).toBeInTheDocument();
    expect(verifyEmailToken).not.toHaveBeenCalled();
  });

  it("verifies a fragment token and shows success", async () => {
    setLocation({ hash: "#token=fragment-token" });
    verifyEmailToken.mockResolvedValueOnce(undefined);

    renderWithProviders(<VerifyEmailPage />);

    expect(await screen.findByRole("heading", { name: "Email verified" })).toBeInTheDocument();
    expect(verifyEmailToken).toHaveBeenCalledWith({ token: "fragment-token" });
    expect(window.location.hash).toBe("");
  });

  it("sends verify exactly once under React.StrictMode", async () => {
    setLocation({ hash: "#token=strict-token", search: "?keep=1" });
    verifyEmailToken.mockResolvedValueOnce(undefined);

    renderWithProviders(
      <StrictMode>
        <VerifyEmailPage />
      </StrictMode>,
    );

    expect(await screen.findByRole("heading", { name: "Email verified" })).toBeInTheDocument();
    expect(verifyEmailToken).toHaveBeenCalledTimes(1);
    expect(verifyEmailToken).toHaveBeenCalledWith({ token: "strict-token" });
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      "/verify-email",
    );
  });

  it("shows expired failure text", async () => {
    setLocation({ hash: "#token=expired-token" });
    verifyEmailToken.mockRejectedValueOnce(
      new ApiError({
        status: 410,
        code: "VERIFICATION_TOKEN_EXPIRED",
        message: "Expired",
        details: null,
      }),
    );

    renderWithProviders(<VerifyEmailPage />);
    expect(
      await screen.findByText("This verification link has expired. Request a new email below."),
    ).toBeInTheDocument();
  });

  it("shows invalid failure text", async () => {
    setLocation({ hash: "#token=invalid-token" });
    verifyEmailToken.mockRejectedValueOnce(
      new ApiError({
        status: 400,
        code: "VERIFICATION_TOKEN_INVALID",
        message: "Invalid",
        details: null,
      }),
    );

    renderWithProviders(<VerifyEmailPage />);
    expect(
      await screen.findByText("This verification link is invalid or has already been used."),
    ).toBeInTheDocument();
  });

  it("shows other failure text for network errors", async () => {
    setLocation({ hash: "#token=network-token" });
    verifyEmailToken.mockRejectedValueOnce(
      new ApiError({
        status: 0,
        code: "NETWORK_ERROR",
        message: "Network request failed",
        details: null,
      }),
    );

    renderWithProviders(<VerifyEmailPage />);
    expect(await screen.findByText("Something went wrong, try again")).toBeInTheDocument();
  });

  it("starts a visible 60s cooldown after a successful resend", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    setLocation();
    resendVerificationEmail.mockResolvedValueOnce({
      message: "If an account exists, we sent email.",
    });

    renderWithProviders(<VerifyEmailPage />);

    expect(await screen.findByRole("heading", { name: "Verify your email" })).toBeInTheDocument();
    await user.type(screen.getByLabelText("Resend verification email"), "ada@example.com");
    await user.click(screen.getByRole("button", { name: "Send verification email" }));

    expect(await screen.findByText("If an account exists, we sent email.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Resend available in 60s/ })).toBeDisabled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByRole("button", { name: /Resend available in 59s/ })).toBeDisabled();
  });
});

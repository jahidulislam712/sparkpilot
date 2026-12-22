import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireSessionMarker } from "../lib/server-session";

const cookieGet = vi.fn<(name: string) => { value: string } | undefined>();
const redirect = vi.fn<(url: string) => never>();

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: cookieGet }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirect(url),
}));

beforeEach(() => {
  cookieGet.mockReset();
  redirect.mockReset();
});

describe("requireSessionMarker", () => {
  it("redirects to login when the marker is missing", async () => {
    cookieGet.mockReturnValue(undefined);

    await requireSessionMarker();

    expect(cookieGet).toHaveBeenCalledWith("sparkpilot_session");
    expect(redirect).toHaveBeenCalledWith("/login?next=%2Fdashboard");
  });

  it("does nothing when the marker is present", async () => {
    cookieGet.mockReturnValue({ value: "1" });

    await requireSessionMarker();

    expect(redirect).not.toHaveBeenCalled();
  });
});

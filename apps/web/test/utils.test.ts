import { describe, expect, it } from "vitest";

import { cn } from "../lib/utils";

describe("cn", () => {
  it("merges Tailwind classes and keeps the final conflicting class", () => {
    expect(cn("px-2 py-1", "px-4")).toBe("py-1 px-4");
  });

  it("ignores conditional false values", () => {
    const showHidden = false;
    expect(cn("base", showHidden && "hidden", "active")).toBe("base active");
  });
});

import { vi } from "vitest";

export class NotFoundSignal extends Error {}

export const nav = {
  params: {} as Record<string, string>,
  pathname: "/dashboard",
  push: vi.fn<(href: string) => void>(),
  replace: vi.fn<(href: string) => void>(),
};

export function resetNavigation(): void {
  nav.params = {};
  nav.pathname = "/dashboard";
  nav.push.mockReset();
  nav.replace.mockReset();
}

// Use with: vi.mock("next/navigation", async () => (await import("./navigation-mock")).navigationModule());
export function navigationModule() {
  return {
    useParams: () => nav.params,
    usePathname: () => nav.pathname,
    useRouter: () => ({ push: nav.push, replace: nav.replace }),
    notFound: (): never => {
      throw new NotFoundSignal("NEXT_HTTP_ERROR_FALLBACK;404");
    },
  };
}

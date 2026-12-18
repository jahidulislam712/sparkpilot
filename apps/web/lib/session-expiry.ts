import { buildLoginPath } from "./auth-token";
import { clearSessionMarker } from "./session-marker";

interface LoginRedirectRouter {
  replace: (href: string) => void;
}

export function createSessionExpiredHandler(
  router: LoginRedirectRouter,
  getLocation: () => { pathname: string; search: string },
): () => void {
  return () => {
    clearSessionMarker();
    const { pathname, search } = getLocation();
    if (pathname === "/login") {
      return;
    }
    router.replace(buildLoginPath(`${pathname}${search}`));
  };
}

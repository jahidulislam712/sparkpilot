export function extractTokenFromLocation(hash: string): string | null {
  const hashParams = new URLSearchParams(hash.startsWith("#") ? hash.slice(1) : hash);
  const hashToken = hashParams.get("token")?.trim();
  return hashToken || null;
}

export function buildLoginPath(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

export function getSafeRedirectPath(search: string, fallback = "/dashboard"): string {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const next = params.get("next")?.trim();
  if (!next) {
    return fallback;
  }

  try {
    const url = new URL(next, "http://localhost");
    if (url.origin !== "http://localhost") {
      return fallback;
    }

    const redirect = `${url.pathname}${url.search}${url.hash}`;
    if (!redirect.startsWith("/") || redirect.startsWith("//")) {
      return fallback;
    }

    let decodedPath: string;
    try {
      decodedPath = decodeURIComponent(url.pathname);
    } catch {
      return fallback;
    }

    if (decodedPath.startsWith("//") || decodedPath.includes("\\") || /^\/\s/.test(decodedPath)) {
      return fallback;
    }

    return redirect;
  } catch {
    return fallback;
  }
}

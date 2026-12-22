import { NextResponse, type NextRequest } from "next/server";

import { buildLoginPath } from "./lib/auth-token";
import { SESSION_MARKER_COOKIE } from "./lib/session-marker";

// Optimistic gate only: it reads the session marker, never the refresh token, and does no I/O.
export function proxy(request: NextRequest): NextResponse {
  if (request.cookies.get(SESSION_MARKER_COOKIE)?.value) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(buildLoginPath(`${pathname}${search}`), request.url));
}

export const config = {
  matcher: ["/dashboard/:path*"],
};

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { buildLoginPath } from "./auth-token";
import { SESSION_MARKER_COOKIE } from "./session-marker";

// Same optimistic check as the proxy. Layouts do not re-render on client navigations, so this
// only guards hard loads; the API remains the authority and no private data is fetched here.
export async function requireSessionMarker(next = "/dashboard"): Promise<void> {
  const cookieStore = await cookies();
  if (!cookieStore.get(SESSION_MARKER_COOKIE)?.value) {
    redirect(buildLoginPath(next));
  }
}

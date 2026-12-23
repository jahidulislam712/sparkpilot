import type { ReactNode } from "react";

import { OrgRouteGate } from "../../../../components/org/org-route-gate";
import { env } from "../../../../lib/env";

export default function OrganizationLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <OrgRouteGate supportEmail={env.SUPPORT_EMAIL}>{children}</OrgRouteGate>;
}

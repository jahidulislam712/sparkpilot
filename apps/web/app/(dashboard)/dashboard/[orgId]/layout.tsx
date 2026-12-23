import type { ReactNode } from "react";
import { env } from "@sparkpilot/config/env";

import { OrgRouteGate } from "../../../../components/org/org-route-gate";

export default function OrganizationLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <OrgRouteGate supportEmail={env.SUPPORT_EMAIL}>{children}</OrgRouteGate>;
}

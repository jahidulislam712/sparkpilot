import type { ReactNode } from "react";
import { getWebEnv } from "@sparkpilot/config/web-env";

import { OrgRouteGate } from "../../../../components/org/org-route-gate";

export default function OrganizationLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <OrgRouteGate supportEmail={getWebEnv().SUPPORT_EMAIL}>{children}</OrgRouteGate>;
}

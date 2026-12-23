import { AlertTriangle } from "lucide-react";

export function SuspendedOrganization({
  supportEmail = "support@sparkpilot.local",
}: {
  supportEmail?: string;
}) {
  return (
    <main className="grid min-h-[50vh] place-items-center px-6">
      <div className="max-w-md space-y-4 text-center">
        <AlertTriangle className="mx-auto size-8 text-destructive" />
        <h1 className="text-2xl font-semibold">Organization suspended</h1>
        <p className="text-sm text-muted-foreground">
          This organization is suspended. Contact support for help.
        </p>
        <a className="text-sm font-medium text-primary underline" href={`mailto:${supportEmail}`}>
          {supportEmail}
        </a>
      </div>
    </main>
  );
}

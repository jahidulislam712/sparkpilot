import type { ReactNode } from "react";
import Link from "next/link";

import { ModeToggle } from "../../components/mode-toggle";

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <main className="relative grid min-h-screen place-items-center px-6">
      <div className="absolute right-6 top-6">
        <ModeToggle />
      </div>
      <div className="w-full max-w-sm space-y-8">
        <Link href="/" className="block text-center font-semibold">
          SparkPilot
        </Link>
        {children}
      </div>
    </main>
  );
}

import type { ReactNode } from "react";
import Link from "next/link";

import { ModeToggle } from "../../components/mode-toggle";

export default function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <main className="relative grid min-h-screen place-items-center px-6">
      <div className="absolute right-6 top-6">
        <ModeToggle />
      </div>
      <div className="w-full max-w-md space-y-6 py-10">
        <Link href="/" className="block text-center text-lg font-semibold tracking-tight">
          SparkPilot
        </Link>
        {children}
      </div>
    </main>
  );
}

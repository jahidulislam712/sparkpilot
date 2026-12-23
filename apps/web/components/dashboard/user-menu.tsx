"use client";

import { PlatformRole } from "@sparkpilot/shared";
import { Loader2, LogOut, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";

import { useSession } from "../../lib/use-session";
import { Button } from "../ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

export function UserMenu() {
  const { user, status, signOut, isSigningOut } = useSession();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full bg-secondary text-xs font-medium"
          aria-label="Account menu"
        >
          {status === "loading" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : user ? (
            getInitials(user.name)
          ) : (
            "?"
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        {user ? (
          <>
            <DropdownMenuLabel className="space-y-0.5 px-2 py-1.5">
              <p className="truncate text-sm font-medium">{user.name}</p>
              <p className="truncate text-xs font-normal text-muted-foreground">{user.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="-mx-1 my-1 h-px bg-border" />
            {user.platformRole === PlatformRole.PLATFORM_ADMIN ? (
              <>
                <DropdownMenuItem asChild>
                  <Link href="/admin">
                    <ShieldCheck />
                    Admin console
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator className="-mx-1 my-1 h-px bg-border" />
              </>
            ) : null}
            <DropdownMenuItem asChild>
              <Link href="/account">
                <UserRound />
                Account
              </Link>
            </DropdownMenuItem>
          </>
        ) : null}
        <DropdownMenuItem disabled={isSigningOut} onSelect={signOut}>
          <LogOut className="size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

"use client";

import {
  BarChart3,
  Bell,
  Calendar,
  CalendarCheck,
  CreditCard,
  FileText,
  ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Scissors,
  Settings,
  Shield,
  Star,
  Tag,
  UserCog,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { BrandMark } from "@/components/shared/brand-mark";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

interface AdminNavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  permissions?: string[];
}

const ADMIN_NAV: AdminNavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/calendar", label: "Calendar", icon: Calendar, permissions: ["bookings:manage"] },
  { href: "/admin/bookings", label: "Bookings", icon: CalendarCheck, permissions: ["bookings:manage"] },
  { href: "/admin/services", label: "Services", icon: Scissors, permissions: ["services:manage"] },
  {
    href: "/admin/staff",
    label: "Staff",
    icon: UserCog,
    permissions: ["staff:manage", "staff:view", "bookings:manage"],
  },
  { href: "/admin/customers", label: "Customers", icon: Users, permissions: ["customers:manage"] },
  { href: "/admin/payments", label: "Payments", icon: CreditCard, permissions: ["payments:manage"] },
  { href: "/admin/coupons", label: "Coupons", icon: Tag, permissions: ["coupons:manage"] },
  { href: "/admin/reviews", label: "Reviews", icon: Star, permissions: ["reviews:manage"] },
  { href: "/admin/cms", label: "CMS", icon: FileText, permissions: ["cms:manage"] },
  { href: "/admin/media", label: "Media Library", icon: ImageIcon, permissions: ["cms:manage"] },
  { href: "/admin/notifications", label: "Notifications", icon: Bell, permissions: ["bookings:manage"] },
  { href: "/admin/reports", label: "Reports", icon: BarChart3, permissions: ["reports:view"] },
  { href: "/admin/users", label: "Admin Users", icon: Shield, permissions: ["users:manage"] },
  { href: "/admin/settings", label: "Settings", icon: Settings, permissions: ["settings:manage"] },
  { href: "/admin/account", label: "Account Security", icon: Shield },
];

export function AdminShell({
  children,
  adminName,
  adminRole,
  permissions = [],
}: {
  children: ReactNode;
  adminName: string;
  adminRole: string;
  permissions?: string[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const visibleNav = ADMIN_NAV.filter(
    (item) =>
      !item.permissions || item.permissions.some((perm) => permissions.includes(perm)),
  );

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  const navList = (onNavigate?: () => void) => (
    <nav className="space-y-1 px-3 py-3">
      {visibleNav.map((item) => {
        const active =
          item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors",
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-card lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-border px-4">
          <BrandMark />
          <div className="leading-tight">
            <p className="text-sm font-semibold">Atelier Admin</p>
            <p className="text-[11px] text-muted-foreground">{adminRole}</p>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">{navList()}</div>
        <div className="border-t border-border p-3">
          <Link
            href="/"
            className="mb-2 block rounded-xl px-3 py-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            ← Customer App
          </Link>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start rounded-xl text-xs"
            onClick={signOut}
          >
            <LogOut className="mr-2 size-3.5" /> Sign Out
          </Button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-border bg-card/90 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-2.5">
            <Sheet open={open} onOpenChange={setOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Menu">
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-64 p-0">
                <SheetTitle className="sr-only">Admin Navigation</SheetTitle>
                <div className="flex h-14 items-center gap-2 border-b border-border px-4">
                  <BrandMark />
                  <span className="text-sm font-semibold">Atelier Admin</span>
                </div>
                <div className="overflow-y-auto">{navList(() => setOpen(false))}</div>
              </SheetContent>
            </Sheet>
            <span className="text-sm font-semibold lg:hidden">Atelier Admin</span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="text-right">
              <p className="font-semibold text-foreground">{adminName}</p>
              <p className="text-[11px] text-muted-foreground">{adminRole}</p>
            </div>
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={signOut} aria-label="Sign out">
              <LogOut className="size-4" />
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

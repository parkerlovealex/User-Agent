"use client";
import Link from "next/link";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Link2,
  Rows3,
  Monitor,
  Settings2,
  Flag,
  Shield,
  QrCode,
  Files,
  Database,
  FlaskConical,
  Target,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
const nav = [
  { path: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { path: "/admin/smartlinks", label: "Smartlinks", icon: Link2 },
  { path: "/admin/conversions", label: "Conversions", icon: Target },
  { path: "/admin/records", label: "Visits", icon: Rows3 },
  { path: "/admin/devices", label: "Devices", icon: Monitor },
  { path: "/admin/catalog", label: "Device Catalog", icon: Database },
  { path: "/admin/catalog/research", label: "Catalog Research", icon: FlaskConical },
  { path: "/admin/reports", label: "Reports", icon: Flag },
  { path: "/admin/qr", label: "QR Studio", icon: QrCode },
  { path: "/admin/bulk", label: "Bulk Operations", icon: Files },
  { path: "/admin/security", label: "Security Center", icon: Shield },
  { path: "/admin/settings", label: "Settings", icon: Settings2 },
] as const satisfies ReadonlyArray<{
  path: Route;
  label: string;
  icon: LucideIcon;
}>;
export function AdminNav() {
  const current = usePathname();
  return (
    <nav aria-label="Main navigation">
      {nav.map(({ path, label, icon: Icon }) => (
        <Link
          aria-current={
            path === "/admin"
              ? current === path
                ? "page"
                : undefined
              : path === "/admin/catalog"
                ? current === path
                  ? "page"
                  : undefined
                : current === path || current.startsWith(`${path}/`)
                  ? "page"
                  : undefined
          }
          key={path}
          href={path}
        >
          <Icon size={20} aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  );
}

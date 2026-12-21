"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  ClipboardCheck,
  Laptop,
  LogOut,
  Menu,
  Moon,
  Package,
  Rocket,
  ShieldCheck,
  Sun,
  Server,
  Terminal,
  Users,
  Wrench,
  X,
} from "lucide-react";
import type { SessionUser } from "@/lib/rbac";

interface AppShellProps {
  user: SessionUser;
  openAlertsCount?: number;
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: typeof Activity;
  badge?: number;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export function AppShell({ user, openAlertsCount, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [darkMode, setDarkMode] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [liveAlertsCount, setLiveAlertsCount] = useState<number>(openAlertsCount ?? 0);

  useEffect(() => {
    const saved = localStorage.getItem("msp_theme");
    const isDark = saved === "dark";
    setDarkMode(isDark);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  useEffect(() => {
    if (openAlertsCount !== undefined) {
      setLiveAlertsCount(openAlertsCount);
    }
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/alerts");
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data.alerts)) {
          const open = data.alerts.filter(
            (a: { isResolved: boolean }) => !a.isResolved
          ).length;
          setLiveAlertsCount(open);
        }
      } catch {
        // ignore network hiccups for badge
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, openAlertsCount]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const toggleTheme = () => {
    const next = !darkMode;
    setDarkMode(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("msp_theme", next ? "dark" : "light");
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const navGroups: NavGroup[] = [
    {
      title: "Operasional",
      items: [
        { href: "/fleet", label: "Monitoring SPPG", icon: Activity },
        {
          href: "/alerts",
          label: "Peringatan SLA",
          icon: AlertTriangle,
          badge: liveAlertsCount > 0 ? liveAlertsCount : undefined,
        },
        { href: "/tickets", label: "Tiket SLA 48j", icon: Wrench },
      ],
    },
    ...(user.role === "superadmin" || user.role === "teknisi"
      ? [
          {
            title: "Teknis & Aset",
            items: [
              ...(user.role === "superadmin"
                ? [{ href: "/tenants", label: "Klien / Tenant", icon: Building2 }]
                : []),
              { href: "/onboarding", label: "Onboarding SPPG", icon: Rocket },
              { href: "/provisioning", label: "Provisioning", icon: Terminal },
              { href: "/remote", label: "Remote Access", icon: Laptop },
              { href: "/pools", label: "Spare-Part Pool", icon: Package },
            ],
          },
        ]
      : []),
    ...(user.role === "superadmin"
      ? [
          {
            title: "Administrasi",
            items: [
              { href: "/admin", label: "Admin Master Data", icon: Server },
              { href: "/admin/users", label: "Manajemen User", icon: Users },
            ],
          },
        ]
      : []),
    {
      title: "Kepatuhan",
      items: [{ href: "/compliance", label: "Logbook & BAST", icon: ClipboardCheck }],
    },
  ];

  const renderNavGroups = () => (
    <div className="space-y-4">
      {navGroups.map((group) => (
        <div key={group.title} className="space-y-1">
          <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {group.title}
          </div>
          <nav className="space-y-0.5">
            {group.items.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-medium transition-colors ${
                    active
                      ? "bg-[var(--accent-primary)] text-white"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                        active ? "bg-white/20 text-white" : "bg-rose-500 text-white"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Top Header */}
      <header className="h-13 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 flex items-center justify-between sticky top-0 z-30 print:hidden">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] cursor-pointer"
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>

          <div className="w-8 h-8 rounded-md bg-[var(--accent-primary)] text-white flex items-center justify-center">
            <Server className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight tracking-tight">
              MSP Portal CCTV-SPPG
            </div>
            <div className="text-[11px] text-[var(--text-muted)] leading-tight flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-500" />
              <span className="hidden sm:inline">Zero-Video-Access • Kepka BGN 63573/2026</span>
              <span className="sm:hidden">Zero-Video-Access</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="px-2.5 py-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-xs font-medium flex items-center gap-1.5 hover:opacity-90 cursor-pointer"
            title="Ganti Mode Tampilan (Light BGN / NOC Dark)"
          >
            {darkMode ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">NOC Dark</span>
              </>
            )}
          </button>

          <div className="hidden md:flex flex-col items-end text-right">
            <span className="text-xs font-medium leading-tight">{user.name}</span>
            <span className="text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--text-secondary)] font-mono">
              {user.role}
            </span>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="p-1.5 rounded-md border border-[var(--border-subtle)] hover:bg-rose-500/10 hover:text-rose-500 transition-colors cursor-pointer"
            title="Keluar"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 print:hidden">
          {renderNavGroups()}
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Left Navigation Rail (208px) */}
        <aside className="w-[208px] shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 hidden md:flex flex-col justify-between gap-4 print:hidden">
          {renderNavGroups()}

          <div className="p-2.5 rounded-md bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)] space-y-1">
            <div className="font-semibold text-[var(--text-secondary)]">Standar Juknis</div>
            <div>• Min. 10 Kamera Kritis</div>
            <div>• Retensi NVR ≥ 30 Hari</div>
            <div>• Internet ≥ 50 Mbps (1:1)</div>
            <div>• Tunnel Tailscale + ONVIF</div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 min-w-0 p-4 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}

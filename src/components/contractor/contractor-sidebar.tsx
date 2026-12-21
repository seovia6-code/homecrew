"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { hardSignOut } from "@/lib/client-sign-out";
import { useEffect, useState, useTransition } from "react";
import { getMyNotificationsAction } from "@/actions/notifications";
import { BrandLogo } from "@/components/brand-logo";
import {
  LayoutDashboard,
  Wrench,
  ClipboardList,
  Plus,
  LogOut,
  Home,
  User,
  ChevronRight,
  TrendingUp,
  Star,
  PoundSterling,
  BarChart3,
  FileText,
  Users,
  MessageCircle,
  Bell,
  Landmark,
  Inbox,
  Briefcase,
} from "lucide-react";

const NAV_SECTIONS = [
  {
    label: "Overview",
    items: [
      { href: "/construction/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/construction/notifications", label: "Notifications", icon: Bell },
    ],
  },
  {
    label: "Services",
    items: [
      { href: "/construction/services", label: "My Services", icon: Wrench },
      { href: "/construction/services/new", label: "Add Service", icon: Plus },
    ],
  },
  {
    label: "Jobs",
    items: [
      { href: "/construction/invitations", label: "Job Invitations", icon: Inbox },
      { href: "/construction/jobs", label: "Accepted Jobs", icon: Briefcase },
      { href: "/construction/messages", label: "Messages", icon: MessageCircle },
      { href: "/construction/reviews", label: "Reviews", icon: Star },
    ],
  },
  {
    label: "Finance",
    items: [
      { href: "/construction/billing", label: "Billing & Invoices", icon: FileText },
      { href: "/construction/payouts", label: "Payouts & Verify", icon: Landmark },
      { href: "/construction/earnings", label: "Earnings", icon: PoundSterling },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/construction/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/construction/team", label: "My Team", icon: Users },
      { href: "/construction/profile", label: "My Profile", icon: User },
    ],
  },
];

interface ContractorSidebarProps {
  user: { name?: string | null; email?: string | null; image?: string | null };
  onClose?: () => void;
  /** Google traders must set postcode before navigating */
  locked?: boolean;
}

export function ContractorSidebar({ user, onClose, locked = false }: ContractorSidebarProps) {
  const pathname = usePathname();
  const [signingOut, startSignOut] = useTransition();
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
    if (locked) return;
    let cancelled = false;

    async function load() {
      try {
        const res = await getMyNotificationsAction(1);
        if (!cancelled) setUnreadNotifications(res.unreadCount);
      } catch {
        if (!cancelled) setUnreadNotifications(0);
      }
    }

    load();
    const timer = setInterval(load, 45000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [locked]);

  function isActive(href: string) {
    if (href === "/construction/dashboard") return pathname === "/construction/dashboard";
    return pathname.startsWith(href);
  }

  function handleSignOut() {
    startSignOut(async () => {
      await hardSignOut("signedOut");
    });
  }

  const initials = user.name
    ?.split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase() ?? "C";

  return (
    <div className="flex h-full min-h-0 w-64 flex-col bg-white border-r border-gray-100">
      {/* Logo */}
      <div className="flex items-center justify-between h-16 px-5 border-b border-gray-100 shrink-0">
        <Link href="/construction/dashboard" className="flex max-w-[13rem] items-center">
          <BrandLogo size="sm" caption="Trader Portal" />
        </Link>
        {onClose && (
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 lg:hidden">
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {locked && (
        <div className="mx-3 mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold leading-snug text-amber-900">
          Update profile: add your UK postcode to unlock the dashboard.
        </div>
      )}

      {/* Nav */}
      <nav
        className={cn(
          "min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-5",
          locked && "pointer-events-none opacity-40 select-none"
        )}
        aria-disabled={locked}
      >
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-3 mb-1.5">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                const count =
                  item.href === "/construction/notifications" ? unreadNotifications : 0;
                return (
                  <Link
                    key={item.href}
                    href={locked ? "#" : item.href}
                    onClick={(e) => {
                      if (locked) {
                        e.preventDefault();
                        return;
                      }
                      onClose?.();
                    }}
                    tabIndex={locked ? -1 : undefined}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                      active
                        ? "bg-orange-50 text-orange-700"
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    )}
                  >
                    <Icon className={cn("w-4 h-4 shrink-0", active ? "text-orange-500" : "text-gray-400")} />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {count > 0 ? (
                      <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1.5 text-[10px] font-bold leading-none text-white">
                        {count > 99 ? "99+" : count}
                      </span>
                    ) : (
                      active && <div className="ml-auto w-1.5 h-1.5 bg-orange-500 rounded-full" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Back to landing */}
      <div className="px-3 pb-2">
        <Link href="/" className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors">
          <Home className="w-4 h-4 text-gray-400" />
          Back to Home
        </Link>
      </div>

      {/* User card */}
      <div className="p-3 border-t border-gray-100 shrink-0">
        <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-gray-50 transition-colors">
          <div className="w-8 h-8 bg-orange-500 rounded-full flex items-center justify-center overflow-hidden text-white text-xs font-bold shrink-0">
            {user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.image} alt="" className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-900 truncate">{user.name?.split(" — ")[0] ?? user.name}</p>
            <p className="text-xs text-gray-400 truncate">{user.email}</p>
          </div>
          <button onClick={handleSignOut} disabled={signingOut} title="Sign out"
            className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0">
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

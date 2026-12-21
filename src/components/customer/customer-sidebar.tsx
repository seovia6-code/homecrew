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
  User,
  LogOut,
  Star,
  Home,
  ChevronRight,
  MessageCircle,
  Bell,
  Briefcase,
} from "lucide-react";

const NAV_SECTIONS = [
  {
    label: "Overview",
    items: [
      { href: "/customer/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/customer/notifications", label: "Notifications", icon: Bell },
    ],
  },
  {
    label: "Jobs & Services",
    items: [
      { href: "/customer/services", label: "Browse Services", icon: Wrench },
      { href: "/customer/jobs/new", label: "Post a Job", icon: ClipboardList },
      { href: "/customer/jobs", label: "My Jobs", icon: Briefcase },
      { href: "/customer/messages", label: "Messages", icon: MessageCircle },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/customer/profile", label: "My Profile", icon: User },
    ],
  },
];

interface CustomerSidebarProps {
  user: { name?: string | null; email?: string | null; image?: string | null };
  onClose?: () => void;
}

export function CustomerSidebar({ user, onClose }: CustomerSidebarProps) {
  const pathname = usePathname();
  const [signingOut, startSignOut] = useTransition();
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  useEffect(() => {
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
  }, []);

  function isActive(href: string) {
    if (href === "/customer/dashboard") return pathname === "/customer/dashboard";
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
        <Link href="/customer/dashboard" className="flex max-w-[13rem] items-center">
          <BrandLogo size="sm" caption="Customer Portal" />
        </Link>
        {onClose && (
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 lg:hidden">
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Nav */}
      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 space-y-6">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest px-3 mb-2">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href);
                const count =
                  item.href === "/customer/notifications" ? unreadNotifications : 0;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all",
                      active
                        ? "bg-orange-50 text-[#0B2A4A]"
                        : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-orange-500" : "text-gray-400"
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {count > 0 ? (
                      <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-orange-500 px-1.5 text-[10px] font-bold leading-none text-white">
                        {count > 99 ? "99+" : count}
                      </span>
                    ) : (
                      active && <div className="ml-auto h-1.5 w-1.5 rounded-full bg-orange-500" />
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
        <Link
          href="/"
          className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors"
        >
          <Home className="w-4 h-4 text-gray-400" />
          Back to Home
        </Link>
      </div>

      {/* User card */}
      <div className="p-3 border-t border-gray-100 shrink-0">
        <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-gray-50 transition-colors">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0B2A4A] text-xs font-bold text-white">
            {user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.image} alt="" className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-gray-900 truncate">{user.name}</p>
            <p className="text-xs text-gray-400 truncate">{user.email}</p>
          </div>
          <button
            onClick={handleSignOut}
            disabled={signingOut}
            title="Sign out"
            className="w-7 h-7 flex items-center justify-center text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole } from "@/generated/prisma";
import prisma from "@/lib/prisma";
import { NotificationsList } from "@/components/notifications/notifications-list";
import {
  collapseDuplicateNotifications,
  scopeNotificationsToUser,
} from "@/lib/notifications";
import { Bell } from "lucide-react";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Notifications" };

export default async function CustomerNotificationsPage() {
  const session = await requireAuth([UserRole.CLIENT]);

  const userId = session.user.id;
  if (!userId) redirect("/login?error=SessionRequired");

  const raw = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  // TC-033 / NOT-001: one logical acceptance → one card (collapse legacy duplicates)
  const items = collapseDuplicateNotifications(
    await scopeNotificationsToUser(userId, UserRole.CLIENT, raw)
  );

  const unread = items.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6 p-4 lg:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900">
            <Bell className="h-6 w-6 text-orange-600" />
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Updates on your service requests and messages
          </p>
        </div>
        <div className="flex gap-3 text-sm">
          <span className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-semibold text-slate-700 shadow-sm">
            {items.length} total
          </span>
          <span className="rounded-xl border border-orange-100 bg-orange-50 px-3 py-2 font-semibold text-[#0B2A4A]">
            {unread} unread
          </span>
        </div>
      </div>
      <NotificationsList items={items} />
    </div>
  );
}

"use server";

import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { revalidatePath } from "next/cache";
import { getRoleHome } from "@/lib/role-home";
import { collapseDuplicateNotifications, scopeNotificationsToUser } from "@/lib/notifications";

function notificationsPathForRole(role?: string | null) {
  if (role === "CLIENT") return "/customer/notifications";
  if (role === "CONTRACTOR") return "/construction/notifications";
  return "/notifications";
}

export async function getMyNotificationsAction(limit = 20) {
  const session = await requireAuth();
  const userId = session.user.id;
  const role = (session.user as { role?: string }).role;
  if (!userId) return { items: [], unreadCount: 0 };

  const rawItems = await prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: Math.max(limit * 2, 40),
  });

  const visible = await scopeNotificationsToUser(userId, role, rawItems);
  const items = collapseDuplicateNotifications(visible).slice(0, limit);

  return {
    items,
    unreadCount: visible.filter((item) => !item.isRead).length,
  };
}

export async function markNotificationReadAction(id: string) {
  const session = await requireAuth();
  const role = (session.user as { role?: string }).role;

  await prisma.notification.updateMany({
    where: { id, userId: session.user.id },
    data: { isRead: true },
  });

  revalidatePath(notificationsPathForRole(role));
  revalidatePath(getRoleHome(role));
  return { success: true as const };
}

export async function markAllNotificationsReadAction() {
  const session = await requireAuth();
  const role = (session.user as { role?: string }).role;

  await prisma.notification.updateMany({
    where: { userId: session.user.id, isRead: false },
    data: { isRead: true },
  });

  revalidatePath(notificationsPathForRole(role));
  revalidatePath(getRoleHome(role));
  return { success: true as const };
}

export async function deleteNotificationAction(id: string) {
  const session = await requireAuth();
  const role = (session.user as { role?: string }).role;

  await prisma.notification.deleteMany({
    where: { id, userId: session.user.id },
  });

  revalidatePath(notificationsPathForRole(role));
  return { success: true as const };
}

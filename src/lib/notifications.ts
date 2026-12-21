import prisma from "@/lib/prisma";
import { UserRole } from "@/generated/prisma";

export type NotificationType = "INFO" | "SUCCESS" | "WARNING" | "ERROR";

type CreateNotificationInput = {
  userId: string;
  title: string;
  message: string;
  type?: NotificationType;
  link?: string;
  /**
   * Logical event id (NOT-001 / TC-033). When set, a second create with the same
   * userId+eventKey is skipped so one acceptance does not spam identical cards.
   * Omit for intentional reminders or one-off messages.
   */
  eventKey?: string;
};

/** Create a single in-app notification (fire-and-forget safe). Dedupes by eventKey when provided. */
export async function createNotification(input: CreateNotificationInput) {
  try {
    if (input.eventKey) {
      const existing = await prisma.notification.findFirst({
        where: { userId: input.userId, eventKey: input.eventKey },
        select: { id: true },
      });
      if (existing) return { created: false as const, id: existing.id };
    }

    const row = await prisma.notification.create({
      data: {
        userId: input.userId,
        title: input.title,
        message: input.message,
        type: input.type ?? "INFO",
        link: input.link,
        eventKey: input.eventKey ?? null,
      },
      select: { id: true },
    });
    return { created: true as const, id: row.id };
  } catch (err) {
    console.error("[NOTIFICATION]", err);
    return { created: false as const, id: null };
  }
}

/** Notify many users with the same payload. */
export async function notifyUsers(
  userIds: string[],
  payload: Omit<CreateNotificationInput, "userId">
) {
  const unique = [...new Set(userIds.filter(Boolean))];
  await Promise.all(unique.map((userId) => createNotification({ ...payload, userId })));
}

/** Notify all ADMIN + SUPER_ADMIN users. */
export async function notifyAdmins(payload: Omit<CreateNotificationInput, "userId">) {
  try {
    const admins = await prisma.user.findMany({
      where: {
        role: { in: [UserRole.ADMIN, UserRole.SUPER_ADMIN] },
        isActive: true,
      },
      select: { id: true },
    });
    await notifyUsers(
      admins.map((a) => a.id),
      payload
    );
  } catch (err) {
    console.error("[NOTIFY_ADMINS]", err);
  }
}

/**
 * Collapse identical logical alerts for display (legacy rows without eventKey).
 * Keeps the newest card per eventKey, or per title+link when eventKey is missing.
 */
export function collapseDuplicateNotifications<
  T extends {
    id: string;
    title: string;
    link: string | null;
    eventKey?: string | null;
    createdAt: Date | string;
    isRead: boolean;
  },
>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of items) {
    const key =
      item.eventKey && item.eventKey.length > 0
        ? `ek:${item.eventKey}`
        : `tl:${item.title}::${item.link ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

/**
 * Drop alerts that clearly belong to another portal (defense in depth).
 * Notifications are already stored per userId — this only filters cross-link leaks.
 */
/** Chat alerts use /customer/messages/:id or /construction/messages/:id. */
export function messageThreadId(link: string | null | undefined): string | null {
  if (!link) return null;
  const match = link.match(/\/messages\/([^/?#]+)/);
  return match?.[1] ?? null;
}

export function isMessageNotification(item: { title: string; link: string | null }): boolean {
  return messageThreadId(item.link) != null || /^new message\b/i.test(item.title);
}

/**
 * A chat notification is visible only to the customer or trader in that thread.
 * Other alerts stay on the account they were already saved to.
 */
export function notificationVisibleToUser<
  T extends { title: string; link: string | null },
>(
  item: T,
  userId: string,
  participants: { clientId: string; contractorId: string } | null
): boolean {
  if (!isMessageNotification(item)) return true;
  const threadId = messageThreadId(item.link);
  if (!threadId || !participants || !item.link) return false;
  // Customer sent it → only that trader. Trader sent it → only that customer.
  if (item.link.includes("/construction/messages/")) {
    return participants.contractorId === userId;
  }
  if (item.link.includes("/customer/messages/")) {
    return participants.clientId === userId;
  }
  return false;
}

export async function scopeNotificationsToUser<
  T extends { title: string; link: string | null },
>(userId: string, role: string | null | undefined, items: T[]): Promise<T[]> {
  const roleFiltered = filterNotificationsForRole(items, role);
  const threadIds = [
    ...new Set(
      roleFiltered
        .map((item) => messageThreadId(item.link))
        .filter((id): id is string => Boolean(id))
    ),
  ];
  if (threadIds.length === 0) {
    return roleFiltered.filter((item) => !isMessageNotification(item));
  }

  const threads = await prisma.serviceRequest.findMany({
    where: { id: { in: threadIds } },
    select: {
      id: true,
      clientId: true,
      service: { select: { contractorId: true } },
    },
  });
  const byId = new Map(
    threads.map((thread) => [
      thread.id,
      { clientId: thread.clientId, contractorId: thread.service.contractorId },
    ])
  );

  return roleFiltered.filter((item) =>
    notificationVisibleToUser(item, userId, byId.get(messageThreadId(item.link) ?? "") ?? null)
  );
}

export function filterNotificationsForRole<
  T extends { link: string | null },
>(items: T[], role?: string | null): T[] {
  if (!role) return items;

  return items.filter((item) => {
    const link = item.link ?? "";
    if (!link) return true;

    if (role === UserRole.CLIENT) {
      if (link.startsWith("/construction")) return false;
      if (link.startsWith("/dashboard") || link === "/projects" || link.startsWith("/projects/")) {
        return false;
      }
      return true;
    }

    if (role === UserRole.CONTRACTOR) {
      if (link.startsWith("/customer")) return false;
      return true;
    }

    // Staff / admin: keep all of their own user-scoped alerts
    return true;
  });
}

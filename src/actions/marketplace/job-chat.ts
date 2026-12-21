"use server";

import prisma from "@/lib/prisma";
import { requireAuth } from "@/lib/auth-utils";
import { UserRole, InvitationStatus, MarketplaceJobStatus } from "@/generated/prisma";
import { sendTemplateEmail } from "@/lib/email";
import { getAppUrl } from "@/lib/app-url";
import { createNotification } from "@/lib/notifications";
import { contactDetailsBlockedMessage, containsContactDetails } from "@/lib/chat-contact-guard";

const CLOSED_JOBS: MarketplaceJobStatus[] = [
  MarketplaceJobStatus.CANCELLED,
  MarketplaceJobStatus.EXPIRED,
];
const CLOSED_INVITATIONS: InvitationStatus[] = [
  InvitationStatus.DECLINED,
  InvitationStatus.EXPIRED,
];

type JobChatMessage = {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  senderName: string;
};

/** A thread is one customer ↔ one invited trader on one job. */
async function authorize(jobId: string, traderId: string, userId: string, role: string) {
  if (!jobId || !traderId) return { error: "Missing conversation." as const };

  const job = await prisma.marketplaceJob.findUnique({
    where: { id: jobId },
    select: {
      id: true,
      title: true,
      status: true,
      clientId: true,
      client: { select: { id: true, name: true, email: true } },
    },
  });
  if (!job) return { error: "Job not found." as const };

  const invitation = await prisma.jobInvitation.findFirst({
    where: { jobId, traderId },
    orderBy: { createdAt: "desc" },
    select: { id: true, status: true, trader: { select: { id: true, name: true, email: true } } },
  });
  if (!invitation) return { error: "This trader is not invited to the job." as const };

  const isClient = role === UserRole.CLIENT && job.clientId === userId;
  const isTrader = role === UserRole.CONTRACTOR && traderId === userId;
  if (!isClient && !isTrader) {
    return { error: "You are not allowed to access this conversation." as const };
  }

  return { job, invitation, trader: invitation.trader, isClient, isTrader };
}

function toDto(row: {
  id: string;
  body: string;
  createdAt: Date;
  senderId: string;
  sender: { name: string };
}): JobChatMessage {
  return {
    id: row.id,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    senderId: row.senderId,
    senderName: row.sender.name,
  };
}

export async function getJobChatAction(jobId: string, traderId: string) {
  const session = await requireAuth([UserRole.CLIENT, UserRole.CONTRACTOR]);
  const role = (session.user as { role?: string }).role ?? "";

  const result = await authorize(jobId, traderId, session.user.id, role);
  if ("error" in result) {
    return { success: false as const, message: result.error, messages: [] as JobChatMessage[] };
  }

  const rows = await prisma.jobMessage.findMany({
    where: { jobId, traderId },
    orderBy: { createdAt: "asc" },
    include: { sender: { select: { name: true } } },
  });
  return { success: true as const, messages: rows.map(toDto) };
}

export async function sendJobMessageAction(jobId: string, traderId: string, bodyRaw: string) {
  const session = await requireAuth([UserRole.CLIENT, UserRole.CONTRACTOR]);
  const userId = session.user.id;
  const role = (session.user as { role?: string }).role ?? "";

  const body = String(bodyRaw ?? "").trim();
  if (!body) return { success: false as const, message: "Write a message first." };
  if (body.length > 2000) return { success: false as const, message: "Message is too long." };
  if (containsContactDetails(body)) {
    return { success: false as const, message: contactDetailsBlockedMessage() };
  }

  const result = await authorize(jobId, traderId, userId, role);
  if ("error" in result) return { success: false as const, message: result.error };

  if (
    CLOSED_JOBS.includes(result.job.status) ||
    CLOSED_INVITATIONS.includes(result.invitation.status)
  ) {
    return { success: false as const, message: "Messaging is closed for this job." };
  }

  const created = await prisma.jobMessage.create({
    data: { body, jobId, traderId, senderId: userId },
    include: { sender: { select: { name: true } } },
  });

  const recipient = result.isClient ? result.trader : result.job.client;
  const senderName = created.sender.name.split(" — ")[0];
  const link = result.isClient
    ? `/construction/invitations/${result.invitation.id}`
    : `/customer/jobs/${jobId}?chat=${traderId}`;

  void sendTemplateEmail("new_message", recipient.email, {
    recipientName: recipient.name.split(" — ")[0],
    senderName,
    serviceTitle: result.job.title,
    messagePreview: body.slice(0, 200),
    messagesUrl: `${getAppUrl()}${link}`,
  }).catch(() => {});

  void createNotification({
    userId: recipient.id,
    title: "New message about your job",
    message: `${senderName}: ${body.slice(0, 120)}`,
    type: "INFO",
    link,
    eventKey: `job-message:${created.id}`,
  });

  return { success: true as const, message: toDto(created) };
}

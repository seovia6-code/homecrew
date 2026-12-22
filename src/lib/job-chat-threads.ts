import prisma from "@/lib/prisma";
import {
  InvitationStatus,
  MarketplaceJobStatus,
  QuoteStatus,
} from "@/generated/prisma";
import { getAvatarUrl } from "@/lib/avatar";

export type JobChatThread = {
  jobId: string;
  jobTitle: string;
  jobStatus: string;
  traderId: string;
  /** True when this trader's quote on the job has been accepted ("Accepted jobs" flow). */
  accepted: boolean;
  /** The person on the other side of the conversation. */
  otherName: string;
  otherPhoto: string | null;
  lastBody: string | null;
  lastAt: Date;
  count: number;
};

/**
 * Marketplace job conversations for a customer (as job owner) or a trader:
 * - Accepted jobs (Quote ACCEPTED) — even before any message is sent
 * - Open/quoted invitations — even before any message is sent
 * - Any (jobId, traderId) pair that already has JobMessages
 *
 * Skips 0-message duplicates when the job already has a linked ServiceRequest
 * (since ServiceRequest is rendered in the same Messages list).
 */
export async function listJobChatThreads(
  viewer: { clientId: string } | { traderId: string }
): Promise<JobChatThread[]> {
  const asClient = "clientId" in viewer;

  const [acceptedQuotes, liveInvitations, messageRows] = await Promise.all([
    prisma.quote.findMany({
      where: {
        status: QuoteStatus.ACCEPTED,
        ...(asClient ? { job: { clientId: viewer.clientId } } : { traderId: viewer.traderId }),
        job: {
          ...(asClient ? { clientId: viewer.clientId } : {}),
          status: {
            notIn: [MarketplaceJobStatus.CANCELLED, MarketplaceJobStatus.EXPIRED],
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        jobId: true,
        traderId: true,
        updatedAt: true,
        trader: { select: { name: true, avatar: true } },
        job: {
          select: {
            title: true,
            status: true,
            updatedAt: true,
            serviceRequest: { select: { id: true } },
            client: { select: { name: true, avatar: true } },
          },
        },
      },
    }),
    prisma.jobInvitation.findMany({
      where: {
        ...(asClient ? { job: { clientId: viewer.clientId } } : { traderId: viewer.traderId }),
        status: {
          in: [InvitationStatus.SENT, InvitationStatus.VIEWED, InvitationStatus.QUOTED],
        },
        job: {
          ...(asClient ? { clientId: viewer.clientId } : {}),
          status: {
            in: [MarketplaceJobStatus.OPEN, MarketplaceJobStatus.QUOTES_RECEIVED],
          },
        },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        jobId: true,
        traderId: true,
        updatedAt: true,
        trader: { select: { name: true, avatar: true } },
        job: {
          select: {
            title: true,
            status: true,
            serviceRequest: { select: { id: true } },
            client: { select: { name: true, avatar: true } },
          },
        },
      },
    }),
    prisma.jobMessage.findMany({
      where: asClient ? { job: { clientId: viewer.clientId } } : { traderId: viewer.traderId },
      orderBy: { createdAt: "desc" },
      take: 1000,
      select: {
        body: true,
        createdAt: true,
        jobId: true,
        traderId: true,
        job: {
          select: {
            title: true,
            status: true,
            client: { select: { name: true, avatar: true } },
          },
        },
        trader: { select: { name: true, avatar: true } },
      },
    }),
  ]);

  const acceptedKeys = new Set(acceptedQuotes.map((q) => `${q.jobId}:${q.traderId}`));
  const threads = new Map<string, JobChatThread>();

  // 1. Seed threads that already have messages (newest first).
  for (const r of messageRows) {
    const key = `${r.jobId}:${r.traderId}`;
    const existing = threads.get(key);
    if (existing) {
      existing.count += 1;
      continue;
    }
    const other = asClient ? r.trader : r.job.client;
    threads.set(key, {
      jobId: r.jobId,
      jobTitle: r.job.title,
      jobStatus: r.job.status,
      traderId: r.traderId,
      accepted: acceptedKeys.has(key),
      otherName: other.name.split(" — ")[0],
      otherPhoto: getAvatarUrl(other.avatar),
      lastBody: r.body,
      lastAt: r.createdAt,
      count: 1,
    });
  }

  // 2. Ensure every Accepted Job appears even if 0 JobMessages were sent yet.
  for (const q of acceptedQuotes) {
    const key = `${q.jobId}:${q.traderId}`;
    if (threads.has(key)) continue;
    // If backed by a ServiceRequest and no JobMessages exist, the ServiceRequest row already covers it.
    if (q.job.serviceRequest) continue;
    const other = asClient ? q.trader : q.job.client;
    threads.set(key, {
      jobId: q.jobId,
      jobTitle: q.job.title,
      jobStatus: q.job.status,
      traderId: q.traderId,
      accepted: true,
      otherName: other.name.split(" — ")[0],
      otherPhoto: getAvatarUrl(other.avatar),
      lastBody: null,
      lastAt: q.job.updatedAt > q.updatedAt ? q.job.updatedAt : q.updatedAt,
      count: 0,
    });
  }

  // 3. Ensure live/quoted invitations on open jobs appear even before the first message.
  for (const inv of liveInvitations) {
    const key = `${inv.jobId}:${inv.traderId}`;
    if (threads.has(key)) continue;
    if (inv.job.serviceRequest) continue;
    const other = asClient ? inv.trader : inv.job.client;
    threads.set(key, {
      jobId: inv.jobId,
      jobTitle: inv.job.title,
      jobStatus: inv.job.status,
      traderId: inv.traderId,
      accepted: false,
      otherName: other.name.split(" — ")[0],
      otherPhoto: getAvatarUrl(other.avatar),
      lastBody: null,
      lastAt: inv.updatedAt,
      count: 0,
    });
  }

  return [...threads.values()].sort((a, b) => +b.lastAt - +a.lastAt);
}

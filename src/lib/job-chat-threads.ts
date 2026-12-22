import prisma from "@/lib/prisma";
import { getAvatarUrl } from "@/lib/avatar";

export type JobChatThread = {
  jobId: string;
  jobTitle: string;
  jobStatus: string;
  traderId: string;
  /** The person on the other side of the conversation. */
  otherName: string;
  otherPhoto: string | null;
  lastBody: string;
  lastAt: Date;
  count: number;
};

/** Pre-quote job chats for a customer (as job owner) or a trader, newest first. */
export async function listJobChatThreads(
  viewer: { clientId: string } | { traderId: string }
): Promise<JobChatThread[]> {
  const asClient = "clientId" in viewer;
  const rows = await prisma.jobMessage.findMany({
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
  });

  const threads = new Map<string, JobChatThread>();
  for (const r of rows) {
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
      otherName: other.name.split(" — ")[0],
      otherPhoto: getAvatarUrl(other.avatar),
      lastBody: r.body,
      lastAt: r.createdAt,
      count: 1,
    });
  }
  return [...threads.values()];
}

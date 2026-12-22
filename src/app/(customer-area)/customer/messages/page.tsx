import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { getAvatarUrl } from "@/lib/avatar";
import { listJobChatThreads } from "@/lib/job-chat-threads";
import { PersonAvatar } from "@/components/ui/person-avatar";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Messages — HomeCreww" };

const CHAT_OK = ["PENDING", "ACCEPTED", "IN_PROGRESS", "COMPLETED"] as const;

type Row = {
  key: string;
  href: string;
  kind: "Service request" | "Job enquiry";
  name: string;
  photo: string | null;
  subtitle: string;
  status: string;
  lastBody: string | null;
  lastAt: Date;
  count: number;
};

export default async function CustomerMessagesPage() {
  const session = await auth();
  const userId = session?.user?.id ?? "";

  const [requests, jobThreads] = await Promise.all([
    prisma.serviceRequest
      .findMany({
        where: { clientId: userId, status: { in: [...CHAT_OK] } },
        orderBy: { updatedAt: "desc" },
        include: {
          service: {
            select: {
              title: true,
              contractor: { select: { name: true, avatar: true } },
            },
          },
          messages: {
            orderBy: { createdAt: "desc" },
            take: 1,
            select: { body: true, createdAt: true },
          },
          _count: { select: { messages: true } },
        },
      })
      .catch(() => []),
    listJobChatThreads({ clientId: userId }).catch(() => []),
  ]);

  const rows: Row[] = [
    ...requests.map((t) => ({
      key: `sr-${t.id}`,
      href: `/customer/messages/${t.id}`,
      kind: "Service request" as const,
      name: t.service.contractor.name.split(" — ")[0],
      photo: getAvatarUrl(t.service.contractor.avatar),
      subtitle: t.service.title,
      status: t.status,
      lastBody: t.messages[0]?.body ?? null,
      lastAt: t.messages[0]?.createdAt ?? t.updatedAt,
      count: t._count.messages,
    })),
    ...jobThreads.map((t) => ({
      key: `job-${t.jobId}-${t.traderId}`,
      href: `/customer/messages/job/${t.jobId}/${t.traderId}`,
      kind: "Job enquiry" as const,
      name: t.otherName,
      photo: t.otherPhoto,
      subtitle: t.jobTitle,
      status: t.jobStatus,
      lastBody: t.lastBody,
      lastAt: t.lastAt,
      count: t.count,
    })),
  ].sort((a, b) => +b.lastAt - +a.lastAt);

  return (
    <div className="space-y-6 p-4 lg:p-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Messages</h1>
        <p className="mt-1 text-sm text-gray-500">
          All your chats with traders — service requests and job enquiries
        </p>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-14 text-center shadow-sm">
          <MessageCircle className="mx-auto mb-4 h-12 w-12 text-gray-200" />
          <h2 className="text-lg font-semibold text-gray-700">No conversations yet</h2>
          <p className="mt-1 text-sm text-gray-400">
            Chats with traders about your requests and posted jobs will appear here.
          </p>
          <Link
            href="/customer/requests"
            className="mt-5 inline-flex rounded-xl bg-orange-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-600"
          >
            View My Requests
          </Link>
        </div>
      ) : (
        <div className="space-y-2">
          {rows.map((t) => (
            <Link
              key={t.key}
              href={t.href}
              className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition hover:border-orange-200 hover:shadow-md"
            >
              <PersonAvatar name={t.name} photoUrl={t.photo} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate font-semibold text-gray-900">{t.name}</p>
                  <span className="shrink-0 text-[10px] font-semibold uppercase text-gray-400">
                    {t.status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="truncate text-xs text-gray-500">
                  <span
                    className={cn(
                      "mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold",
                      t.kind === "Job enquiry"
                        ? "bg-sky-50 text-sky-700"
                        : "bg-violet-50 text-violet-700"
                    )}
                  >
                    {t.kind}
                  </span>
                  {t.subtitle}
                </p>
                <p
                  className={cn(
                    "mt-1 truncate text-sm",
                    t.lastBody ? "text-gray-600" : "text-gray-400"
                  )}
                >
                  {t.lastBody ?? "Start the conversation…"}
                </p>
              </div>
              <span className="rounded-full bg-orange-50 px-2.5 py-1 text-[10px] font-bold text-orange-600">
                {t.count}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

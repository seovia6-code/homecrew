import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { QuoteStatus } from "@/generated/prisma";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect, notFound } from "next/navigation";
import { getAvatarUrl } from "@/lib/avatar";
import { JobChat } from "@/components/marketplace/job-chat";
import { PersonAvatar } from "@/components/ui/person-avatar";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Chat — HomeCreww" };

export default async function ContractorJobChatPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const [invitation, quote] = await Promise.all([
    prisma.jobInvitation.findFirst({
      where: { jobId, traderId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        job: { select: { title: true, client: { select: { name: true, avatar: true } } } },
      },
    }),
    prisma.quote.findFirst({
      where: {
        jobId,
        traderId: session.user.id,
        status: {
          in: [QuoteStatus.ACCEPTED, QuoteStatus.SUBMITTED, QuoteStatus.CHANGES_REQUESTED],
        },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        status: true,
        job: { select: { title: true, client: { select: { name: true, avatar: true } } } },
      },
    }),
  ]);

  const ref = quote ?? invitation;
  if (!ref) notFound();

  const clientName = ref.job.client.name.split(" — ")[0];
  const jobHref =
    quote?.status === QuoteStatus.ACCEPTED || !invitation
      ? `/construction/jobs/${jobId}`
      : `/construction/invitations/${invitation.id}`;

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div>
        <Link
          href="/construction/messages"
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
        >
          <ArrowLeft className="h-4 w-4" /> Messages
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <PersonAvatar
            name={clientName}
            photoUrl={getAvatarUrl(ref.job.client.avatar)}
            fallbackClassName="bg-violet-100 text-violet-700"
          />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-gray-900">{ref.job.title}</h1>
            <p className="text-sm text-gray-500">
              Chat with {clientName} ·{" "}
              <Link
                href={jobHref}
                className="font-semibold text-orange-600 hover:underline"
              >
                View job
              </Link>
            </p>
          </div>
        </div>
      </div>

      <JobChat
        jobId={jobId}
        traderId={session.user.id}
        currentUserId={session.user.id}
        otherPartyName={clientName}
        embedded
      />
    </div>
  );
}

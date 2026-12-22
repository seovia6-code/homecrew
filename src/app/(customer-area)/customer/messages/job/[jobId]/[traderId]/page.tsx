import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { redirect, notFound } from "next/navigation";
import { getAvatarUrl } from "@/lib/avatar";
import { JobChat } from "@/components/marketplace/job-chat";
import { PersonAvatar } from "@/components/ui/person-avatar";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Chat — HomeCreww" };

export default async function CustomerJobChatPage({
  params,
}: {
  params: Promise<{ jobId: string; traderId: string }>;
}) {
  const { jobId, traderId } = await params;
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const invitation = await prisma.jobInvitation.findFirst({
    where: { jobId, traderId, job: { clientId: session.user.id } },
    select: {
      job: { select: { id: true, title: true } },
      trader: { select: { name: true, avatar: true } },
    },
  });
  if (!invitation) notFound();

  const traderName = invitation.trader.name.split(" — ")[0];

  return (
    <div className="space-y-4 p-4 lg:p-6">
      <div>
        <Link
          href="/customer/messages"
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800"
        >
          <ArrowLeft className="h-4 w-4" /> Messages
        </Link>
        <div className="mt-2 flex items-center gap-3">
          <PersonAvatar name={traderName} photoUrl={getAvatarUrl(invitation.trader.avatar)} />
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold text-gray-900">{invitation.job.title}</h1>
            <p className="text-sm text-gray-500">
              Chat with {traderName} ·{" "}
              <Link
                href={`/customer/jobs/${invitation.job.id}`}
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
        traderId={traderId}
        currentUserId={session.user.id}
        otherPartyName={traderName}
        embedded
      />
    </div>
  );
}

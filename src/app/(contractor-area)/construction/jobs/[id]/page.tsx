import { requireAuth } from "@/lib/auth-utils";
import { UserRole, QuoteStatus } from "@/generated/prisma";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, BadgeCheck, FileText, MessageCircle } from "lucide-react";
import { TraderJobActions } from "@/components/marketplace/job-lifecycle-actions";
import { JobStatusTimeline } from "@/components/marketplace/job-status-timeline";
import { FlowBadge } from "@/components/marketplace/flow-badge";
import { PersonAvatar } from "@/components/ui/person-avatar";
import { getAvatarUrl } from "@/lib/avatar";
import { processAutoConfirms } from "@/lib/marketplace-payouts";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Job — HomeCreww Trader" };

export default async function ContractorJobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await requireAuth([UserRole.CONTRACTOR]);
  const { id } = await params;
  void processAutoConfirms(3);

  const quote = await prisma.quote.findFirst({
    where: {
      jobId: id,
      traderId: session.user.id,
      status: QuoteStatus.ACCEPTED,
    },
    include: {
      job: {
        include: {
          client: { select: { name: true, avatar: true } },
          serviceRequest: { select: { id: true } },
        },
      },
      feeLedger: true,
    },
  });

  if (!quote) notFound();

  const [payout, jobMsgCount] = await Promise.all([
    prisma.payout.findFirst({
      where: { jobId: id, traderId: session.user.id },
    }),
    prisma.jobMessage.count({
      where: { jobId: id, traderId: session.user.id },
    }),
  ]);

  const job = quote.job;
  const clientName = job.client.name.split(" — ")[0];
  const messageHref =
    job.serviceRequest && jobMsgCount === 0
      ? `/construction/messages/${job.serviceRequest.id}`
      : `/construction/messages/job/${job.id}`;
  const waitingForClientPay = job.status === "AWARDED" && !job.payOnComplete;
  const readyPayOnComplete = job.status === "AWARDED" && job.payOnComplete;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4 lg:p-6">
      <Link
        href="/construction/jobs"
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
      >
        <ArrowLeft className="h-4 w-4" />
        Accepted jobs
      </Link>

      <JobStatusTimeline status={job.status} />

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <FlowBadge flow={job.serviceRequest ? "chat" : "marketplace"} className="mb-2" />
            <h1 className="text-xl font-bold text-slate-900">{job.title}</h1>
            <p className="mt-1 text-sm text-slate-500">{job.category}</p>
            <div className="mt-2 flex items-center gap-2">
              <PersonAvatar
                name={clientName}
                photoUrl={getAvatarUrl(job.client.avatar)}
                fallbackClassName="bg-violet-100 text-violet-700"
                className="h-7 w-7 text-xs"
              />
              <span className="text-xs font-medium text-slate-600">{clientName}</span>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
              {job.status.replaceAll("_", " ")}
            </span>
            {job.protectionStatus === "PROTECTED" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
                <BadgeCheck className="h-3 w-3" />
                Protected job
              </span>
            )}
            {[
              "COMPLETED",
              "PAID_OUT",
              "RESOLVED",
              "FUNDED",
              "IN_PROGRESS",
            ].includes(job.status) && (
              <Link
                href={`/construction/jobs/${job.id}/receipt`}
                className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-100 hover:bg-emerald-100"
              >
                <FileText className="h-3 w-3" />
                Receipt PDF
              </Link>
            )}
          </div>
        </div>

        {job.location && (
          <p className="mt-3 inline-flex items-center gap-1 text-sm text-slate-600">
            <MapPin className="h-4 w-4 text-slate-400" />
            {job.location}
          </p>
        )}

        <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
          {job.description}
        </p>

        <div className="mt-5 grid gap-2 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <div className="flex justify-between">
            <span className="text-slate-500">Your quote</span>
            <span className="font-bold">£{quote.amount.toLocaleString("en-GB")}</span>
          </div>
          {quote.feeLedger && (
            <div className="flex justify-between">
              <span className="text-slate-500">
                Platform commission ({quote.feeLedger.status})
              </span>
              <span className="font-semibold text-slate-800">
                £{quote.feeLedger.amount.toLocaleString("en-GB")}
              </span>
            </div>
          )}
          {payout && (
            <div className="flex justify-between border-t border-slate-200 pt-2">
              <span className="text-slate-500">Net payout</span>
              <span className="font-extrabold text-emerald-700">
                £{payout.netAmount.toLocaleString("en-GB")}
              </span>
            </div>
          )}
        </div>

        {job.status === "DISPUTED" && (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p className="font-bold">Dispute open</p>
            <p className="mt-1 text-amber-800/90">
              Payout is held until an admin resolves this case. You&apos;ll be notified of the outcome.
            </p>
          </div>
        )}

        {waitingForClientPay && (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            <p className="font-bold">Waiting for client payment</p>
            <p className="mt-1 text-amber-800/90">
              The client accepted your quote. Once they pay via Stripe Checkout, the job becomes
              funded and you can start work. Platform commission is taken automatically at payment.
            </p>
          </div>
        )}

        {readyPayOnComplete && (
          <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
            <p className="font-bold">Ready to start work</p>
            <p className="mt-1 text-emerald-800/90">
              The client accepted your quote and chose to pay after work finishes. You can mark
              work started now.
            </p>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <TraderJobActions
            jobId={job.id}
            status={job.status}
            payOnComplete={job.payOnComplete}
            remaining={Math.round(Math.max(0, quote.amount - (job.amountPaid ?? 0)) * 100) / 100}
          />
          <Link
            href={messageHref}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-4 text-sm font-bold text-orange-700 hover:bg-orange-100"
          >
            <MessageCircle className="h-4 w-4" />
            Message customer
          </Link>
          <Link
            href="/construction/billing"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50"
          >
            Invoices
          </Link>
        </div>

        {job.status === "FUNDED" && (
          <p className="mt-3 text-xs text-slate-400">
            Client paid via Stripe — your net share is on your Connect account. You can mark work
            started.
          </p>
        )}
      </div>
    </div>
  );
}

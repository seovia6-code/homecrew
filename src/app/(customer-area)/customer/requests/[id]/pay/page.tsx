import { requireAuth } from "@/lib/auth-utils";
import {
  UserRole,
  MarketplaceJobStatus,
  QuoteStatus,
  FeeLedgerStatus,
  MarketplacePaymentStatus,
} from "@/generated/prisma";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { HomeownerCheckoutButton } from "@/components/marketplace/homeowner-checkout-button";
import { BilingualAlert } from "@/components/ui/bilingual-alert";
import { formatMoney } from "@/lib/money";
import { calcProtectionFee, getPricingConfig } from "@/lib/pricing";
import { syncCheckoutSessionForClient } from "@/lib/marketplace-checkout";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Pay for request — HomeCreww" };

export default async function ServiceRequestPayPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string; cancelled?: string; session_id?: string }>;
}) {
  const session = await requireAuth([UserRole.CLIENT]);
  const { id } = await params;
  const sp = await searchParams;

  if (sp.session_id) {
    await syncCheckoutSessionForClient(sp.session_id, session.user.id);
  }

  const request = await prisma.serviceRequest.findUnique({
    where: { id },
    include: {
      service: { select: { title: true } },
      marketplaceJob: {
        include: {
          quotes: {
            where: { status: QuoteStatus.ACCEPTED },
            take: 1,
            include: {
              trader: {
                select: {
                  name: true,
                  stripeAccountId: true,
                  stripeOnboardingDone: true,
                  stripePayoutsEnabled: true,
                },
              },
              feeLedger: true,
            },
          },
          payments: {
            where: { status: MarketplacePaymentStatus.SUCCEEDED },
            orderBy: { createdAt: "asc" },
          },
        },
      },
    },
  });

  if (!request || request.clientId !== session.user.id) notFound();

  const job = request.marketplaceJob;
  if (!job) {
    redirect("/customer/requests");
  }

  const quote = job.quotes[0];
  const dealTotal = quote?.amount ?? request.budget ?? 0;
  const amountPaid = job.amountPaid ?? 0;
  const remaining =
    Math.round((Math.max(0, dealTotal - amountPaid) + Number.EPSILON) * 100) / 100;

  if (remaining <= 0) {
    redirect("/customer/requests?paid=1");
  }

  const canPay = [
    MarketplaceJobStatus.AWAITING_PAYMENT,
    MarketplaceJobStatus.AWARDED,
    MarketplaceJobStatus.FUNDED,
    MarketplaceJobStatus.IN_PROGRESS,
    MarketplaceJobStatus.COMPLETED,
  ].includes(job.status as never);

  if (!canPay) {
    redirect("/customer/requests");
  }

  const firstPayment =
    !(quote?.feeLedger?.status === FeeLedgerStatus.COLLECTED) &&
    !job.payments.some((p) => p.takesCommission);
  const traderReady = Boolean(
    quote?.trader.stripeAccountId &&
      quote.trader.stripeOnboardingDone &&
      quote.trader.stripePayoutsEnabled
  );

  const config = await getPricingConfig();
  const protectionFee =
    dealTotal > 0 ? calcProtectionFee(dealTotal, config, request.service.title) : 0;
  const protectionAvailable = config.protectionFeeEnabled && protectionFee > 0;
  const protectionOptedIn = job.protectionStatus === "PROTECTED";

  const returnPath = `/customer/requests/${request.id}/pay`;

  return (
    <div className="mx-auto max-w-lg space-y-6 p-4 lg:p-6">
      <div>
        <Link
          href="/customer/requests"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to requests
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Secure checkout</h1>
        <p className="mt-1 text-sm text-slate-500">
          {request.service.title} — pay in full or in parts via Stripe. Optional payment
          protection is available on the first payment.
        </p>
      </div>

      {sp.paid === "1" && (
        <BilingualAlert
          tone="info"
          en="Payment submitted. Balance updates when Stripe confirms via webhook."
        />
      )}
      {sp.cancelled === "1" && (
        <BilingualAlert tone="warning" en="Checkout cancelled. You can try again when ready." />
      )}

      {!traderReady && (
        <BilingualAlert
          tone="warning"
          en="This trader still needs to finish Stripe Connect before you can pay."
        />
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm text-sm">
        <h2 className="font-bold text-slate-900">Balance</h2>
        <div className="mt-3 space-y-2">
          <div className="flex justify-between">
            <span className="text-slate-500">Agreed total</span>
            <span className="font-bold text-slate-900">{formatMoney(dealTotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Paid so far</span>
            <span className="font-semibold text-emerald-700">{formatMoney(amountPaid)}</span>
          </div>
          <div className="flex justify-between border-t border-slate-100 pt-2">
            <span className="text-slate-500">Job remaining</span>
            <span className="font-extrabold text-[#0B2A4A]">{formatMoney(remaining)}</span>
          </div>
          {protectionAvailable && firstPayment && (
            <div className="flex justify-between text-slate-500">
              <span>Optional protection ({(config.protectionFeeRate * 100).toFixed(0)}%)</span>
              <span>{protectionOptedIn ? formatMoney(protectionFee) : "Off"}</span>
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <HomeownerCheckoutButton
          jobId={job.id}
          remaining={remaining}
          dealTotal={dealTotal}
          firstPayment={firstPayment}
          disabled={!traderReady}
          returnPath={returnPath}
          alreadyPaidPath="/customer/requests?paid=1"
          protectionAvailable={protectionAvailable}
          protectionOptedIn={protectionOptedIn}
          protectionFee={protectionFee}
          protectionRatePct={config.protectionFeeRate * 100}
        />
      </div>
    </div>
  );
}

import prisma from "@/lib/prisma";
import { QuoteStatus } from "@/generated/prisma";

export type JobBalance = { dealTotal: number; amountPaid: number; remaining: number };

/** Agreed total (accepted quote) vs what the customer has paid so far. */
export async function getJobBalance(jobId: string): Promise<JobBalance | null> {
  const job = await prisma.marketplaceJob.findUnique({
    where: { id: jobId },
    select: {
      amountPaid: true,
      acceptedQuoteId: true,
      quotes: { where: { status: QuoteStatus.ACCEPTED }, take: 1, select: { amount: true } },
    },
  });
  if (!job) return null;

  let dealTotal: number | undefined = job.quotes[0]?.amount;
  if (dealTotal == null && job.acceptedQuoteId) {
    const quote = await prisma.quote.findUnique({
      where: { id: job.acceptedQuoteId },
      select: { amount: true },
    });
    dealTotal = quote?.amount;
  }
  dealTotal ??= 0;

  const amountPaid = job.amountPaid ?? 0;
  const remaining = Math.round(Math.max(0, dealTotal - amountPaid) * 100) / 100;
  return { dealTotal, amountPaid, remaining };
}

export function isFullyPaid(balance: JobBalance | null): boolean {
  return balance != null && balance.dealTotal > 0 && balance.remaining <= 0.009;
}

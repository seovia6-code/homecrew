import { redirect } from "next/navigation";
import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { MarketplaceJobStatus, QuoteStatus } from "@/generated/prisma";
import { getRoleHome } from "@/lib/role-home";
import { getAvatarUrl } from "@/lib/avatar";
import { CustomerSidebar } from "@/components/customer/customer-sidebar";
import { CustomerTopbar } from "@/components/customer/customer-topbar";
import { ReviewPromptModal } from "@/components/marketplace/review-prompt-modal";

export default async function CustomerAreaLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  if (!session?.user) redirect("/login?error=SessionRequired");
  if (session.user.role !== "CLIENT") redirect(getRoleHome(session.user.role));

  const [dbUser, pendingReviewJob] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id! },
      select: { name: true, email: true, avatar: true },
    }),
    prisma.marketplaceJob.findFirst({
      where: {
        clientId: session.user.id,
        status: { in: [MarketplaceJobStatus.COMPLETED, MarketplaceJobStatus.PAID_OUT] },
        review: { is: null },
      },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        title: true,
        quotes: {
          where: { status: QuoteStatus.ACCEPTED },
          take: 1,
          select: { trader: { select: { name: true } } },
        },
      },
    }),
  ]);

  const user = {
    name: dbUser?.name ?? session.user.name,
    email: dbUser?.email ?? session.user.email,
    image: getAvatarUrl(dbUser?.avatar),
  };

  const modalJob = pendingReviewJob
    ? {
        id: pendingReviewJob.id,
        title: pendingReviewJob.title,
        traderName: pendingReviewJob.quotes[0]?.trader.name.split(" — ")[0] ?? "your trader",
      }
    : null;

  return (
    <div className="flex h-dvh max-h-dvh overflow-hidden bg-gray-50">
      <aside className="hidden h-full min-h-0 w-64 shrink-0 overflow-hidden lg:flex">
        <CustomerSidebar user={user} />
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <CustomerTopbar user={user} title="Customer Portal" />
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</main>
      </div>

      {modalJob && <ReviewPromptModal job={modalJob} />}
    </div>
  );
}

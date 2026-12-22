"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, Play, CheckCircle2, ThumbsUp, CreditCard } from "lucide-react";
import { formatMoney } from "@/lib/money";
import {
  startJobAction,
  completeJobAction,
  confirmJobAction,
  cancelFundedJobAction,
} from "@/actions/marketplace/lifecycle";

export function TraderJobActions({
  jobId,
  status,
  payOnComplete = false,
  remaining = 0,
}: {
  jobId: string;
  status: string;
  payOnComplete?: boolean;
  /** Amount the client still owes on the agreed total. */
  remaining?: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ success: boolean; message: string }>) {
    startTransition(async () => {
      const res = await action();
      alert(res.message);
      router.refresh();
    });
  }

  const canStart = status === "FUNDED" || (status === "AWARDED" && payOnComplete);
  const owes = remaining > 0.009 && !payOnComplete;

  return (
    <div className="flex flex-wrap gap-2">
      {canStart && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => startJobAction(jobId))}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-orange-500 px-4 text-sm font-bold text-white hover:bg-orange-600 disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Mark started
        </button>
      )}
      {status === "AWARDED" && !payOnComplete && (
        <p className="text-sm text-slate-500">
          Waiting for the client to pay — then you can start work.
        </p>
      )}
      {(status === "IN_PROGRESS" || status === "FUNDED") && owes && (
        <p className="text-sm text-amber-700">
          Client still owes {formatMoney(remaining)} — you can mark complete once it is fully
          paid.
        </p>
      )}
      {(status === "IN_PROGRESS" || status === "FUNDED") && !owes && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => completeJobAction(jobId))}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#0B2A4A] px-4 text-sm font-bold text-white hover:bg-[#163A5F] disabled:opacity-60"
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          Mark complete
        </button>
      )}
    </div>
  );
}

export function CustomerJobActions({
  jobId,
  status,
  remaining = 0,
  payHref,
}: {
  jobId: string;
  status: string;
  remaining?: number;
  payHref?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ success: boolean; message: string }>) {
    startTransition(async () => {
      const res = await action();
      alert(res.message);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap gap-2">
      {(status === "COMPLETED" || status === "IN_PROGRESS") && remaining > 0.009 && (
        <Link
          href={payHref ?? `/customer/jobs/${jobId}/pay`}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-orange-500 px-4 text-sm font-bold text-white hover:bg-orange-600"
        >
          <CreditCard className="h-4 w-4" />
          Pay remaining {formatMoney(remaining)} to complete
        </Link>
      )}
      {(status === "COMPLETED" || status === "IN_PROGRESS") && remaining <= 0.009 && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => confirmJobAction(jobId))}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ThumbsUp className="h-4 w-4" />}
          Confirm job complete
        </button>
      )}
      {(status === "FUNDED" ||
        status === "AWAITING_PAYMENT" ||
        status === "AWARDED") && (
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (
              !confirm(
                "Cancel before work starts? Any pending platform fee will be voided."
              )
            )
              return;
            run(() => cancelFundedJobAction(jobId));
          }}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
        >
          Cancel before start
        </button>
      )}
    </div>
  );
}

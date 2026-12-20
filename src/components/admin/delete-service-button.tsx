"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { deleteServiceAction } from "@/actions/services/delete-service";

export function DeleteServiceButton({
  serviceId,
  title,
  requestCount,
}: {
  serviceId: string;
  title: string;
  requestCount: number;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        const extra =
          requestCount > 0
            ? `\n\nThis will also delete ${requestCount} client request${requestCount === 1 ? "" : "s"} and their messages.`
            : "";
        if (!confirm(`Delete service “${title}”? This cannot be undone.${extra}`)) return;
        startTransition(async () => {
          const res = await deleteServiceAction(serviceId);
          if (!res.success) alert(res.message);
          router.refresh();
        });
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
    >
      {pending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Trash2 className="h-3.5 w-3.5" />
      )}
      Delete
    </button>
  );
}

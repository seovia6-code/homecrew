"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, AlertCircle, CheckCircle2, ClipboardList } from "lucide-react";
import { createJobAction } from "@/actions/marketplace/jobs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { JobPhotoUploader } from "@/components/marketplace/job-photo-uploader";
import { FlowBadge } from "@/components/marketplace/flow-badge";
import { isValidUkPostcode } from "@/lib/uk-postcode";
import { cn } from "@/lib/utils";
import { TradeCategorySelect } from "@/components/trades/trade-category-select";
import { TRADE_NAMES } from "@/lib/trades";

const DRAFT_KEY = "hc_post_job_draft";

type Draft = {
  title?: string;
  category?: string;
  location?: string;
  description?: string;
  budgetMin?: string;
  budgetMax?: string;
  photos?: string;
};

function readDraft(): Draft | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as Draft;
  } catch {
    return null;
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

export function PostJobForm({
  categories,
  isLoggedIn = true,
  initialCategory = "",
  resume = false,
}: {
  categories: string[];
  /** When false, form is fillable but submit sends guest to login first */
  isLoggedIn?: boolean;
  initialCategory?: string;
  resume?: boolean;
}) {
  const extra = categories.filter(
    (c) => !TRADE_NAMES.some((t) => t.toLowerCase() === c.toLowerCase())
  );
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [createdJobId, setCreatedJobId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = readDraft();
    if (saved) setDraft(saved);
    setHydrated(true);
  }, []);

  // After login, resume posting from saved draft
  useEffect(() => {
    if (!hydrated || !resume || !isLoggedIn) return;
    const saved = readDraft();
    if (!saved?.title || !saved.category || !saved.location || !saved.description) return;

    const fd = new FormData();
    fd.set("title", saved.title);
    fd.set("category", saved.category);
    fd.set("location", saved.location);
    fd.set("description", saved.description);
    if (saved.budgetMin) fd.set("budgetMin", saved.budgetMin);
    if (saved.budgetMax) fd.set("budgetMax", saved.budgetMax);
    if (saved.photos) fd.set("photos", saved.photos);

    startTransition(async () => {
      const res = await createJobAction(fd);
      if (!res.success) {
        setError(res.message);
        return;
      }
      clearDraft();
      setCreatedJobId(res.jobId);
      setSuccess(res.message);
      router.replace(`/customer/jobs/${res.jobId}`);
      router.refresh();
    });
  }, [hydrated, resume, isLoggedIn, router]);

  const categoryDefault =
    draft?.category ||
    initialCategory ||
    "";

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setCreatedJobId(null);
    const form = e.currentTarget;
    const fd = new FormData(form);
    const postcode = String(fd.get("location") || "").trim();
    if (!postcode) {
      setError("UK postcode is required for matching local traders.");
      return;
    }
    if (!isValidUkPostcode(postcode)) {
      setError("Enter a valid UK postcode (e.g. SW1A 1AA).");
      return;
    }
    fd.set("location", postcode.toUpperCase());

    if (!isLoggedIn) {
      const payload: Draft = {
        title: String(fd.get("title") || ""),
        category: String(fd.get("category") || ""),
        location: String(fd.get("location") || ""),
        description: String(fd.get("description") || ""),
        budgetMin: String(fd.get("budgetMin") || ""),
        budgetMax: String(fd.get("budgetMax") || ""),
        photos: String(fd.get("photos") || ""),
      };
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
      } catch {
        /* ignore */
      }
      // Guest submit → register first; after signup, resume posts the draft job
      const next = `/post-job?resume=1`;
      router.push(
        `/customer/register?callbackUrl=${encodeURIComponent(next)}`
      );
      return;
    }

    startTransition(async () => {
      const res = await createJobAction(fd);
      if (!res.success) {
        setError(res.message);
        return;
      }
      clearDraft();
      setCreatedJobId(res.jobId);
      setSuccess(
        `${res.message} Job ID: ${res.jobId}${
          res.invited === 0
            ? " — Matching needs active trader services in this category."
            : ""
        }`
      );
      router.push(`/customer/jobs/${res.jobId}`);
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5" data-testid="post-job-form">
      <FlowBadge flow="marketplace" />
      {error && (
        <div
          role="alert"
          data-testid="post-job-error"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          data-testid="post-job-success"
          className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p>{success}</p>
            {createdJobId && (
              <p className="mt-1 font-mono text-xs" data-testid="post-job-id">
                {createdJobId}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <Label htmlFor="title">Job title</Label>
        <Input
          id="title"
          name="title"
          required
          placeholder="e.g. Fix leaking bathroom tap"
          className="h-11 rounded-xl"
          disabled={pending}
          defaultValue={draft?.title ?? ""}
          key={hydrated ? `title-${draft?.title ?? ""}` : "title"}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="category">Trade / category</Label>
          <TradeCategorySelect
            id="category"
            name="category"
            required
            disabled={pending}
            extra={extra}
            placeholder="Select a trade"
            defaultValue={categoryDefault}
            key={hydrated ? `cat-${categoryDefault}` : "cat"}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="location">
            Postcode <span className="text-red-500">*</span>
          </Label>
          <Input
            id="location"
            name="location"
            required
            placeholder="e.g. SW1A 1AA"
            autoComplete="postal-code"
            data-testid="post-job-postcode"
            className="h-11 rounded-xl uppercase"
            disabled={pending}
            defaultValue={draft?.location ?? ""}
            key={hydrated ? `loc-${draft?.location ?? ""}` : "loc"}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="description">Description</Label>
        <textarea
          id="description"
          name="description"
          required
          rows={5}
          placeholder="What needs doing? Size, materials, access, urgency…"
          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30"
          disabled={pending}
          defaultValue={draft?.description ?? ""}
          key={hydrated ? `desc-${draft?.description ?? ""}` : "desc"}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="budgetMin">Budget min (£)</Label>
          <Input
            id="budgetMin"
            name="budgetMin"
            type="number"
            min={0}
            placeholder="Optional"
            className="h-11 rounded-xl"
            disabled={pending}
            defaultValue={draft?.budgetMin ?? ""}
            key={hydrated ? `bmin-${draft?.budgetMin ?? ""}` : "bmin"}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="budgetMax">Budget max (£)</Label>
          <Input
            id="budgetMax"
            name="budgetMax"
            type="number"
            min={0}
            placeholder="Optional"
            className="h-11 rounded-xl"
            disabled={pending}
            defaultValue={draft?.budgetMax ?? ""}
            key={hydrated ? `bmax-${draft?.budgetMax ?? ""}` : "bmax"}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>
          Job photos <span className="font-normal text-slate-400">(optional)</span>
        </Label>
        <JobPhotoUploader name="photos" />
      </div>

      <Button
        type="submit"
        disabled={pending}
        className={cn(
          "h-12 w-full rounded-xl bg-orange-500 font-bold text-white hover:bg-orange-600 sm:w-auto sm:px-8"
        )}
      >
        {pending ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            {resume && isLoggedIn ? "Posting your job…" : "Finding traders…"}
          </>
        ) : (
          <>
            <ClipboardList className="mr-2 h-4 w-4" />
            {isLoggedIn ? "Post Job" : "Continue — sign in to post"}
          </>
        )}
      </Button>

      {!isLoggedIn && (
        <p className="text-xs text-slate-500">
          No account yet? You can{" "}
          <a
            href={`/customer/register?callbackUrl=${encodeURIComponent("/post-job?resume=1")}`}
            className="font-semibold text-orange-600 hover:underline"
          >
            create one
          </a>{" "}
          after filling the form — we keep your draft.
        </p>
      )}
    </form>
  );
}

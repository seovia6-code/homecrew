"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Loader2, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateMyTraderProfileAction } from "@/actions/portal-profiles/update-my-trader-profile";

type Props = {
  name: string;
  companyName: string;
  email: string;
  phone: string;
  postcode: string;
};

export function TraderProfileForm(props: Props) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const fd = new FormData(e.currentTarget);
    startTransition(async () => {
      const res = await updateMyTraderProfileAction({
        name: String(fd.get("name") ?? ""),
        companyName: String(fd.get("companyName") ?? ""),
        phone: String(fd.get("phone") ?? ""),
        postcode: String(fd.get("postcode") ?? ""),
      });
      if (!res.success) {
        setError(res.message);
        return;
      }
      setSaved(true);
      setEditing(false);
      router.refresh();
    });
  }

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          onClick={() => {
            setEditing(true);
            setSaved(false);
          }}
          className="rounded-xl bg-orange-500 font-semibold text-white hover:bg-orange-600"
        >
          <Pencil className="mr-2 h-4 w-4" />
          Edit Profile
        </Button>
        {saved && (
          <span className="flex items-center gap-1.5 text-sm font-medium text-green-700">
            <CheckCircle2 className="h-4 w-4" /> Profile updated
          </span>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="name">
            Full name <span className="text-red-500">*</span>
          </Label>
          <Input
            id="name"
            name="name"
            required
            defaultValue={props.name}
            disabled={pending}
            className="h-11 rounded-xl"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="companyName">
            Company / Trade <span className="text-red-500">*</span>
          </Label>
          <Input
            id="companyName"
            name="companyName"
            required
            defaultValue={props.companyName}
            disabled={pending}
            className="h-11 rounded-xl"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone</Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            defaultValue={props.phone}
            placeholder="e.g. +44 7700 900000"
            autoComplete="tel"
            disabled={pending}
            className="h-11 rounded-xl"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="postcode">
            UK postcode <span className="text-red-500">*</span>
          </Label>
          <Input
            id="postcode"
            name="postcode"
            required
            defaultValue={props.postcode}
            placeholder="e.g. SW1A 1AA"
            autoComplete="postal-code"
            disabled={pending}
            className="h-11 rounded-xl uppercase"
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            value={props.email}
            disabled
            readOnly
            className="h-11 rounded-xl bg-gray-50"
          />
          <p className="text-xs text-gray-400">
            Email is your login and can’t be changed here. Contact support to change it.
          </p>
        </div>
      </div>

      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-orange-500 font-semibold text-white hover:bg-orange-600"
        >
          {pending ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving…
            </>
          ) : (
            "Save changes"
          )}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => {
            setEditing(false);
            setError(null);
          }}
          className="rounded-xl"
        >
          <X className="mr-2 h-4 w-4" /> Cancel
        </Button>
      </div>
    </form>
  );
}

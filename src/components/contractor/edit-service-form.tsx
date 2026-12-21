"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { updateServiceAction } from "@/actions/services/create-service";
import { TRADE_GROUPS, OTHER_TRADE, TRADE_NAMES } from "@/lib/trades";

const PRICE_UNITS = [
  "Fixed Price",
  "Per Sq Ft",
  "Per Sq Meter",
  "Per Day",
  "Per Hour",
  "Negotiable",
];

const inputClass =
  "w-full h-10 px-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent";

export function EditServiceForm({
  service,
}: {
  service: {
    id: string;
    title: string;
    description: string;
    category: string;
    priceFrom: number | null;
    priceTo: number | null;
    priceUnit: string | null;
  };
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const knownCategory = service.category === OTHER_TRADE || TRADE_NAMES.includes(service.category);
  const knownUnit = !service.priceUnit || PRICE_UNITS.includes(service.priceUnit);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const fd = new FormData(e.currentTarget);
    const priceFromRaw = String(fd.get("priceFrom") ?? "").trim();
    const priceToRaw = String(fd.get("priceTo") ?? "").trim();
    const data = {
      title: String(fd.get("title") ?? "").trim(),
      description: String(fd.get("description") ?? "").trim(),
      category: String(fd.get("category") ?? "").trim(),
      priceFrom: priceFromRaw ? Number(priceFromRaw) : undefined,
      priceTo: priceToRaw ? Number(priceToRaw) : undefined,
      priceUnit: String(fd.get("priceUnit") ?? "").trim() || undefined,
    };

    startTransition(async () => {
      const result = await updateServiceAction(service.id, data);
      if (result.success) {
        router.push("/construction/services");
        router.refresh();
      } else {
        setError(result.message);
      }
    });
  }

  return (
    <>
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 space-y-5"
      >
        <div className="space-y-1.5">
          <label className="text-sm font-medium text-gray-700">Service Category *</label>
          <select
            name="category"
            required
            defaultValue={service.category}
            className={`${inputClass} bg-white`}
          >
            {!knownCategory && <option value={service.category}>{service.category}</option>}
            {TRADE_GROUPS.map((group) => (
              <optgroup key={group.main} label={group.main}>
                {group.subs.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value={OTHER_TRADE}>{OTHER_TRADE}</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-gray-700">Service Title *</label>
          <input
            name="title"
            required
            minLength={3}
            defaultValue={service.title}
            className={inputClass}
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-gray-700">Description *</label>
          <textarea
            name="description"
            required
            minLength={10}
            rows={4}
            defaultValue={service.description}
            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent resize-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-sm font-medium text-gray-700">Pricing (optional)</label>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-gray-400 mb-1">Min Price (£)</p>
              <input
                name="priceFrom"
                type="number"
                min="0"
                defaultValue={service.priceFrom ?? ""}
                className={inputClass}
              />
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-1">Max Price (£)</p>
              <input
                name="priceTo"
                type="number"
                min="0"
                defaultValue={service.priceTo ?? ""}
                className={inputClass}
              />
            </div>
            <div>
              <p className="text-xs text-gray-400 mb-1">Unit</p>
              <select
                name="priceUnit"
                defaultValue={service.priceUnit ?? ""}
                className={`${inputClass} bg-white`}
              >
                <option value="">Select</option>
                {!knownUnit && <option value={service.priceUnit!}>{service.priceUnit}</option>}
                {PRICE_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={() => router.push("/construction/services")}
            className="flex-1 h-11 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="flex-1 bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-semibold h-11 rounded-xl text-sm transition-colors flex items-center justify-center gap-2"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Saving…
              </>
            ) : (
              "Save Changes"
            )}
          </button>
        </div>
      </form>
    </>
  );
}

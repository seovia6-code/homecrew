import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { ServiceRequestForm } from "@/components/customer/service-request-form";
import {
  Wrench,
  Search,
  X,
  MessageCircle,
  Star,
  MapPin,
  UserRound,
  BadgeCheck,
  Briefcase,
  HardHat,
} from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { computeVerified } from "@/lib/stripe";
import { normalizeUkPostcode } from "@/lib/uk-postcode";
import { getAvatarUrl } from "@/lib/avatar";

export const metadata: Metadata = { title: "Browse Services — HomeCreww" };

/** Trader profile fields stored as JSON in User.avatar (set at registration / Google signup). */
function parseTraderProfile(raw: string | null | undefined) {
  const empty = {
    picture: null as string | null,
    specialization: [] as string[],
    years: null as number | null,
  };
  if (!raw || !raw.startsWith("{")) return { ...empty, picture: getAvatarUrl(raw) };
  try {
    const p = JSON.parse(raw) as {
      picture?: unknown;
      specialization?: unknown;
      yearsExperience?: unknown;
    };
    return {
      picture: getAvatarUrl(raw),
      specialization: Array.isArray(p.specialization)
        ? p.specialization.filter((s): s is string => typeof s === "string")
        : [],
      years: typeof p.yearsExperience === "number" ? p.yearsExperience : null,
    };
  } catch {
    return empty;
  }
}

export default async function CustomerServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string; category?: string; verified?: string }>;
}) {
  const session = await auth();
  const params = await searchParams;
  const searchQuery = params.search?.trim() ?? "";
  const categoryFilter = params.category?.trim() ?? "";
  const verifiedOnly = params.verified === "1";

  const [allServices, myRequests] = await Promise.all([
    prisma.service
      .findMany({
        where: { isActive: true },
        orderBy: { createdAt: "desc" },
        include: {
          contractor: {
            select: {
              name: true,
              avatar: true,
              postcode: true,
              phone: true,
              stripeOnboardingDone: true,
              stripePayoutsEnabled: true,
              reviewsReceived: { select: { rating: true } },
            },
          },
        },
      })
      .catch(() => []),
    prisma.serviceRequest
      .findMany({
        where: { clientId: session?.user?.id ?? "" },
        select: {
          id: true,
          serviceId: true,
          status: true,
        },
      })
      .catch(() => []),
  ]);

  const services = allServices.filter((s) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.contractor.name.toLowerCase().includes(q) ||
      (s.contractor.postcode?.toLowerCase().includes(q) ?? false);

    const matchesCategory = !categoryFilter || s.category === categoryFilter;
    const isVerified = computeVerified({
      onboardingDone: s.contractor.stripeOnboardingDone,
      payoutsEnabled: s.contractor.stripePayoutsEnabled,
    });
    const matchesVerified = !verifiedOnly || isVerified;

    return matchesSearch && matchesCategory && matchesVerified;
  });

  const myRequestMap = new Map(myRequests.map((r) => [r.serviceId, r]));

  const categoryCounts = new Map<string, number>();
  for (const s of allServices) {
    categoryCounts.set(s.category, (categoryCounts.get(s.category) ?? 0) + 1);
  }
  const categories = [...categoryCounts.keys()].sort();

  function buildUrl(overrides: { search?: string; category?: string; verified?: string }) {
    const p = new URLSearchParams();
    const nextSearch = overrides.search !== undefined ? overrides.search : searchQuery;
    const nextCategory = overrides.category !== undefined ? overrides.category : categoryFilter;
    const nextVerified =
      overrides.verified !== undefined ? overrides.verified : verifiedOnly ? "1" : "";
    if (nextSearch) p.set("search", nextSearch);
    if (nextCategory) p.set("category", nextCategory);
    if (nextVerified === "1") p.set("verified", "1");
    const qs = p.toString();
    return `/customer/services${qs ? `?${qs}` : ""}`;
  }

  return (
    <div className="min-h-full bg-[#EAEDED]">
      {/* Top Navy Search Strip — matches /services */}
      <div className="bg-[#0B2A4A] px-4 py-3 sm:px-6 lg:px-8">
        <form method="GET" className="mx-auto flex max-w-7xl items-center">
          <div className="relative flex-1">
            <input
              name="search"
              defaultValue={searchQuery}
              type="text"
              placeholder="Search tradesmen, plumbers, electricians…"
              className="h-11 w-full rounded-l-md border-0 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-400"
            />
            {categoryFilter && <input type="hidden" name="category" value={categoryFilter} />}
            {verifiedOnly && <input type="hidden" name="verified" value="1" />}
          </div>
          <button
            type="submit"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-r-md bg-orange-500 px-4 text-sm font-bold text-white transition hover:bg-orange-600 sm:px-5"
          >
            <Search className="h-5 w-5 text-white" />
            <span className="hidden sm:inline text-white">Search</span>
          </button>
        </form>
      </div>

      {/* Main 2-column layout — matches /services */}
      <div className="mx-auto grid w-full max-w-7xl gap-5 px-4 py-4 sm:px-6 lg:grid-cols-[240px_1fr] lg:gap-6 lg:px-8 lg:py-5">
        {/* Left Refine Sidebar */}
        <aside className="self-start lg:sticky lg:top-4 lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto lg:overscroll-contain">
          <div className="services-filter-scroll rounded-sm bg-white px-3.5 py-3 shadow-sm ring-1 ring-slate-200">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h2 className="text-sm font-bold text-slate-900">Filter by</h2>
              {(searchQuery || categoryFilter || verifiedOnly) && (
                <Link
                  href="/customer/services"
                  className="text-xs font-semibold text-orange-600 hover:underline"
                >
                  Clear all
                </Link>
              )}
            </div>

            {/* Trade / Category */}
            <div className="border-b border-slate-200 py-3">
              <p className="mb-2 text-[13px] font-bold text-slate-900">Trade</p>
              <ul className="max-h-72 space-y-1 overflow-y-auto pr-1 text-[13px]">
                <li>
                  <Link
                    href={buildUrl({ category: "" })}
                    className={`flex items-center justify-between rounded px-2 py-1 transition-colors ${
                      !categoryFilter
                        ? "bg-orange-50 font-semibold text-[#0B2A4A]"
                        : "text-slate-700 hover:bg-slate-50 hover:text-orange-600"
                    }`}
                  >
                    <span>All trades</span>
                    <span className="text-xs text-slate-400">{allServices.length}</span>
                  </Link>
                </li>
                {categories.map((cat) => {
                  const active = cat === categoryFilter;
                  return (
                    <li key={cat}>
                      <Link
                        href={buildUrl({ category: active ? "" : cat })}
                        className={`flex items-center justify-between rounded px-2 py-1 transition-colors ${
                          active
                            ? "bg-orange-50 font-semibold text-[#0B2A4A]"
                            : "text-slate-700 hover:bg-slate-50 hover:text-orange-600"
                        }`}
                      >
                        <span className="truncate">{cat}</span>
                        <span className="text-xs text-slate-400">
                          {categoryCounts.get(cat) ?? 0}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Verification */}
            <div className="pt-3">
              <p className="mb-2 text-[13px] font-bold text-slate-900">Verification</p>
              <Link
                href={buildUrl({ verified: verifiedOnly ? "" : "1" })}
                className={`flex items-center gap-2 rounded px-2 py-1.5 text-[13px] transition-colors ${
                  verifiedOnly
                    ? "bg-orange-50 font-semibold text-[#0B2A4A]"
                    : "text-slate-700 hover:bg-slate-50"
                }`}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border ${
                    verifiedOnly
                      ? "border-orange-500 bg-orange-500 text-white"
                      : "border-slate-300 bg-white"
                  }`}
                >
                  {verifiedOnly && "✓"}
                </span>
                <span>Verified Tradesmen only</span>
              </Link>
            </div>
          </div>
        </aside>

        {/* Right Results Column */}
        <div className="min-w-0 space-y-3">
          {/* Results Header Bar */}
          <div className="rounded-sm bg-white px-4 py-3 shadow-sm ring-1 ring-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-slate-800">
                {services.length === 0 ? (
                  <span className="font-semibold">No results</span>
                ) : (
                  <>
                    <span className="font-semibold text-slate-900">
                      1–{services.length}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-slate-900">{services.length}</span>{" "}
                    results
                    {searchQuery && (
                      <>
                        {" "}
                        for{" "}
                        <span className="font-semibold">&ldquo;{searchQuery}&rdquo;</span>
                      </>
                    )}
                  </>
                )}
              </p>

              {(searchQuery || categoryFilter || verifiedOnly) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {searchQuery && (
                    <Link
                      href={buildUrl({ search: "" })}
                      className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-[#0B2A4A] hover:bg-orange-100"
                    >
                      “{searchQuery}”
                      <X className="h-3 w-3" />
                    </Link>
                  )}
                  {categoryFilter && (
                    <Link
                      href={buildUrl({ category: "" })}
                      className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-[#0B2A4A] hover:bg-orange-100"
                    >
                      {categoryFilter}
                      <X className="h-3 w-3" />
                    </Link>
                  )}
                  {verifiedOnly && (
                    <Link
                      href={buildUrl({ verified: "" })}
                      className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-[#0B2A4A] hover:bg-orange-100"
                    >
                      Verified
                      <X className="h-3 w-3" />
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Results List */}
          {services.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-14 text-center shadow-sm">
              <Wrench className="mx-auto mb-3 h-10 w-10 text-slate-300" />
              <h2 className="text-base font-bold text-slate-800">
                {searchQuery ? `No results for "${searchQuery}"` : "No services found"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Try different keywords or clear your filters.
              </p>
              {(searchQuery || categoryFilter || verifiedOnly) && (
                <Link
                  href="/customer/services"
                  className="mt-4 inline-flex h-9 items-center rounded-lg bg-orange-500 px-4 text-sm font-semibold text-white hover:bg-orange-600"
                >
                  Clear filters
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {services.map((service) => {
                const myRequest = myRequestMap.get(service.id);
                const c = service.contractor;
                const traderName = c.name.split(" — ")[0] ?? c.name;
                const profile = parseTraderProfile(c.avatar);
                const traderReviews = c.reviewsReceived ?? [];
                const reviewCount = traderReviews.length;
                const avgRating =
                  reviewCount > 0
                    ? traderReviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount
                    : null;
                const verified = computeVerified({
                  onboardingDone: c.stripeOnboardingDone,
                  payoutsEnabled: c.stripePayoutsEnabled,
                });
                const tags = [service.category, ...profile.specialization]
                  .filter((t, i, arr) => arr.indexOf(t) === i)
                  .slice(0, 4);
                const postcode = c.postcode ? normalizeUkPostcode(c.postcode) : "";

                return (
                  <article
                    key={service.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5"
                  >
                    <div className="flex flex-col gap-4 sm:flex-row">
                      {/* Avatar — matches /services TraderAvatar */}
                      <div className="relative mx-auto h-28 w-28 shrink-0 sm:mx-0 sm:h-32 sm:w-32">
                        {profile.picture ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={profile.picture}
                            alt={traderName}
                            className="h-full w-full rounded-xl object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl bg-linear-to-br from-orange-100 via-slate-100 to-orange-50 text-[#0B2A4A]">
                            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white shadow-sm">
                              <UserRound className="h-8 w-8" strokeWidth={1.5} />
                            </div>
                            <HardHat className="h-4 w-4 text-orange-500/80" />
                          </div>
                        )}
                      </div>

                      {/* Details — matches /services */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-[#0B2A4A]">{traderName}</h3>
                          {verified && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-600">
                              <BadgeCheck className="h-4 w-4" />
                              Verified Tradesman
                            </span>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600">
                          {avgRating !== null ? (
                            <span className="inline-flex items-center gap-1 font-medium">
                              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                              {avgRating.toFixed(1)}
                              <span className="font-normal text-slate-400">
                                ({reviewCount} {reviewCount === 1 ? "review" : "reviews"})
                              </span>
                            </span>
                          ) : (
                            <span className="text-slate-400">No reviews yet</span>
                          )}
                          {postcode && (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <MapPin className="h-3.5 w-3.5 text-slate-400" />
                              {postcode}
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 flex flex-wrap gap-1.5">
                          {tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-orange-50 px-2.5 py-0.5 text-xs font-medium text-[#0B2A4A]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>

                        <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-slate-600">
                          <span className="font-medium text-slate-800">{service.title}. </span>
                          {service.description}
                        </p>

                        {profile.years !== null && (
                          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-slate-500">
                            <span className="inline-flex items-center gap-1.5">
                              <Briefcase className="h-3.5 w-3.5 text-slate-400" />
                              {profile.years}+ years experience
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Price + Contact — matches /services */}
                      <div className="flex shrink-0 flex-row items-center justify-between gap-3 border-t border-slate-100 pt-3 sm:w-36 sm:flex-col sm:items-stretch sm:justify-center sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                        {service.priceFrom != null && (
                          <div className="sm:text-right">
                            <p className="text-xl font-extrabold text-slate-900">
                              £{service.priceFrom.toLocaleString("en-GB")}
                              {service.priceUnit && (
                                <span className="text-sm font-semibold text-slate-500">
                                  /{service.priceUnit}
                                </span>
                              )}
                            </p>
                          </div>
                        )}
                        <div className="w-32 sm:w-full">
                          {myRequest ? (
                            <Link
                              href={`/customer/messages/${myRequest.id}`}
                              className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-orange-500 px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600"
                            >
                              <MessageCircle className="h-4 w-4" />
                              Message
                            </Link>
                          ) : (
                            <ServiceRequestForm
                              serviceId={service.id}
                              serviceTitle={service.title}
                              traderName={traderName}
                              label="Request"
                            />
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import type { NextAuthConfig } from "next-auth";
import { ROLE_HOME } from "@/lib/role-home";

/**
 * Edge-compatible auth config used by middleware.
 * Must NOT import any Node.js-only modules (crypto, prisma, bcryptjs, etc.)
 */

// Routes that anyone can visit without logging in
const PUBLIC_ROUTES = [
  "/",
  "/unauthorized",
  "/services",
  "/trades",
  "/post-job",
  "/about",
  "/privacy",
  // Called by Stripe's servers (no session); the handler verifies the signature.
  "/api/stripe/webhook",
  "/api/payments/webhook",
  "/api/profile-photo",
];

// Routes that only non-logged-in users should see (login/register pages)
const AUTH_ROUTES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/customer/login", // redirects → /login
  "/customer/register",
  "/construction/login", // redirects → /login
  "/construction/register",
];

export const authConfig: NextAuthConfig = {
  secret: process.env.AUTH_SECRET,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  providers: [],
  callbacks: {
    // ── CRITICAL: This session callback runs in Edge (middleware) too.
    // Without it, auth.user.role is undefined in the authorized() callback.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    async session({ session, token }: { session: any; token: any }) {
      if (session.user && token) {
        session.user.id = token.userId ?? token.sub;
        session.user.role = token.role;
      }
      return session;
    },
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const role = ((auth?.user as { role?: string } | undefined)?.role ?? "") as string;
      const pathname = nextUrl.pathname;

      // Static files under /public (logos, images) must never hit login
      if (
        pathname.startsWith("/images/") ||
        /\.(?:jpg|jpeg|png|gif|webp|svg|ico|txt|xml|json|woff2?)$/i.test(pathname)
      ) {
        return true;
      }

      const isPublic = PUBLIC_ROUTES.some(
        (r) => pathname === r || pathname.startsWith(r + "/")
      );
      const isAuthRoute = AUTH_ROUTES.some(
        (r) => pathname === r || pathname.startsWith(r + "/")
      );

      const isContractorArea = pathname.startsWith("/construction/") && !isAuthRoute;
      const isCustomerArea = pathname.startsWith("/customer/") && !isAuthRoute;
      const isAdminArea =
        (pathname.startsWith("/dashboard") ||
          pathname.startsWith("/admin") ||
          pathname.startsWith("/projects") ||
          pathname.startsWith("/users") ||
          pathname.startsWith("/roles") ||
          pathname.startsWith("/notifications") ||
          pathname.startsWith("/clients") ||
          pathname.startsWith("/contractors") ||
          pathname.startsWith("/settings")) &&
        !isAuthRoute;

      // ── Auth routes (login/register) are always publicly accessible ──
      // Must check this FIRST — /construction/login also matches isContractorArea
      if (isAuthRoute) {
        // Always allow email verification links (even if a session exists).
        // Otherwise clicking the inbox link while logged in never activates the account.
        if (pathname === "/verify-email" || pathname.startsWith("/verify-email/")) {
          return true;
        }
        // But if already logged in, redirect to their dashboard
        if (isLoggedIn) {
          const dest = ROLE_HOME[role] ?? "/dashboard";
          return Response.redirect(new URL(dest, nextUrl));
        }
        return true;
      }

      // ── Public pages are always accessible ──
      if (isPublic) return true;

      // ── Not logged in → single unified login page ──
      if (!isLoggedIn) {
        const loginUrl = new URL("/login", nextUrl);
        loginUrl.searchParams.set("callbackUrl", pathname);
        return Response.redirect(loginUrl);
      }

      // ── Logged in — enforce role boundaries ──

      // Contractor area: only CONTRACTOR role allowed
      if (isContractorArea) {
        if (role === "CONTRACTOR") return true;
        // Wrong role — send them to their correct portal
        const dest = ROLE_HOME[role] ?? "/dashboard";
        return Response.redirect(new URL(dest, nextUrl));
      }

      // Customer area: only CLIENT role allowed
      if (isCustomerArea) {
        if (role === "CLIENT") return true;
        const dest = ROLE_HOME[role] ?? "/dashboard";
        return Response.redirect(new URL(dest, nextUrl));
      }

      // Admin/staff area: block CLIENT and CONTRACTOR
      if (isAdminArea) {
        if (role === "CLIENT") return Response.redirect(new URL("/customer/dashboard", nextUrl));
        if (role === "CONTRACTOR") return Response.redirect(new URL("/construction/dashboard", nextUrl));
        return true;
      }

      return true;
    },
  },
};

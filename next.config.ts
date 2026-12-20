import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
  // OAuth PKCE/state cookies are host-only: a Google sign-in started on www.
  // returns to the apex callback without them and fails the first time.
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www\\.(?<apex>.+)" }],
        destination: "https://:apex/:path*",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;

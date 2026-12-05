import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old finance pages (2026-12-05): Check-in became Spending, the coach chat moved into the chat bubble.
  async redirects() {
    return [
      { source: "/finance/checkin", destination: "/finance/spending", permanent: false },
      { source: "/finance/coach", destination: "/finance/spending", permanent: false },
    ];
  },
  experimental: {
    // ING CSV imports go through a server action; allow a few months of exports at once.
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;

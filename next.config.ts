import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Old finance pages (2026-12-05): Check-in became Spending, the coach chat moved into the chat bubble.
  async redirects() {
    return [
      { source: "/finance/checkin", destination: "/finance/spending", permanent: false },
      { source: "/finance/coach", destination: "/finance/spending", permanent: false },
      // Inbox & agenda removed 2026-12-07: meetings are on Today, emails that need action in the brief.
      { source: "/inbox", destination: "/", permanent: false },
    ];
  },
  experimental: {
    // ING CSV imports go through a server action; allow a few months of exports at once.
    serverActions: { bodySizeLimit: "12mb" },
  },
};

export default nextConfig;

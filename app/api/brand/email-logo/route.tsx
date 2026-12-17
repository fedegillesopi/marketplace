import { ImageResponse } from "next/og";
import { BRAND_COLORS } from "@/lib/brand";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", alignItems: "center", gap: 18, width: "100%", height: "100%" }}>
        <svg width={72} height={72} viewBox="0 0 64 64">
          <rect width="64" height="64" rx="16" fill={BRAND_COLORS.cream} />
          <path
            d="M32 16 A16 16 0 1 1 16 32"
            fill="none"
            stroke={BRAND_COLORS.emerald}
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path d="M8.5 31 L23.5 31 L16 40.5 Z" fill={BRAND_COLORS.emerald} />
          <circle cx="32" cy="32" r="4.5" fill={BRAND_COLORS.saffron} />
        </svg>
        <div style={{ display: "flex", fontSize: 56, fontWeight: 600, letterSpacing: -1 }}>
          <span style={{ color: BRAND_COLORS.saffron }}>uae</span>
          <span style={{ color: BRAND_COLORS.cream }}>resell</span>
        </div>
      </div>
    ),
    { width: 360, height: 80 },
  );
}

import { ImageResponse } from "next/og";
import { BRAND_COLORS } from "@/lib/brand";
import { BrandMarkSvg } from "@/components/brand/brand-mark-svg";

export const dynamic = "force-static";

export function GET() {
  return new ImageResponse(
    (
      <div style={{ display: "flex", alignItems: "center", gap: 18, width: "100%", height: "100%" }}>
        <BrandMarkSvg tone="onDark" size={72} />
        <div style={{ display: "flex", fontSize: 56, fontWeight: 600, letterSpacing: -1 }}>
          <span style={{ color: BRAND_COLORS.saffron }}>uae</span>
          <span style={{ color: BRAND_COLORS.cream }}>resell</span>
        </div>
      </div>
    ),
    { width: 360, height: 80 },
  );
}

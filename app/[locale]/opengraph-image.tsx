import { ImageResponse } from "next/og";
import { BrandMarkImage } from "@/components/brand/brand-mark-image";
import { BRAND_COLORS } from "@/lib/brand";

export const alt = "UAE Resell - Buy and sell pre-owned in the UAE";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: 96,
          gap: 40,
          background: BRAND_COLORS.cream,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <BrandMarkImage size={120} />
          <div style={{ display: "flex", fontSize: 96, fontWeight: 500, letterSpacing: -2 }}>
            <span style={{ color: BRAND_COLORS.emerald }}>uae</span>
            <span style={{ color: BRAND_COLORS.pine }}>resell</span>
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 40, color: BRAND_COLORS.pine }}>
          Buy and sell pre-owned in the UAE, delivered to your door.
        </div>
        <div style={{ display: "flex", height: 12, width: 160, background: BRAND_COLORS.saffron, borderRadius: 6 }} />
      </div>
    ),
    size,
  );
}

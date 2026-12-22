import { BRAND_COLORS } from "@/lib/brand";

/**
 * The UAE Resell mark: a price tag with two "resell" arrows and a saffron eyelet,
 * on a rounded square. Drawn on a 64×64 grid. Plain SVG with hex colours, so the
 * same drawing works in the site, in next/og images (tab icon, apple icon, OG
 * image) and in the email logo.
 */
const TAG = "M23.6 12.5 H40.4 L48 20.1 V49.4 Q48 51.5 45.9 51.5 H18.1 Q16 51.5 16 49.4 V20.1 Z";
const ARC_TOP = "M24 32.1 A8.5 8.5 0 0 1 38.6 29.65";
const HEAD_TOP = "M41.1 32.6 L40.6 28.05 L36.6 31.25 Z";
const ARC_BOTTOM = "M40 37.9 A8.5 8.5 0 0 1 25.4 40.35";
const HEAD_BOTTOM = "M22.9 37.4 L23.4 41.95 L27.4 38.75 Z";

export type MarkTone = "onLight" | "onDark";

export function BrandMarkSvg({
  tone = "onLight",
  size,
  className,
}: {
  /** onLight: emerald square, cream tag. onDark: cream square, emerald tag. */
  tone?: MarkTone;
  size?: number;
  className?: string;
}) {
  const square = tone === "onLight" ? BRAND_COLORS.emerald : BRAND_COLORS.cream;
  const tag = tone === "onLight" ? BRAND_COLORS.cream : BRAND_COLORS.emerald;
  const arrows = tone === "onLight" ? BRAND_COLORS.emerald : BRAND_COLORS.cream;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={className}
    >
      <rect width="64" height="64" rx="16" fill={square} />
      <path d={TAG} fill={tag} />
      <circle cx="32" cy="17.9" r="2" fill={BRAND_COLORS.saffron} />
      <path d={ARC_TOP} fill="none" stroke={arrows} strokeWidth="2.6" strokeLinecap="round" />
      <path d={HEAD_TOP} fill={arrows} />
      <path d={ARC_BOTTOM} fill="none" stroke={arrows} strokeWidth="2.6" strokeLinecap="round" />
      <path d={HEAD_BOTTOM} fill={arrows} />
    </svg>
  );
}

import { BRAND_COLORS } from "@/lib/brand";

export function BrandMarkImage({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <rect width="64" height="64" rx="16" fill={BRAND_COLORS.emerald} />
      <path
        d="M32 16 A16 16 0 1 1 16 32"
        fill="none"
        stroke={BRAND_COLORS.cream}
        strokeWidth="5.5"
        strokeLinecap="round"
      />
      <path d="M8.5 31 L23.5 31 L16 40.5 Z" fill={BRAND_COLORS.cream} />
      <circle cx="32" cy="32" r="4.5" fill={BRAND_COLORS.saffron} />
    </svg>
  );
}

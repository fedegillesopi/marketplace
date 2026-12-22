import { cn } from "@/lib/utils";
import { BrandMarkSvg } from "@/components/brand/brand-mark-svg";

type Tone = "light" | "dark";

interface LogoMarkProps {
  tone?: Tone;
  className?: string;
}

export function LogoMark({ tone = "light", className }: LogoMarkProps) {
  return (
    <BrandMarkSvg
      tone={tone === "dark" ? "onDark" : "onLight"}
      className={cn("size-8 shrink-0", className)}
    />
  );
}

interface LogoProps {
  tone?: Tone;
  className?: string;
  markClassName?: string;
}

export function Logo({ tone = "light", className, markClassName }: LogoProps) {
  const onDark = tone === "dark";

  return (
    <span className={cn("inline-flex items-center gap-2 text-xl", className)}>
      <LogoMark tone={tone} className={markClassName} />
      <span
        dir="ltr"
        className="font-medium leading-none tracking-tight"
      >
        <span className={onDark ? "text-saffron" : "text-primary-main"}>
          uae
        </span>
        <span className={onDark ? "text-cream" : "text-primary-dark"}>
          resell
        </span>
      </span>
      <span className="sr-only">UAE Resell</span>
    </span>
  );
}

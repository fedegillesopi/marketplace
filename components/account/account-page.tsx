import { ChevronRight } from "lucide-react";
import { Link } from "@/i18n/navigation";

export function AccountPage({
  title,
  subtitle,
  breadcrumb,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  breadcrumb?: { href: string; label: string };
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-8 md:px-8">
      <div className="space-y-2">
        {breadcrumb && (
          <nav className="flex items-center gap-1 text-sm" aria-label="Breadcrumb">
            <Link href={breadcrumb.href} className="text-primary-main hover:underline">
              {breadcrumb.label}
            </Link>
            <ChevronRight className="size-4 text-text-secondary rtl:rotate-180" strokeWidth={1} />
            <span className="text-text-primary">{title}</span>
          </nav>
        )}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold text-text-primary md:text-3xl">{title}</h1>
            {subtitle && <p className="text-text-secondary">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      </div>
      {children}
    </main>
  );
}

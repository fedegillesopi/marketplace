import { cn } from "@/lib/utils";

export function Container({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("mx-auto w-full max-w-6xl px-4 md:px-6", className)}>
      {children}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  body,
  align = "start",
  className,
}: {
  eyebrow?: string;
  title: string;
  body?: string;
  align?: "start" | "center";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex max-w-2xl flex-col gap-3",
        align === "center" && "mx-auto items-center text-center",
        className,
      )}
    >
      {eyebrow && (
        <p className="text-sm font-medium uppercase tracking-wider text-primary-main">
          {eyebrow}
        </p>
      )}
      <h2 className="text-balance text-3xl font-bold tracking-tight text-text-primary md:text-4xl">
        {title}
      </h2>
      {body && (
        <p className="text-body-1 text-text-secondary md:text-lg">{body}</p>
      )}
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  body,
}: {
  eyebrow?: string;
  title: string;
  body?: string;
}) {
  return (
    <section className="border-b border-sand-line bg-cream">
      <Container className="flex flex-col gap-4 py-12 md:py-16">
        {eyebrow && (
          <p className="text-sm font-medium uppercase tracking-wider text-primary-main">
            {eyebrow}
          </p>
        )}
        <h1 className="max-w-3xl text-balance text-4xl font-bold tracking-tight text-text-primary md:text-5xl">
          {title}
        </h1>
        {body && (
          <p className="max-w-2xl text-body-1 text-text-secondary md:text-lg">
            {body}
          </p>
        )}
      </Container>
    </section>
  );
}

import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { Container } from "./section";

export async function CtaBand() {
  const t = await getTranslations("marketing.common");

  return (
    <section className="py-16 md:py-20">
      <Container>
        <div className="flex flex-col items-start gap-6 rounded-3 bg-primary-main px-6 py-10 md:flex-row md:items-center md:justify-between md:px-12">
          <div className="flex max-w-xl flex-col gap-2">
            <h2 className="text-balance text-3xl font-bold tracking-tight text-cream">
              {t("ctaTitle")}
            </h2>
            <p className="text-body-1 text-primary-light">{t("ctaBody")}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/listings">
              <Button size="lg" className="bg-cream text-primary-dark hover:bg-sand">
                {t("ctaBrowse")}
              </Button>
            </Link>
            <Link href="/dashboard/new">
              <Button
                size="lg"
                variant="outline"
                className="border-cream bg-transparent text-cream hover:bg-primary-dark hover:text-cream"
              >
                {t("ctaSell")}
              </Button>
            </Link>
          </div>
        </div>
      </Container>
    </section>
  );
}

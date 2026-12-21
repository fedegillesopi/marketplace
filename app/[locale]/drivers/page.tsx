import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClipboardCheck, FileText, MapPin, ShieldCheck, UserPlus, Wallet } from "lucide-react";
import { FeatureCard } from "@/components/marketing/feature-card";
import { Container, PageHeader, SectionHeading } from "@/components/marketing/section";
import { StepList } from "@/components/marketing/step-list";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { DRIVER_APPLY_PATH } from "@/lib/auth/next-path";
import { createClient } from "@/lib/supabase/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("drivers.landing");
  return { title: t("metaTitle"), description: t("intro"), robots: { index: false } };
}

export default async function DriversPage() {
  const t = await getTranslations("drivers.landing");
  const {
    data: { user },
  } = await (await createClient()).auth.getUser();

  return (
    <main className="flex-1 bg-cream">
      <PageHeader eyebrow={t("eyebrow")} title={t("title")} body={t("intro")} />
      <Container className="flex flex-col gap-14 py-14 md:py-16">
        <div className="grid gap-4 md:grid-cols-3">
          <FeatureCard icon={MapPin} title={t("areasTitle")} body={t("areasBody")} tone="dark" />
          <FeatureCard icon={ShieldCheck} title={t("privacyTitle")} body={t("privacyBody")} />
          <FeatureCard icon={Wallet} title={t("accountTitle")} body={t("accountBody")} />
        </div>
        <div className="grid gap-10 md:grid-cols-2">
          <div className="flex flex-col items-start gap-6">
            <SectionHeading title={t("stepsTitle")} body={t("stepsBody")} />
            <div className="flex flex-wrap gap-3">
              {user ? (
                <Button asChild size="lg">
                  <Link href={DRIVER_APPLY_PATH}>{t("apply")}</Link>
                </Button>
              ) : (
                <>
                  <Button asChild size="lg">
                    <Link href={{ pathname: "/auth/signup", query: { next: DRIVER_APPLY_PATH } }}>
                      {t("createAccount")}
                    </Link>
                  </Button>
                  <Button asChild size="lg" variant="outline">
                    <Link href={{ pathname: "/auth/login", query: { next: DRIVER_APPLY_PATH } }}>
                      {t("haveAccount")}
                    </Link>
                  </Button>
                </>
              )}
            </div>
          </div>
          <StepList
            steps={[
              { icon: UserPlus, title: t("step1Title"), body: t("step1Body") },
              { icon: FileText, title: t("step2Title"), body: t("step2Body") },
              { icon: ClipboardCheck, title: t("step3Title"), body: t("step3Body") },
            ]}
          />
        </div>
      </Container>
    </main>
  );
}

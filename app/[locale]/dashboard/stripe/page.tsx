import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { CheckCircle, Clock } from "lucide-react";
import { getStripeStatus } from "@/lib/actions/stripe";
import { PayoutSetup } from "@/components/stripe/payout-setup";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AccountPage } from "@/components/account/account-page";

export default async function StripeDashboardPage() {
  const t = await getTranslations("stripe");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const status = await getStripeStatus().catch(() => null);
  const ready = Boolean(status && "connected" in status && status.connected && status.payoutsEnabled);
  const submitted = Boolean(status && "connected" in status && status.connected && status.detailsSubmitted);

  return (
    <AccountPage title={t("payoutsTitle")} subtitle={t("payoutsSubtitle")}>
      <div className="space-y-6">
        {ready ? (
          <div className="flex items-start gap-3 rounded-1 bg-primary-light p-4">
            <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary-main" />
            <div>
              <p className="font-medium text-text-primary">{t("payoutsReadyTitle")}</p>
              <p className="text-sm text-text-secondary">{t("payoutsReadyDescription")}</p>
            </div>
          </div>
        ) : submitted ? (
          <div className="flex items-start gap-3 rounded-1 bg-sand/50 p-4">
            <Clock className="mt-0.5 h-5 w-5 shrink-0 text-text-primary" />
            <p className="text-sm text-text-primary">{t("payoutsInReview")}</p>
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {ready ? t("payoutsManageTitle") : t("payoutsSetupTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <PayoutSetup mode={ready ? "manage" : "onboarding"} />
          </CardContent>
        </Card>
      </div>
    </AccountPage>
  );
}

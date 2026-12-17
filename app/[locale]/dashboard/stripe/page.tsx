import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ConnectButton } from "@/components/stripe/connect-button";
import { SellerStatus } from "@/components/stripe/seller-status";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getTranslations } from "next-intl/server";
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

  return (
    <AccountPage title={t("payments")} subtitle={t("getStartedDescription")}>
      <div className="grid gap-6 md:grid-cols-2">
        <SellerStatus />
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("getStarted")}</CardTitle>
          </CardHeader>
          <CardContent>
            <ConnectButton />
          </CardContent>
        </Card>
      </div>
    </AccountPage>
  );
}

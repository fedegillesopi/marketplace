import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ConnectButton } from "@/components/stripe/connect-button";
import { SellerStatus } from "@/components/stripe/seller-status";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { ArrowLeft } from "lucide-react";
import { getTranslations } from "next-intl/server";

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
    <main className="container mx-auto px-4 py-8 space-y-8">
      <div className="flex items-center gap-4">
        <Link href="/dashboard">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-2xl font-bold">{t("payments")}</h1>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <SellerStatus />
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("getStarted")}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              {t("getStartedDescription")}
            </p>
            <ConnectButton />
          </CardContent>
        </Card>
      </div>

      <Link href="/dashboard/orders">
        <Button variant="outline">{t("viewOrders")}</Button>
      </Link>
    </main>
  );
}

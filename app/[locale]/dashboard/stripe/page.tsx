import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ConnectButton } from "@/components/stripe/connect-button";
import { SellerStatus } from "@/components/stripe/seller-status";
import { TransactionList } from "@/components/stripe/transaction-list";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Link } from "@/i18n/navigation";
import { ArrowLeft, CheckCircle } from "lucide-react";
import { getTranslations } from "next-intl/server";

export default async function StripeDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ purchase?: string }>;
}) {
  const { purchase } = await searchParams;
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
        <h1 className="text-2xl font-bold">Payments</h1>
      </div>

      {purchase === "success" && (
        <Card className="border-primary-main bg-primary-light">
          <CardContent className="flex items-start gap-3 pt-6">
            <CheckCircle className="h-5 w-5 shrink-0 text-primary-dark" strokeWidth={1} />
            <div>
              <p className="font-medium text-text-primary">{t("purchaseSuccess")}</p>
              <p className="text-sm text-text-secondary">{t("purchaseSuccessDescription")}</p>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <SellerStatus />
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Get Started</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground mb-4">
              Connect your Stripe account to start receiving payments directly
              from buyers. A 5% platform fee applies to each transaction.
            </p>
            <ConnectButton />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Transaction History</CardTitle>
        </CardHeader>
        <CardContent>
          <TransactionList userId={user.id} />
        </CardContent>
      </Card>
    </main>
  );
}

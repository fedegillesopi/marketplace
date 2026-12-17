import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyOrders } from "@/lib/db/order-queries";
import { runPageMaintenance } from "@/lib/auctions/service";
import { AccountPage } from "@/components/account/account-page";
import { OrderRows } from "@/components/account/order-rows";

export default async function PurchasesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/auth/login");

  await runPageMaintenance();
  const [t, purchases] = await Promise.all([getTranslations("account"), getMyOrders("buyer")]);

  return (
    <AccountPage title={t("nav.items.purchases")} subtitle={t("orders.purchasesSubtitle")}>
      <OrderRows orders={purchases} role="buyer" />
    </AccountPage>
  );
}

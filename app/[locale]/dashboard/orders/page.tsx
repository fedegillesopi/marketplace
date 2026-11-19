import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getMyOrders } from "@/lib/db/order-queries";
import { OrderList } from "@/components/orders/order-list";
import { runMarketplaceMaintenance } from "@/lib/auctions/service";

export default async function OrdersPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const t = await getTranslations("orders");
  await runMarketplaceMaintenance();
  const [purchases, sales] = await Promise.all([
    getMyOrders("buyer"),
    getMyOrders("seller"),
  ]);

  return (
    <main className="container mx-auto space-y-8 px-4 py-8">
      <h1 className="text-2xl font-bold text-text-primary">{t("title")}</h1>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text-primary">
          {t("sales")}
        </h2>
        <OrderList orders={sales} role="seller" />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-text-primary">
          {t("purchases")}
        </h2>
        <OrderList orders={purchases} role="buyer" />
      </section>
    </main>
  );
}

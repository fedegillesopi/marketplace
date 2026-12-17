"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getOrderForUpdate, refundOrder } from "@/lib/orders/service";
import { isCancellable } from "@/lib/orders/status";
import { checkRateLimit } from "@/lib/rate-limit";

export async function cancelOrder(orderId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  if (!(await checkRateLimit(`cancel-order:${user.id}`, 5, 60000))) {
    return { error: "Too many requests. Please try again later." };
  }

  const order = await getOrderForUpdate(orderId);
  if (!order) return { error: "Order not found" };

  const role =
    order.buyer_id === user.id
      ? "buyer"
      : order.seller_id === user.id
        ? "seller"
        : null;
  if (!role) return { error: "Order not found" };

  if (!isCancellable(order.status)) {
    return { error: "This order can no longer be cancelled" };
  }

  let result;
  try {
    result = await refundOrder(
      order,
      { id: user.id, role },
      {
        relistAs: role === "buyer" ? "active" : "draft",
        finalStatus: "cancelled",
        note:
          role === "buyer"
            ? "Cancelled by the buyer before pickup"
            : "Cancelled by the seller after the sale",
      },
    );
  } catch (err) {
    console.error("cancelOrder error:", err);
    return {
      error: "The refund could not be processed. Please contact support.",
    };
  }

  if (!result.ok) return { error: result.error };

  revalidatePath(`/dashboard/orders/${orderId}`);
  revalidatePath("/dashboard/orders");
  return { success: true };
}

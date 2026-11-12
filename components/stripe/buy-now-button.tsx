"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createCheckoutSession } from "@/lib/actions/stripe";
import { ShoppingCart, Loader2 } from "lucide-react";

export function BuyNowButton({ listingId }: { listingId: string }) {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleBuy() {
    setLoading(true);

    const result = await createCheckoutSession(listingId);
    if ("error" in result) {
      setLoading(false);
      return;
    }

    if (result.url) {
      router.push(result.url);
    }
  }

  return (
    <Button variant="money" onClick={handleBuy} disabled={loading} className="w-full">
      {loading ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <ShoppingCart className="mr-2 h-4 w-4" />
      )}
      Buy Now
    </Button>
  );
}

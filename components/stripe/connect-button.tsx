"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createStripeAccount, createOnboardingLink } from "@/lib/actions/stripe";
import { CreditCard, Loader2 } from "lucide-react";

export function ConnectButton() {
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  async function handleConnect() {
    setLoading(true);

    const result = await createStripeAccount();
    if ("error" in result) {
      setLoading(false);
      return;
    }

    const linkResult = await createOnboardingLink(result.accountId);
    if ("error" in linkResult) {
      setLoading(false);
      return;
    }

    router.push(linkResult.url);
  }

  return (
    <Button onClick={handleConnect} disabled={loading}>
      {loading ? (
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      ) : (
        <CreditCard className="mr-2 h-4 w-4" />
      )}
      Connect with Stripe
    </Button>
  );
}

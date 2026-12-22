"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { loadConnectAndInitialize } from "@stripe/connect-js";
import {
  ConnectAccountManagement,
  ConnectAccountOnboarding,
  ConnectComponentsProvider,
  ConnectNotificationBanner,
} from "@stripe/react-connect-js";
import { createPayoutSession } from "@/lib/actions/stripe";

type Props = {
  /** onboarding: first set-up or missing details. manage: already paid out to, can change bank. */
  mode: "onboarding" | "manage";
};

export function PayoutSetup({ mode }: Props) {
  const t = useTranslations("stripe");
  const locale = useLocale();
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  const [connectInstance] = useState(() => {
    if (!publishableKey) return null;
    return loadConnectAndInitialize({
      publishableKey,
      locale: locale === "ar" ? "ar" : "en-GB",
      fetchClientSecret: async () => {
        const result = await createPayoutSession();
        if ("error" in result) {
          setFailed(true);
          throw new Error(result.error);
        }
        return result.clientSecret;
      },
      appearance: {
        overlays: "dialog",
        variables: {
          colorPrimary: "#0B5D4B",
          colorText: "#063A30",
          colorSecondaryText: "#5B6B64",
          colorBackground: "#FFFFFF",
          colorBorder: "#D9CDB4",
          buttonPrimaryColorBackground: "#0B5D4B",
          buttonPrimaryColorText: "#FFFFFF",
          borderRadius: "8px",
          fontFamily: "inherit",
        },
      },
    });
  });

  if (!connectInstance || failed) {
    return <p className="text-sm text-text-secondary">{t("payoutsUnavailable")}</p>;
  }

  return (
    <ConnectComponentsProvider connectInstance={connectInstance}>
      <div className="space-y-6">
        <ConnectNotificationBanner />
        {mode === "onboarding" ? (
          <ConnectAccountOnboarding
            onExit={() => router.refresh()}
            onLoadError={() => setFailed(true)}
          />
        ) : (
          <ConnectAccountManagement onLoadError={() => setFailed(true)} />
        )}
      </div>
    </ConnectComponentsProvider>
  );
}

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { HandCoins, Loader2, MessageCircle } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { getOrCreateConversation } from "@/lib/actions/chat";

type Props = {
  listingId: string;
  intent?: "chat" | "offer";
};

export function ContactSellerButton({ listingId, intent = "chat" }: Props) {
  const t = useTranslations("offers");
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  const handleClick = async () => {
    setIsPending(true);
    const result = await getOrCreateConversation(listingId);
    if ("error" in result) {
      toast.error(result.error);
      setIsPending(false);
      return;
    }
    router.push(
      `/profile/chats/${result.conversationId}${intent === "offer" ? "?offer=1" : ""}`,
    );
  };

  const Icon = intent === "offer" ? HandCoins : MessageCircle;

  return (
    <Button
      onClick={handleClick}
      disabled={isPending}
      variant="outline"
      className="w-full gap-2"
    >
      {isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Icon className="h-4 w-4" strokeWidth={1} />
      )}
      {intent === "offer" ? t("makeOffer") : t("chatWithSeller")}
    </Button>
  );
}

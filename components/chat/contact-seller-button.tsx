"use client";

import { useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { getOrCreateConversation } from "@/lib/actions/chat";
import { MessageCircle, Loader2 } from "lucide-react";

type Props = {
  listingId: string;
};

export function ContactSellerButton({ listingId }: Props) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  const handleClick = async () => {
    setIsPending(true);
    const result = await getOrCreateConversation(listingId);
    if ("error" in result) {
      setIsPending(false);
      return;
    }
    router.push(`/profile/chats/${result.conversationId}`);
  };

  return (
    <Button
      onClick={handleClick}
      disabled={isPending}
      className="w-full gap-2"
    >
      {isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <MessageCircle className="h-4 w-4" />
      )}
      Contact Seller
    </Button>
  );
}

"use client";

import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { sendMessage, markAsRead, getMessagesAction } from "@/lib/actions/chat";
import { getConversationOffers } from "@/lib/actions/offers";
import { createClient } from "@/lib/supabase/client";
import type { ConversationWithDetails, Message, Offer } from "@/lib/db/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OfferCard } from "@/components/offers/offer-card";
import { OfferComposer } from "@/components/offers/offer-composer";
import { ArrowLeft, HandCoins, Send, User, Loader2 } from "lucide-react";

type Props = {
  conversation: ConversationWithDetails;
  messages: Message[];
  offers: Offer[];
  currentUserId: string;
  offersEnabled: boolean;
  startWithOffer: boolean;
};

type TimelineItem =
  | { kind: "message"; at: string; message: Message }
  | { kind: "offer"; at: string; offer: Offer };

export function ChatView({
  conversation,
  messages: initialMessages,
  offers: initialOffers,
  currentUserId,
  offersEnabled,
  startWithOffer,
}: Props) {
  const t = useTranslations("chat");
  const ot = useTranslations("offers");
  const locale = useLocale();
  const [messages, setMessages] = useState(initialMessages);
  const [offers, setOffers] = useState(initialOffers);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const isBuyer = conversation.buyer_id === currentUserId;
  const [composing, setComposing] = useState(
    startWithOffer && isBuyer && offersEnabled,
  );
  const bottomRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  const reload = useCallback(async () => {
    const [nextMessages, nextOffers] = await Promise.all([
      getMessagesAction(conversation.id),
      getConversationOffers(conversation.id),
    ]);
    setMessages(nextMessages);
    setOffers(nextOffers);
    markAsRead(conversation.id);
    setTimeout(scrollToBottom, 50);
  }, [conversation.id, scrollToBottom]);

  useEffect(() => {
    setMessages(initialMessages);
    setOffers(initialOffers);
    scrollToBottom();
    markAsRead(conversation.id);
  }, [initialMessages, initialOffers, conversation.id, scrollToBottom]);

  useEffect(() => {
    const supabase = createClient();
    const filter = `conversation_id=eq.${conversation.id}`;
    const channel = supabase
      .channel(`conversation:${conversation.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages", filter },
        reload,
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "offers", filter },
        reload,
      )
      .subscribe();

    const fallback = setInterval(reload, 30000);
    return () => {
      clearInterval(fallback);
      supabase.removeChannel(channel);
    };
  }, [conversation.id, reload]);

  const timeline = useMemo<TimelineItem[]>(
    () =>
      [
        ...messages.map((message) => ({
          kind: "message" as const,
          at: message.created_at,
          message,
        })),
        ...offers.map((offer) => ({
          kind: "offer" as const,
          at: offer.created_at,
          offer,
        })),
      ].sort((a, b) => a.at.localeCompare(b.at)),
    [messages, offers],
  );

  const hasOpenOffer = offers.some((offer) => offer.status === "pending");

  const handleSend = async () => {
    const content = input.trim();
    if (!content || isPending) return;
    setIsPending(true);
    const result = await sendMessage(conversation.id, content);
    if (!("error" in result)) {
      setInput("");
      setMessages((prev) => [
        ...prev,
        {
          id: `temp-${Date.now()}`,
          conversation_id: conversation.id,
          sender_id: currentUserId,
          content,
          created_at: new Date().toISOString(),
          read_at: null,
        },
      ]);
      setTimeout(scrollToBottom, 50);
    }
    setIsPending(false);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 p-4 border-b bg-background">
        <Link
          href="/profile/chats"
          className="md:hidden p-1 -ms-1 hover:bg-accent rounded"
        >
          <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
        </Link>
        <div className="w-9 h-9 rounded-full bg-muted flex items-center justify-center flex-shrink-0 overflow-hidden">
          {conversation.other_user.avatar_url ? (
            <img
              src={conversation.other_user.avatar_url}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <User className="h-5 w-5 text-muted-foreground" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">
            {conversation.other_user.full_name || t("unknownUser")}
          </p>
          <Link
            href={`/listings/${conversation.listing.id}`}
            className="text-xs text-muted-foreground truncate block hover:underline"
          >
            {conversation.listing.title} · AED{" "}
            {Number(conversation.listing.price).toLocaleString()}
          </Link>
        </div>
        {isBuyer && offersEnabled && !hasOpenOffer && !composing && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1"
            onClick={() => setComposing(true)}
          >
            <HandCoins className="h-4 w-4" strokeWidth={1} />
            {ot("makeOffer")}
          </Button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {timeline.map((item) => {
          if (item.kind === "offer") {
            return (
              <OfferCard
                key={`offer-${item.offer.id}`}
                offer={item.offer}
                currentUserId={currentUserId}
                onChange={reload}
              />
            );
          }
          const msg = item.message;
          const isMine = msg.sender_id === currentUserId;
          return (
            <div
              key={msg.id}
              className={`flex ${isMine ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                  isMine
                    ? "bg-primary-main text-cream rounded-ee-md"
                    : "bg-muted rounded-es-md"
                }`}
              >
                <p>{msg.content}</p>
                <p
                  className={`text-[10px] mt-1 ${isMine ? "text-cream/70" : "text-muted-foreground"}`}
                >
                  {new Date(msg.created_at).toLocaleTimeString(locale, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {composing && (
        <OfferComposer
          conversationId={conversation.id}
          listingPrice={Number(conversation.listing.price)}
          onSent={() => {
            setComposing(false);
            reload();
          }}
          onCancel={() => setComposing(false)}
        />
      )}

      <div className="p-4 border-t">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex gap-2"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t("typeMessage")}
            maxLength={2000}
            disabled={isPending}
          />
          <Button
            type="submit"
            size="icon"
            disabled={!input.trim() || isPending}
            aria-label={t("send")}
          >
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4 rtl:rotate-180" />
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}

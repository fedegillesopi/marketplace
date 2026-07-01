"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { Link } from "@/i18n/navigation";
import { sendMessage, markAsRead } from "@/lib/actions/chat";
import type { ConversationWithDetails, Message } from "@/lib/db/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Send, User, Loader2 } from "lucide-react";

type Props = {
  conversation: ConversationWithDetails;
  messages: Message[];
  currentUserId: string;
};

export function ChatView({ conversation, messages: initialMessages, currentUserId }: Props) {
  const [messages, setMessages] = useState(initialMessages);
  const [input, setInput] = useState("");
  const [isPending, setIsPending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = useCallback(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  useEffect(() => {
    setMessages(initialMessages);
    scrollToBottom();
    markAsRead(conversation.id);
  }, [initialMessages, conversation.id, scrollToBottom]);

  useEffect(() => {
    const interval = setInterval(async () => {
      const { getMessagesAction } = await import("@/lib/actions/chat");
      const updated = await getMessagesAction(conversation.id);
      if (updated.length !== messages.length) {
        setMessages(updated);
        markAsRead(conversation.id);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [conversation.id, messages.length]);

  const handleSend = async () => {
    if (!input.trim() || isPending) return;
    setIsPending(true);
    const result = await sendMessage(conversation.id, input.trim());
    if (!("error" in result)) {
      setInput("");
      setMessages((prev) => [
        ...prev,
        {
          id: `temp-${Date.now()}`,
          conversation_id: conversation.id,
          sender_id: currentUserId,
          content: input.trim(),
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
          className="md:hidden p-1 -ml-1 hover:bg-accent rounded"
        >
          <ArrowLeft className="h-5 w-5" />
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
            {conversation.other_user.full_name || "Unknown"}
          </p>
          <Link
            href={`/listings/${conversation.listing.id}`}
            className="text-xs text-muted-foreground truncate block hover:underline"
          >
            {conversation.listing.title}
          </Link>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg) => {
          const isMine = msg.sender_id === currentUserId;
          return (
            <div
              key={msg.id}
              className={`flex ${isMine ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${
                  isMine
                    ? "bg-primary-main text-white rounded-br-md"
                    : "bg-muted rounded-bl-md"
                }`}
              >
                <p>{msg.content}</p>
                <p
                  className={`text-[10px] mt-1 ${
                    isMine ? "text-white/70" : "text-muted-foreground"
                  }`}
                >
                  {new Date(msg.created_at).toLocaleTimeString([], {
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
            placeholder="Type a message..."
            disabled={isPending}
          />
          <Button type="submit" size="icon" disabled={!input.trim() || isPending}>
            {isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className="h-4 w-4" />
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}

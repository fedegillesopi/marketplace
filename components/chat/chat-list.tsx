"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";
import type { ConversationWithDetails } from "@/lib/db/types";
import { MessageCircle, User } from "lucide-react";

type Props = {
  conversations: ConversationWithDetails[];
  currentUserId: string;
};

export function ChatList({ conversations, currentUserId }: Props) {
  const t = useTranslations("chat");
  const locale = useLocale();
  const pathname = usePathname();
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const filtered =
    filter === "unread"
      ? conversations.filter((c) => c.unread_count > 0)
      : conversations;

  return (
    <div className="flex flex-col">
      <div className="flex gap-2 px-4 py-3 border-b">
        <button
          onClick={() => setFilter("all")}
          className={cn(
            "px-3 py-1 text-sm rounded-full transition-colors",
            filter === "all"
              ? "bg-primary-dark text-cream"
              : "bg-muted text-muted-foreground hover:bg-accent",
          )}
        >
          {t("all")}
        </button>
        <button
          onClick={() => setFilter("unread")}
          className={cn(
            "px-3 py-1 text-sm rounded-full transition-colors",
            filter === "unread"
              ? "bg-primary-dark text-cream"
              : "bg-muted text-muted-foreground hover:bg-accent",
          )}
        >
          {t("unread")}
          {conversations.some((c) => c.unread_count > 0) && (
            <span className="ms-1.5 inline-flex items-center justify-center w-5 h-5 text-xs rounded-full bg-primary-main text-white">
              {conversations.reduce((a, c) => a + c.unread_count, 0)}
            </span>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-4">
            <MessageCircle className="h-10 w-10 mb-2" />
            <p className="text-sm">
              {filter === "unread" ? t("noUnread") : t("noConversations")}
            </p>
          </div>
        ) : (
          <ul className="divide-y">
            {filtered.map((conversation) => {
              const isActive = pathname?.endsWith(`/chats/${conversation.id}`);
              return (
                <li key={conversation.id}>
                  <Link
                    href={`/profile/chats/${conversation.id}`}
                    className={cn(
                      "flex items-start gap-3 p-4 hover:bg-accent/50 transition-colors",
                      isActive && "bg-accent",
                    )}
                  >
                    <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center flex-shrink-0 overflow-hidden">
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
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm truncate">
                          {conversation.other_user.full_name || t("unknownUser")}
                        </span>
                        {conversation.last_message && (
                          <span className="text-xs text-muted-foreground whitespace-nowrap">
                            {formatTime(conversation.last_message.created_at, locale, t)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {conversation.listing.title}
                      </p>
                      <p className="text-sm truncate mt-0.5">
                        {conversation.last_message?.content || t("noMessages")}
                      </p>
                    </div>
                    {conversation.unread_count > 0 && (
                      <span className="inline-flex items-center justify-center w-5 h-5 text-xs rounded-full bg-primary-main text-white flex-shrink-0 mt-1">
                        {conversation.unread_count}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function formatTime(
  dateStr: string,
  locale: string,
  t: ReturnType<typeof useTranslations<"chat">>,
): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffDays === 0) {
    return date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  }
  if (diffDays === 1) return t("yesterday");
  if (diffDays < 7) return t("daysAgo", { days: diffDays });
  return date.toLocaleDateString(locale, { day: "numeric", month: "short" });
}

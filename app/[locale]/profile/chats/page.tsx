import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getConversations } from "@/lib/db/chat-queries";
import { ChatList } from "@/components/chat/chat-list";
import { getTranslations } from "next-intl/server";
import { AccountPage } from "@/components/account/account-page";

export const metadata = {
  title: "Messages",
};

export default async function ChatsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const [conversations, t] = await Promise.all([getConversations(), getTranslations("account")]);

  return (
    <AccountPage title={t("nav.items.messages")} subtitle={t("messages.subtitle")}>
      <div className="max-w-2xl overflow-hidden rounded-2 border border-sand-line bg-others-white">
        <div className="max-h-[640px] overflow-y-auto">
          <ChatList conversations={conversations} currentUserId={user.id} />
        </div>
      </div>
    </AccountPage>
  );
}

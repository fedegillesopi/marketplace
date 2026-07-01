import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getConversations } from "@/lib/db/chat-queries";
import { ChatList } from "@/components/chat/chat-list";
import { MessageCircle } from "lucide-react";

export const metadata = {
  title: "Messages",
};

export default async function ChatsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const conversations = await getConversations();

  return (
    <main className="container mx-auto px-4 py-8">
      <div className="mx-auto max-w-lg border rounded-lg overflow-hidden">
        <div className="p-4 border-b bg-muted/30">
          <h1 className="text-lg font-semibold flex items-center gap-2">
            <MessageCircle className="h-5 w-5" />
            Messages
          </h1>
        </div>
        <div className="max-h-[600px] overflow-y-auto">
          <ChatList conversations={conversations} currentUserId={user.id} />
        </div>
      </div>
    </main>
  );
}

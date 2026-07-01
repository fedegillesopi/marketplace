import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getConversation, getMessages } from "@/lib/db/chat-queries";
import { ChatView } from "@/components/chat/chat-view";
import { notFound } from "next/navigation";

export const metadata = {
  title: "Messages",
};

type Props = {
  params: Promise<{ id: string }>;
};

export default async function ConversationPage({ params }: Props) {
  const { id } = await params;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const conversation = await getConversation(id);
  if (!conversation) notFound();

  const messages = await getMessages(id);

  return (
    <main className="container mx-auto px-4 py-8">
      <div className="mx-auto max-w-2xl border rounded-lg overflow-hidden">
        <div className="h-[600px] flex flex-col">
          <div className="flex-1 min-h-0">
            <ChatView
              conversation={conversation}
              messages={messages}
              currentUserId={user.id}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

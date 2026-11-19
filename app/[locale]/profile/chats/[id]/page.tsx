import { notFound, redirect } from "next/navigation";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { getConversation, getMessages } from "@/lib/db/chat-queries";
import { getConversationOffers } from "@/lib/actions/offers";
import { ChatView } from "@/components/chat/chat-view";

export const metadata = {
  title: "Messages",
};

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ offer?: string }>;
};

export default async function ConversationPage({
  params,
  searchParams,
}: Props) {
  const { id } = await params;
  const { offer } = await searchParams;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/auth/login");

  const conversation = await getConversation(id);
  if (!conversation) notFound();

  const db = await createDbClient();
  const [messages, offers, { data: listing }] = await Promise.all([
    getMessages(id),
    getConversationOffers(id),
    db
      .from("listings")
      .select("status, sale_format, auctions(status, bid_count)")
      .eq("id", conversation.listing.id)
      .maybeSingle(),
  ]);

  const auctions =
    (listing?.auctions as { status: string; bid_count: number }[] | null) ?? [];
  const offersEnabled = Boolean(
    listing &&
    listing.status === "active" &&
    listing.sale_format !== "auction" &&
    !auctions.some(
      (auction) => auction.status === "live" && auction.bid_count > 0,
    ),
  );

  return (
    <main className="container mx-auto px-4 py-8">
      <div className="mx-auto max-w-2xl border rounded-lg overflow-hidden">
        <div className="h-[600px] flex flex-col">
          <div className="flex-1 min-h-0">
            <ChatView
              conversation={conversation}
              messages={messages}
              offers={offers}
              currentUserId={user.id}
              offersEnabled={offersEnabled}
              startWithOffer={offer === "1"}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

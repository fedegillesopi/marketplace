import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/db/queries";
import { ProfileForm } from "@/components/profile-form";

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const profile = await getProfile(user.id);

  return (
    <main className="container mx-auto px-4 py-8">
      <div className="mx-auto max-w-lg">
        <ProfileForm profile={profile} />
      </div>
    </main>
  );
}

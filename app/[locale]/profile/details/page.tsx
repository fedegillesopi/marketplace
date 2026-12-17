import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/db/queries";
import { ProfileForm } from "@/components/profile-form";
import { AccountPage } from "@/components/account/account-page";
import { getTranslations } from "next-intl/server";

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/auth/login");
  }

  const profile = await getProfile(user.id);

  const t = await getTranslations("account");

  return (
    <AccountPage
      title={t("details.title")}
      subtitle={t("details.subtitle")}
      breadcrumb={{ href: "/profile", label: t("nav.items.home") }}
    >
      <div className="max-w-xl rounded-2 border border-sand-line bg-others-white p-6">
        <ProfileForm profile={profile} />
      </div>
    </AccountPage>
  );
}

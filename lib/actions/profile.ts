"use server";

import { revalidatePath } from "next/cache";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/rate-limit";

export async function updateProfile(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const full_name = formData.get("full_name") as string | null;
  const phone = formData.get("phone") as string | null;
  const address = formData.get("address") as string | null;

  const updateData: Record<string, string | null> = {};
  if (full_name) updateData.full_name = full_name;
  if (phone !== null) updateData.phone = phone || null;
  if (address !== null) updateData.address = address || null;

  const avatarFile = formData.get("avatar") as File | null;
  if (avatarFile && avatarFile.size > 0) {
    const path = `${user.id}/avatar-${Date.now()}-${avatarFile.name}`;
    const publicUrl = await uploadAvatar(avatarFile, path);
    updateData.avatar_url = publicUrl;
  }

  if (Object.keys(updateData).length > 0) {
    const db = await createDbClient();
    const { error } = await db
      .from("profiles")
      .update(updateData)
      .eq("id", user.id);

    if (error) return { error: error.message };
  }

  revalidatePath("/profile");
  return { success: true };
}

async function uploadAvatar(file: File, path: string) {
  const supabase = await createClient();

  const { data, error } = await supabase.storage
    .from("avatars")
    .upload(path, file, {
      cacheControl: "3600",
      upsert: true,
    });

  if (error) throw error;

  const {
    data: { publicUrl },
  } = supabase.storage.from("avatars").getPublicUrl(data.path);

  return publicUrl;
}

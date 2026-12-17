"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { createClient, createDbClient } from "@/lib/supabase/server";
import {
  MAX_IMAGE_BYTES,
  imageObjectName,
  isAllowedImageType,
} from "@/lib/supabase/storage";

const profileSchema = z.object({
  full_name: z.string().trim().max(100).nullable(),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine((value) => value === "" || /^\+?[0-9 ()-]{7,30}$/.test(value))
    .nullable(),
  address: z.string().trim().max(300).nullable(),
});

function textField(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  return typeof value === "string" ? value : null;
}

export async function updateProfile(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const parsed = profileSchema.safeParse({
    full_name: textField(formData, "full_name"),
    phone: textField(formData, "phone"),
    address: textField(formData, "address"),
  });
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    if (field === "phone") return { error: "Enter a valid phone number" };
    if (field === "address") return { error: "The address is too long" };
    return { error: "The name is too long" };
  }
  const { full_name, phone, address } = parsed.data;

  const updateData: Record<string, string | null> = {};
  if (full_name) updateData.full_name = full_name;
  if (phone !== null) updateData.phone = phone || null;
  if (address !== null) updateData.address = address || null;

  const avatarFile = formData.get("avatar");
  if (avatarFile && typeof avatarFile !== "string" && avatarFile.size > 0) {
    if (!isAllowedImageType(avatarFile.type)) {
      return { error: "Invalid file type. Allowed: JPEG, PNG, WebP" };
    }
    if (avatarFile.size > MAX_IMAGE_BYTES) {
      return { error: "The photo must be 5MB or less" };
    }
    const path = `${user.id}/${imageObjectName(avatarFile.type)}`;
    updateData.avatar_url = await uploadAvatar(avatarFile, path);
  } else if (formData.get("remove_avatar") === "true") {
    updateData.avatar_url = null;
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
  const supabase = await createDbClient();

  const { data, error } = await supabase.storage
    .from("avatars")
    .upload(path, file, {
      cacheControl: "3600",
      contentType: file.type,
      upsert: false,
    });

  if (error) throw error;

  const {
    data: { publicUrl },
  } = supabase.storage.from("avatars").getPublicUrl(data.path);

  return publicUrl;
}

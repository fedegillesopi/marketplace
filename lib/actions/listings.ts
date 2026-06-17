"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { listingFormSchema } from "@/lib/db/schema";
import { uploadImage } from "@/lib/supabase/storage";
import type { ListingFormValues } from "@/lib/db/schema";

export async function createListing(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const rawData: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key !== "images") {
      rawData[key] = value;
    }
  }

  const parsed = listingFormSchema.safeParse(rawData);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const { data: listing, error } = await supabase
    .from("listings")
    .insert({
      ...parsed.data,
      user_id: user.id,
    })
    .select()
    .single();

  if (error) return { error: { _form: [error.message] } };

  const imageFiles = formData.getAll("images") as File[];
  if (imageFiles.length > 0) {
    const imageUrls: { listing_id: string; url: string; order: number }[] = [];

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      if (file.size === 0) continue;

      const path = `${user.id}/${listing.id}/${i}-${file.name}`;
      const publicUrl = await uploadImage(file, path);

      imageUrls.push({
        listing_id: listing.id,
        url: publicUrl,
        order: i,
      });
    }

    if (imageUrls.length > 0) {
      const { error: imgError } = await supabase
        .from("listing_images")
        .insert(imageUrls);

      if (imgError) return { error: { _form: [imgError.message] } };
    }
  }

  revalidatePath("/listings");
  revalidatePath("/dashboard");
  return { data: listing };
}

export async function updateListing(id: string, formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const rawData: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key !== "images") {
      rawData[key] = value;
    }
  }

  const parsed = listingFormSchema.safeParse(rawData);
  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const { error } = await supabase
    .from("listings")
    .update(parsed.data)
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: { _form: [error.message] } };

  const imageFiles = formData.getAll("images") as File[];
  if (imageFiles.length > 0) {
    const imageUrls: { listing_id: string; url: string; order: number }[] = [];

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      if (file.size === 0) continue;

      const path = `${user.id}/${id}/${Date.now()}-${i}-${file.name}`;
      const publicUrl = await uploadImage(file, path);

      imageUrls.push({
        listing_id: id,
        url: publicUrl,
        order: i,
      });
    }

    if (imageUrls.length > 0) {
      const { error: imgError } = await supabase
        .from("listing_images")
        .insert(imageUrls);

      if (imgError) return { error: { _form: [imgError.message] } };
    }
  }

  revalidatePath(`/listings/${id}`);
  revalidatePath("/listings");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function deleteListing(id: string) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Unauthorized");

  const { error } = await supabase
    .from("listings")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/listings");
  revalidatePath("/dashboard");
  return { success: true };
}

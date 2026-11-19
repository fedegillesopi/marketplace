"use server";

import { revalidatePath } from "next/cache";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { listingFormSchema } from "@/lib/db/schema";
import { uploadImage } from "@/lib/supabase/storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_LISTING_IMAGES } from "@/lib/marketplace";
import type { SupabaseClient } from "@supabase/supabase-js";

const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

function countImages(files: File[]): number {
  return files.filter((file) => file.size > 0).length;
}

async function savePickup(
  db: SupabaseClient,
  listingId: string,
  sellerId: string,
  pickup: { address: string; window?: string },
) {
  const { error } = await db.from("listing_pickups").upsert({
    listing_id: listingId,
    seller_id: sellerId,
    address: pickup.address,
    pickup_window: pickup.window || null,
  });
  return error;
}

function validateImage(file: File): string | null {
  if (file.size === 0) return null;
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    return `Invalid file type "${file.type}". Allowed: JPEG, PNG, WebP`;
  }
  if (file.size > MAX_IMAGE_SIZE) {
    return `File "${file.name}" exceeds 5MB limit`;
  }
  return null;
}

export async function createListing(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  if (!checkRateLimit(`create:${user.id}`, 5, 60000)) {
    return { error: "Too many requests. Please try again later." };
  }

  const rawData: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key !== "images") {
      rawData[key] = value;
    }
  }

  const parsed = listingFormSchema.safeParse(rawData);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { error: firstIssue?.message || "Invalid form data" };
  }

  const imageFiles = formData.getAll("images") as File[];
  if (countImages(imageFiles) > MAX_LISTING_IMAGES) {
    return { error: `You can upload up to ${MAX_LISTING_IMAGES} images` };
  }

  const db = await createDbClient();
  const { pickup_address, pickup_window, ...listingData } = parsed.data;

  const { data: listing, error } = await db
    .from("listings")
    .insert({
      ...listingData,
      user_id: user.id,
    })
    .select()
    .single();

  if (error) return { error: error.message };

  const pickupError = await savePickup(db, listing.id, user.id, {
    address: pickup_address,
    window: pickup_window,
  });
  if (pickupError) return { error: pickupError.message };

  if (imageFiles.length > 0) {
    const imageUrls: { listing_id: string; url: string; order: number }[] = [];

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      if (file.size === 0) continue;

      const validationError = validateImage(file);
      if (validationError) return { error: validationError };

      const path = `${user.id}/${listing.id}/${i}-${file.name}`;
      const publicUrl = await uploadImage(file, path);

      imageUrls.push({
        listing_id: listing.id,
        url: publicUrl,
        order: i,
      });
    }

    if (imageUrls.length > 0) {
      const { error: imgError } = await db
        .from("listing_images")
        .insert(imageUrls);

      if (imgError) return { error: imgError.message };
    }
  }

  revalidatePath("/listings");
  revalidatePath("/dashboard");
  return { success: true };
}

export async function updateListing(id: string, formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  if (!checkRateLimit(`update:${user.id}`, 10, 60000)) {
    return { error: "Too many requests. Please try again later." };
  }

  const rawData: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (key !== "images" && key !== "removedImages") {
      rawData[key] = value;
    }
  }

  const parsed = listingFormSchema.safeParse(rawData);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return { error: firstIssue?.message || "Invalid form data" };
  }

  const db = await createDbClient();
  const { pickup_address, pickup_window, ...editable } = parsed.data;
  const listingData = { ...editable, status: undefined };

  const removedImagesRaw = formData.get("removedImages") as string | null;
  const removedCount = removedImagesRaw ? (JSON.parse(removedImagesRaw) as string[]).length : 0;
  const { count: existingCount } = await db
    .from("listing_images")
    .select("id", { count: "exact", head: true })
    .eq("listing_id", id);
  const newImages = countImages(formData.getAll("images") as File[]);
  if ((existingCount ?? 0) - removedCount + newImages > MAX_LISTING_IMAGES) {
    return { error: `You can upload up to ${MAX_LISTING_IMAGES} images` };
  }

  const { data: updated, error } = await db
    .from("listings")
    .update(listingData)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) return { error: error.message };
  if (!updated) return { error: "Listing not found" };

  const pickupError = await savePickup(db, id, user.id, {
    address: pickup_address,
    window: pickup_window,
  });
  if (pickupError) return { error: pickupError.message };

  const removedImages = formData.get("removedImages") as string | null;
  if (removedImages) {
    const urls: string[] = JSON.parse(removedImages);
    for (const url of urls) {
      const path = getStoragePath(url);
      await db.storage.from("listing-images").remove([path]);
    }
    await db.from("listing_images").delete().eq("listing_id", id).in("url", urls);
  }

  const imageFiles = formData.getAll("images") as File[];
  if (imageFiles.length > 0) {
    const imageUrls: { listing_id: string; url: string; order: number }[] = [];

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      if (file.size === 0) continue;

      const validationError = validateImage(file);
      if (validationError) return { error: validationError };

      const path = `${user.id}/${id}/${Date.now()}-${i}-${file.name}`;
      const publicUrl = await uploadImage(file, path);

      imageUrls.push({
        listing_id: id,
        url: publicUrl,
        order: i,
      });
    }

    if (imageUrls.length > 0) {
      const { error: imgError } = await db
        .from("listing_images")
        .insert(imageUrls);

      if (imgError) return { error: imgError.message };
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

  if (!user) return { error: "Unauthorized" };

  if (!checkRateLimit(`delete:${user.id}`, 5, 60000)) {
    return { error: "Too many requests. Please try again later." };
  }

  const db = await createDbClient();

  const { data: images } = await db
    .from("listing_images")
    .select("url")
    .eq("listing_id", id);

  if (images && images.length > 0) {
    const paths = images.map((img) => getStoragePath(img.url));
    await db.storage.from("listing-images").remove(paths);
    await db.from("listing_images").delete().eq("listing_id", id);
  }

  const { error } = await db
    .from("listings")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  if (error) return { error: error.message };

  revalidatePath("/listings");
  revalidatePath("/dashboard");
  return { success: true };
}

function getStoragePath(url: string): string {
  const prefix = "/object/public/listing-images/";
  const idx = url.indexOf(prefix);
  if (idx === -1) return url;
  return url.substring(idx + prefix.length);
}

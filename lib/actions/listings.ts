"use server";

import { revalidatePath } from "next/cache";
import { createClient, createDbClient } from "@/lib/supabase/server";
import { listingFormSchema } from "@/lib/db/schema";
import { z } from "zod/v4";
import {
  MAX_IMAGE_BYTES,
  imageObjectName,
  isAllowedImageType,
  uploadImage,
} from "@/lib/supabase/storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { MAX_LISTING_IMAGES } from "@/lib/marketplace";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ListingFormValues } from "@/lib/db/schema";
import type { Auction } from "@/lib/db/types";
import {
  cancelAuctionWithoutBids,
  createAuctionForListing,
  getAuctionReserve,
  updateAuctionBeforeBids,
} from "@/lib/auctions/service";

function splitListingValues(values: ListingFormValues) {
  const {
    pickup_address,
    pickup_window,
    auction_starting_price,
    auction_reserve_price,
    auction_duration_days,
    price,
    ...rest
  } = values;

  const auction =
    values.sale_format !== "buy_now" && auction_starting_price && auction_duration_days
      ? {
          startingPrice: auction_starting_price,
          reservePrice: auction_reserve_price ?? null,
          durationDays: auction_duration_days,
        }
      : null;

  return {
    pickup: { address: pickup_address, window: pickup_window },
    auction,
    listing: { ...rest, price: values.sale_format === "auction" ? auction_starting_price : price },
  };
}

const removedImagesSchema = z.array(z.string().trim().min(1).max(1000)).max(MAX_LISTING_IMAGES * 2);

function parseRemovedImages(raw: FormDataEntryValue | null): string[] | null {
  if (raw === null || raw === "") return [];
  if (typeof raw !== "string") return null;
  try {
    const parsed = removedImagesSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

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
  if (!isAllowedImageType(file.type)) {
    return "Invalid file type. Allowed: JPEG, PNG, WebP";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "Each image must be 5MB or less";
  }
  return null;
}

function validateImages(files: File[]): string | null {
  for (const file of files) {
    const error = validateImage(file);
    if (error) return error;
  }
  return null;
}

function imagePath(userId: string, listingId: string, file: File): string {
  if (!isAllowedImageType(file.type)) throw new Error("Invalid image type");
  return `${userId}/${listingId}/${imageObjectName(file.type)}`;
}

export async function createListing(formData: FormData) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  if (!(await checkRateLimit(`create:${user.id}`, 5, 60000))) {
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

  const imageFiles = (formData.getAll("images") as File[]).filter(
    (file) => typeof file === "object" && file.size > 0,
  );
  if (countImages(imageFiles) > MAX_LISTING_IMAGES) {
    return { error: `You can upload up to ${MAX_LISTING_IMAGES} images` };
  }
  const imagesError = validateImages(imageFiles);
  if (imagesError) return { error: imagesError };

  const db = await createDbClient();
  const values = splitListingValues(parsed.data);

  const { data: listing, error } = await db
    .from("listings")
    .insert({
      ...values.listing,
      user_id: user.id,
    })
    .select()
    .single();

  if (error) return { error: error.message };

  const pickupError = await savePickup(db, listing.id, user.id, values.pickup);
  if (pickupError) return { error: pickupError.message };

  if (values.auction && listing.status === "active") {
    const auctionResult = await createAuctionForListing(listing.id, values.auction);
    if ("error" in auctionResult) {
      await db.from("listings").update({ status: "draft" }).eq("id", listing.id);
      return { error: auctionResult.error };
    }
  }

  if (imageFiles.length > 0) {
    const imageUrls: { listing_id: string; url: string; order: number }[] = [];

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      if (file.size === 0) continue;

      const path = imagePath(user.id, listing.id, file);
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

  if (!(await checkRateLimit(`update:${user.id}`, 10, 60000))) {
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
  const values = splitListingValues(parsed.data);

  const { data: current } = await db
    .from("listings")
    .select("status, sale_format, price, auctions(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!current) return { error: "Listing not found" };

  const liveAuction = ((current.auctions as Auction[] | null) ?? []).find(
    (auction) => auction.status === "live",
  );
  const biddingStarted = Boolean(liveAuction && liveAuction.bid_count > 0);

  const listingData = biddingStarted
    ? { ...values.listing, status: undefined, sale_format: current.sale_format, price: current.price }
    : { ...values.listing, status: undefined };

  const requestedRemovals = parseRemovedImages(formData.get("removedImages"));
  if (!requestedRemovals) return { error: "Invalid image list" };
  const { data: existingImages } = await db
    .from("listing_images")
    .select("url")
    .eq("listing_id", id);
  const existingUrls = (existingImages ?? []).map((image) => image.url as string);
  const removedUrls = existingUrls.filter((url) => requestedRemovals.includes(url));
  const imageFiles = (formData.getAll("images") as File[]).filter(
    (file) => typeof file === "object" && file.size > 0,
  );
  const newImages = countImages(imageFiles);
  if (existingUrls.length - removedUrls.length + newImages > MAX_LISTING_IMAGES) {
    return { error: `You can upload up to ${MAX_LISTING_IMAGES} images` };
  }
  const imagesError = validateImages(imageFiles);
  if (imagesError) return { error: imagesError };

  const { data: updated, error } = await db
    .from("listings")
    .update(listingData)
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) return { error: error.message };
  if (!updated) return { error: "Listing not found" };

  const pickupError = await savePickup(db, id, user.id, values.pickup);
  if (pickupError) return { error: pickupError.message };

  if (!biddingStarted) {
    if (liveAuction && values.auction) {
      await updateAuctionBeforeBids(liveAuction.id, values.auction);
    } else if (liveAuction && !values.auction) {
      await cancelAuctionWithoutBids(liveAuction.id);
    } else if (!liveAuction && values.auction && current.status === "active") {
      const auctionResult = await createAuctionForListing(id, values.auction);
      if ("error" in auctionResult) return { error: auctionResult.error };
    }
  }

  if (removedUrls.length > 0) {
    await db.from("listing_images").delete().eq("listing_id", id).in("url", removedUrls);
    await db.storage.from("listing-images").remove(removedUrls.map(getStoragePath));
  }

  if (imageFiles.length > 0) {
    const imageUrls: { listing_id: string; url: string; order: number }[] = [];

    for (let i = 0; i < imageFiles.length; i++) {
      const file = imageFiles[i];
      if (file.size === 0) continue;

      const path = imagePath(user.id, id, file);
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

  if (!(await checkRateLimit(`delete:${user.id}`, 5, 60000))) {
    return { error: "Too many requests. Please try again later." };
  }

  const db = await createDbClient();

  const { data: owned } = await db
    .from("listings")
    .select("id")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!owned) return { error: "Listing not found" };

  const { data: auctions } = await db
    .from("auctions")
    .select("bid_count, status")
    .eq("listing_id", id);
  if ((auctions ?? []).some((auction) => auction.status === "live" && auction.bid_count > 0)) {
    return { error: "Products with bids cannot be deleted" };
  }

  const { count: orderCount, error: ordersError } = await db
    .from("orders")
    .select("id", { count: "exact", head: true })
    .eq("listing_id", id);
  if (ordersError) return { error: "Could not check the orders for this product" };
  if ((orderCount ?? 0) > 0) {
    return { error: "Products with orders cannot be deleted" };
  }

  const { data: images } = await db
    .from("listing_images")
    .select("url")
    .eq("listing_id", id);

  const { data: deleted, error } = await db
    .from("listings")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) {
    if (error.code === "23503") {
      return { error: "Products with orders cannot be deleted" };
    }
    return { error: error.message };
  }
  if (!deleted) return { error: "Listing not found" };

  if (images && images.length > 0) {
    const { error: storageError } = await db.storage
      .from("listing-images")
      .remove(images.map((img) => getStoragePath(img.url)));
    if (storageError) console.error("deleteListing storage cleanup error:", storageError);
  }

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

export async function relistListing(id: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Unauthorized" };

  const db = await createDbClient();
  const { data: listing } = await db
    .from("listings")
    .select("id, status, sale_format, price, auctions(*)")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!listing || listing.status !== "expired") return { error: "This product cannot be relisted" };

  if (listing.sale_format !== "buy_now") {
    const previous = [...((listing.auctions as Auction[] | null) ?? [])].sort((a, b) =>
      b.created_at.localeCompare(a.created_at),
    )[0];
    const durationDays = previous
      ? Math.max(1, Math.round((Date.parse(previous.ends_at) - Date.parse(previous.starts_at)) / 86_400_000))
      : 7;
    const reserve = previous ? await getAuctionReserve(previous.id) : null;

    const auctionResult = await createAuctionForListing(id, {
      startingPrice: Number(previous?.starting_price ?? listing.price),
      reservePrice: reserve,
      durationDays,
    });
    if ("error" in auctionResult) return { error: auctionResult.error };
  }

  const { error } = await db.from("listings").update({ status: "active" }).eq("id", id).eq("user_id", user.id);
  if (error) return { error: error.message };

  revalidatePath("/dashboard");
  revalidatePath(`/listings/${id}`);
  return { success: true };
}


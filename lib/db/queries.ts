import { createClient as createServerClient } from "@/lib/supabase/server";
import type { ListingStatus, ListingWithDetails, Profile, Category, TransactionWithDetails } from "./types";

type GetListingsParams = {
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  status?: ListingStatus;
  userId?: string;
  page?: number;
  pageSize?: number;
};

export async function getListings(params: GetListingsParams = {}) {
  const supabase = await createServerClient();
  const {
    category,
    minPrice,
    maxPrice,
    status = "active",
    userId,
    page = 1,
    pageSize = 20,
  } = params;

  try {
    let query = supabase
      .from("listings")
      .select("*, category:category_id(*), images:listing_images(*)")
      .eq("status", status)
      .order("created_at", { ascending: false });

    if (category) {
      query = query.eq("category_id", category);
    }

    if (minPrice !== undefined) {
      query = query.gte("price", minPrice);
    }

    if (maxPrice !== undefined) {
      query = query.lte("price", maxPrice);
    }

    if (userId) {
      query = query.eq("user_id", userId);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error } = await query.range(from, to);

    if (error) {
      console.error("=== getListings error ===");
      console.error("message:", error.message);
      console.error("details:", error.details);
      console.error("hint:", error.hint);
      console.error("code:", error.code);
      return { listings: [], count: 0 };
    }

    return { listings: (data || []) as unknown as ListingWithDetails[], count: 0 };
  } catch (error) {
    console.error("getListings unexpected error:", String(error));
    return { listings: [], count: 0 };
  }
}

export async function getListingById(id: string) {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from("listings")
    .select("*, category:category_id(*), images:listing_images(*)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data as unknown as ListingWithDetails;
}

export async function getUserListings(userId: string) {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from("listings")
    .select("*, category:category_id(*), images:listing_images(*)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data || []) as unknown as ListingWithDetails[];
}

export async function getProfile(userId: string) {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error) return null;
  return data as Profile;
}

export async function getCategoriesWithSubcategories() {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .order("name");

  if (error) return { categories: [], subcategories: {} };

  const all = (data || []) as Category[];
  const categories = all.filter((c) => !c.parent_id);
  const subcategories: Record<string, Category[]> = {};

  for (const cat of categories) {
    subcategories[cat.id] = all.filter((c) => c.parent_id === cat.id);
  }

  return { categories, subcategories };
}

export async function getCategories() {
  const supabase = await createServerClient();

  try {
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .is("parent_id", null)
      .order("name");

    if (error) {
      console.error("getCategories error:", JSON.stringify(error));
      return [];
    }
    return data || [];
  } catch (error) {
    console.error("getCategories unexpected error:", String(error));
    return [];
  }
}

export async function getSubcategories(parentId: string) {
  const supabase = await createServerClient();

  try {
    const { data, error } = await supabase
      .from("categories")
      .select("*")
      .eq("parent_id", parentId)
      .order("name");

    if (error) {
      console.error("getSubcategories error:", JSON.stringify(error));
      return [];
    }
    return data || [];
  } catch (error) {
    console.error("getSubcategories unexpected error:", String(error));
    return [];
  }
}

export async function getTransactionByPaymentIntent(paymentIntentId: string) {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from("transactions")
    .select("*")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .single();

  if (error) return null;
  return data as TransactionWithDetails;
}

export async function getUserTransactions(userId: string, role: "buyer" | "seller" = "buyer") {
  const supabase = await createServerClient();

  const column = role === "buyer" ? "buyer_id" : "seller_id";

  const { data, error } = await supabase
    .from("transactions")
    .select("*, listing:listing_id(id, title, images:listing_images(url)), buyer:buyer_id(id, full_name), seller:seller_id(id, full_name)")
    .eq(column, userId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getUserTransactions error:", JSON.stringify(error));
    return [];
  }
  return (data || []) as unknown as TransactionWithDetails[];
}

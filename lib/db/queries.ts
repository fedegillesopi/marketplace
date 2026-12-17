import { createClient as createServerClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ListingStatus, ListingWithDetails, Profile, Category } from "./types";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function resolveCategoryIds(slugOrId: string): Promise<string[]> {
  const supabase = await createServerClient();
  const { data: parent } = await supabase
    .from("categories")
    .select("id")
    .eq(UUID_PATTERN.test(slugOrId) ? "id" : "slug", slugOrId)
    .maybeSingle();
  if (!parent) return [];

  const { data: children } = await supabase
    .from("categories")
    .select("id")
    .eq("parent_id", parent.id);
  return [parent.id, ...(children ?? []).map((child) => child.id as string)];
}

export type CategoryShowcase = {
  slug: string;
  count: number;
  imageUrl: string | null;
};

export async function getCategoryShowcase(
  slugs: readonly string[],
): Promise<Record<string, CategoryShowcase>> {
  const supabase = await createServerClient();
  const entries = await Promise.all(
    slugs.map(async (slug) => {
      const ids = await resolveCategoryIds(slug);
      if (ids.length === 0) return [slug, { slug, count: 0, imageUrl: null }] as const;

      const { data, count } = await supabase
        .from("listings")
        .select("id, images:listing_images(url, order)", { count: "exact" })
        .eq("status", "active")
        .in("category_id", ids)
        .order("created_at", { ascending: false })
        .limit(6);

      const withImage = (data ?? []).find(
        (row) => ((row.images as { url: string }[] | null) ?? []).length > 0,
      );
      const images = ((withImage?.images as { url: string; order: number }[] | null) ?? [])
        .slice()
        .sort((a, b) => a.order - b.order);

      return [slug, { slug, count: count ?? 0, imageUrl: images[0]?.url ?? null }] as const;
    }),
  );
  return Object.fromEntries(entries);
}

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
      .select("*, category:category_id(*), images:listing_images(*), auctions(*)")
      .eq("status", status)
      .order("created_at", { ascending: false });

    if (category) {
      const ids = await resolveCategoryIds(category);
      if (ids.length === 0) return { listings: [], count: 0 };
      query = query.in("category_id", ids);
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
    .select("*, category:category_id(*), images:listing_images(*), auctions(*)")
    .eq("id", id)
    .single();

  if (error) throw error;
  return data as unknown as ListingWithDetails;
}

export async function getUserListings(userId: string) {
  const supabase = await createServerClient();

  const { data, error } = await supabase
    .from("listings")
    .select("*, category:category_id(*), images:listing_images(*), auctions(*)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return (data || []) as unknown as ListingWithDetails[];
}

export async function getProfile(userId: string) {
  const supabase = await createServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.id !== userId) return null;

  const { data, error } = await createAdminClient()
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

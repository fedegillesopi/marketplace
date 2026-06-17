import { createClient } from "./client";

const BUCKET = "listing-images";

export async function uploadImage(file: File, path: string) {
  const supabase = createClient();

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });

  if (error) throw error;

  const {
    data: { publicUrl },
  } = supabase.storage.from(BUCKET).getPublicUrl(data.path);

  return publicUrl;
}

export async function deleteImage(path: string) {
  const supabase = createClient();

  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) throw error;
}

export function getImagePath(url: string) {
  const supabase = createClient();
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(url);
  return data.publicUrl;
}

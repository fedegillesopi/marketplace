import "server-only";

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createDbClient } from "./server";

const BUCKET = "listing-images";

export const IMAGE_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function isAllowedImageType(type: string): type is keyof typeof IMAGE_MIME_TYPES {
  return Object.hasOwn(IMAGE_MIME_TYPES, type);
}

export function imageObjectName(type: keyof typeof IMAGE_MIME_TYPES): string {
  return `${randomUUID()}.${IMAGE_MIME_TYPES[type]}`;
}

export async function uploadImage(file: File, path: string) {
  const supabase = await createDbClient();

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      cacheControl: "3600",
      contentType: file.type,
      upsert: false,
    });

  if (error) throw error;

  const {
    data: { publicUrl },
  } = supabase.storage.from(BUCKET).getPublicUrl(data.path);

  return publicUrl;
}

export async function deleteImage(path: string) {
  const supabase = await createDbClient();

  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) throw error;
}

export function getImagePath(url: string) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
  );
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(url);
  return data.publicUrl;
}

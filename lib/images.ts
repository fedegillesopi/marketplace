const LISTING_IMAGE_MAX_SIDE = 2000;
const AVATAR_MAX_SIDE = 800;
const JPEG_QUALITY = 0.85;

export class InvalidImageError extends Error {}

async function toJpeg(file: File, maxSide: number): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new InvalidImageError();
  }

  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));

  const context = canvas.getContext("2d");
  if (!context) throw new InvalidImageError();
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY),
  );
  if (!blob) throw new InvalidImageError();
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

export const prepareListingImage = (file: File) => toJpeg(file, LISTING_IMAGE_MAX_SIDE);
export const prepareAvatar = (file: File) => toJpeg(file, AVATAR_MAX_SIDE);

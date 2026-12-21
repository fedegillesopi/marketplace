"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ImageUpload } from "./image-upload";
import { createListing, updateListing } from "@/lib/actions/listings";
import { InvalidImageError, prepareListingImage } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";
import { listingFormSchema } from "@/lib/db/schema";
import type { Category } from "@/lib/db/types";
import { DUBAI_AREAS } from "@/lib/constants";
import {
  AUCTION_DURATION_DAYS,
  calculateFees,
  ITEM_SIZES,
  SALE_FORMATS,
  LISTING_CONDITIONS,
  MAX_LISTING_IMAGES,
  PLATFORM_FEE_RATE,
  WEIGHT_BANDS,
} from "@/lib/marketplace";
import type { ItemSize, ListingCondition, SaleFormat, WeightBand } from "@/lib/db/types";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type Props = {
  categories: Category[];
  subcategories: Record<string, Category[]>;
  initialData?: {
    id: string;
    title: string;
    description: string;
    price: number;
    condition: ListingCondition;
    category_id: string;
    location: string | null;
    item_size: ItemSize;
    weight_band: WeightBand;
    pickup_address: string;
    pickup_window: string | null;
    allows_local_pickup: boolean;
    sale_format: SaleFormat;
    auction_starting_price: number | null;
    auction_reserve_price: number | null;
    auction_duration_days: number | null;
    bidding_started: boolean;
    images: { url: string }[];
  };
};

type FormValues = {
  title: string;
  description: string;
  sale_format: SaleFormat;
  price?: number;
  auction_starting_price?: number;
  auction_reserve_price?: number;
  auction_duration_days?: string;
  currency: string;
  condition: string;
  category_id: string;
  location?: string;
  item_size: string;
  weight_band: string;
  pickup_address: string;
  pickup_window?: string;
  allows_local_pickup: boolean;
};

class ImageUploadError extends Error {}

async function uploadListingImages(files: File[]): Promise<string[]> {
  if (files.length === 0) return [];
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new ImageUploadError();

  const paths: string[] = [];
  try {
    for (const file of files) {
      const image = await prepareListingImage(file);
      const path = `${user.id}/${crypto.randomUUID()}.jpg`;
      const { error } = await supabase.storage
        .from("listing-images")
        .upload(path, image, { contentType: image.type, upsert: false });
      if (error) throw new ImageUploadError(error.message);
      paths.push(path);
    }
  } catch (err) {
    await removeListingImages(paths);
    throw err;
  }
  return paths;
}

async function removeListingImages(paths: string[]) {
  if (paths.length === 0) return;
  await createClient().storage.from("listing-images").remove(paths);
}

export function ListingForm({ categories, subcategories, initialData }: Props) {
  const t = useTranslations("common");
  const ft = useTranslations("listingForm");
  const router = useRouter();
  const isEditing = !!initialData;
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [removedImages, setRemovedImages] = useState<string[]>([]);
  const [newImages, setNewImages] = useState<File[]>([]);

  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(listingFormSchema) as any,
    defaultValues: {
      title: initialData?.title ?? "",
      description: initialData?.description ?? "",
      sale_format: initialData?.sale_format ?? "buy_now",
      price: initialData?.sale_format === "auction" ? undefined : (initialData?.price ?? undefined),
      auction_starting_price: initialData?.auction_starting_price ?? undefined,
      auction_reserve_price: initialData?.auction_reserve_price ?? undefined,
      auction_duration_days: String(initialData?.auction_duration_days ?? 7),
      currency: "AED",
      condition: initialData?.condition ?? "new",
      category_id: initialData?.category_id ?? "",
      location: initialData?.location ?? "",
      item_size: initialData?.item_size ?? "small",
      weight_band: initialData?.weight_band ?? "under_5kg",
      pickup_address: initialData?.pickup_address ?? "",
      pickup_window: initialData?.pickup_window ?? "",
      allows_local_pickup: initialData?.allows_local_pickup ?? false,
    },
  });

  const saleFormat = watch("sale_format");
  const sellsNow = saleFormat !== "auction";
  const hasAuction = saleFormat !== "buy_now";
  const pricingLocked = Boolean(initialData?.bidding_started);
  const watchedPrice = Number(sellsNow ? watch("price") : watch("auction_starting_price"));
  const fees = Number.isFinite(watchedPrice) && watchedPrice > 0 ? calculateFees(watchedPrice) : null;

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    setIsPending(true);

    try {
      const formData = new FormData();
      for (const [key, value] of Object.entries(values)) {
        if (value !== undefined && value !== "") {
          formData.append(key, String(value));
        }
      }

      if (removedImages.length > 0) {
        formData.append("removedImages", JSON.stringify(removedImages));
      }

      const imagePaths = await uploadListingImages(newImages);
      if (imagePaths.length > 0) {
        formData.append("imagePaths", JSON.stringify(imagePaths));
      }

      let result;
      if (isEditing && initialData) {
        result = await updateListing(initialData.id, formData);
      } else {
        result = await createListing(formData);
      }

      if (result && typeof result === "object" && "error" in result) {
        await removeListingImages(imagePaths);
        const err = result.error;
        const msg =
          typeof err === "string" ? err : "Please check the form fields for errors";
        setServerError(msg);
        return;
      }

      toast.success(isEditing ? t("listingUpdated") : t("listingCreated"));
      router.push("/dashboard");
    } catch (err) {
      if (err instanceof InvalidImageError) setServerError(ft("imageInvalid"));
      else if (err instanceof ImageUploadError) setServerError(ft("imageUploadFailed"));
      else setServerError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-8 max-w-2xl">
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">{t("title")}</Label>
          <Input
            id="title"
            placeholder={ft("titlePlaceholder")}
            {...register("title")}
          />
          {errors.title && (
            <p className="text-sm text-destructive">{errors.title.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">{t("description")}</Label>
          <Textarea
            id="description"
            rows={5}
            placeholder={ft("descriptionPlaceholder")}
            {...register("description")}
          />
          {errors.description && (
            <p className="text-sm text-destructive">{errors.description.message}</p>
          )}
        </div>

        <fieldset className="space-y-3" disabled={pricingLocked}>
          <legend className="text-sm font-medium">{ft("saleFormat")}</legend>
          {pricingLocked && (
            <p className="text-xs text-text-secondary">{ft("pricingLocked")}</p>
          )}
          <Controller
            name="sale_format"
            control={control}
            render={({ field }) => (
              <div className="grid grid-cols-3 gap-2" role="radiogroup">
                {SALE_FORMATS.map((format) => (
                  <button
                    key={format}
                    type="button"
                    role="radio"
                    aria-checked={field.value === format}
                    onClick={() => field.onChange(format)}
                    className={cn(
                      "rounded-1 border px-3 py-2 text-sm transition-colors disabled:opacity-50",
                      field.value === format
                        ? "border-primary-main bg-primary-light text-primary-dark"
                        : "border-sand-line bg-card text-text-secondary hover:bg-muted",
                    )}
                  >
                    {ft(`formats.${format}`)}
                  </button>
                ))}
              </div>
            )}
          />

          <div className="grid grid-cols-2 gap-4">
            {sellsNow && (
              <div className="space-y-2">
                <Label htmlFor="price">{ft("buyNowPrice")} (AED)</Label>
                <Input id="price" type="number" min="0" step="0.01" placeholder="0.00" {...register("price")} />
                {errors.price && <p className="text-sm text-destructive">{errors.price.message}</p>}
              </div>
            )}
            {hasAuction && (
              <div className="space-y-2">
                <Label htmlFor="auction_starting_price">{ft("startingPrice")} (AED)</Label>
                <Input
                  id="auction_starting_price"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  {...register("auction_starting_price")}
                />
                {errors.auction_starting_price && (
                  <p className="text-sm text-destructive">{errors.auction_starting_price.message}</p>
                )}
              </div>
            )}
            {hasAuction && (
              <div className="space-y-2">
                <Label htmlFor="auction_reserve_price">{ft("reservePrice")} (AED)</Label>
                <Input
                  id="auction_reserve_price"
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder={ft("optional")}
                  {...register("auction_reserve_price")}
                />
                <p className="text-xs text-text-secondary">{ft("reserveHint")}</p>
                {errors.auction_reserve_price && (
                  <p className="text-sm text-destructive">{errors.auction_reserve_price.message}</p>
                )}
              </div>
            )}
            {hasAuction && (
              <div className="space-y-2">
                <Label>{ft("duration")}</Label>
                <Controller
                  name="auction_duration_days"
                  control={control}
                  render={({ field }) => (
                    <Select onValueChange={field.onChange} defaultValue={field.value} disabled={pricingLocked}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AUCTION_DURATION_DAYS.map((days) => (
                          <SelectItem key={days} value={String(days)}>
                            {ft("days", { count: days })}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>
            )}
          </div>
          {saleFormat === "both" && <p className="text-xs text-text-secondary">{ft("bothHint")}</p>}
        </fieldset>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>{t("condition")}</Label>
            <Controller
              name="condition"
              control={control}
              render={({ field }) => (
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {LISTING_CONDITIONS.map((condition) => (
                      <SelectItem key={condition} value={condition}>
                        {t(condition)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>{t("category")}</Label>
            <Controller
              name="category_id"
              control={control}
              render={({ field }) => (
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("allCategories")} />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <div key={cat.id}>
                        <p className="px-2 py-1 text-xs font-semibold text-muted-foreground">
                          {cat.name}
                        </p>
                        {subcategories[cat.id]?.map((sub) => (
                          <SelectItem key={sub.id} value={sub.id}>
                            {sub.name}
                          </SelectItem>
                        ))}
                      </div>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.category_id && (
              <p className="text-sm text-destructive">{errors.category_id.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="location">{t("location")}</Label>
            <Controller
              name="location"
              control={control}
              render={({ field }) => (
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <SelectTrigger>
                    <SelectValue placeholder={ft("selectArea")} />
                  </SelectTrigger>
                  <SelectContent>
                    {DUBAI_AREAS.map((area) => (
                      <SelectItem key={area} value={area}>
                        {area}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        </div>

        {fees && (
          <div className="rounded-1 border border-sand-line bg-primary-light p-4 space-y-1">
            <p className="text-sm font-medium text-text-primary">{ft("feeTitle")}</p>
            <p className="text-sm text-text-primary">
              {ft("feeEstimate", {
                price: fees.itemPrice.toLocaleString(),
                amount: fees.sellerAmount.toLocaleString(),
              })}
            </p>
            <p className="text-xs text-text-secondary">
              {ft("feeBreakdown", {
                rate: Math.round(PLATFORM_FEE_RATE * 100),
                fee: fees.platformFee.toLocaleString(),
              })}
            </p>
          </div>
        )}
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">{ft("deliveryTitle")}</h2>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>{ft("itemSize")}</Label>
            <Controller
              name="item_size"
              control={control}
              render={({ field }) => (
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ITEM_SIZES.map((size) => (
                      <SelectItem key={size} value={size}>
                        {ft(`sizes.${size}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>

          <div className="space-y-2">
            <Label>{ft("weightBand")}</Label>
            <Controller
              name="weight_band"
              control={control}
              render={({ field }) => (
                <Select onValueChange={field.onChange} defaultValue={field.value}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEIGHT_BANDS.map((band) => (
                      <SelectItem key={band} value={band}>
                        {ft(`weights.${band}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold">{ft("pickupTitle")}</h2>
        <div className="space-y-2">
          <Label htmlFor="pickup_address">{ft("pickupAddress")}</Label>
          <Input
            id="pickup_address"
            placeholder={ft("pickupAddressPlaceholder")}
            autoComplete="street-address"
            {...register("pickup_address")}
          />
          <p className="text-xs text-text-secondary">{ft("pickupAddressHint")}</p>
          {errors.pickup_address && (
            <p className="text-sm text-destructive">{errors.pickup_address.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="pickup_window">{ft("pickupWindow")}</Label>
          <Input
            id="pickup_window"
            placeholder={ft("pickupWindowPlaceholder")}
            {...register("pickup_window")}
          />
        </div>

        <Controller
          name="allows_local_pickup"
          control={control}
          render={({ field }) => (
            <div className="flex items-start gap-2">
              <Checkbox
                id="allows_local_pickup"
                checked={field.value}
                onCheckedChange={(checked) => field.onChange(checked === true)}
              />
              <div className="space-y-1">
                <Label htmlFor="allows_local_pickup">{ft("allowsLocalPickup")}</Label>
                <p className="text-xs text-text-secondary">{ft("allowsLocalPickupHint")}</p>
              </div>
            </div>
          )}
        />
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label>{t("images")}</Label>
          <p className="text-xs text-text-secondary">
            {ft("maxImages", { count: MAX_LISTING_IMAGES })}
          </p>
          <ImageUpload
            onChange={setNewImages}
            onRemoveExisting={(url) => setRemovedImages((prev: string[]) => [...prev, url])}
            existingImages={initialData?.images?.map((img) => img.url)}
            maxImages={MAX_LISTING_IMAGES}
          />
        </div>
      </div>

      {serverError && (
        <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-md">
          {serverError}
        </div>
      )}

      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("loading")}
          </>
        ) : isEditing ? (
          t("save")
        ) : (
          t("createListing")
        )}
      </Button>
    </form>
  );
}

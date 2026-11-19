"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { listingFormSchema } from "@/lib/db/schema";
import type { Category } from "@/lib/db/types";
import { DUBAI_AREAS } from "@/lib/constants";
import {
  calculateFees,
  ITEM_SIZES,
  LISTING_CONDITIONS,
  MAX_LISTING_IMAGES,
  PLATFORM_FEE_RATE,
  WEIGHT_BANDS,
} from "@/lib/marketplace";
import type { ItemSize, ListingCondition, WeightBand } from "@/lib/db/types";
import { Loader2 } from "lucide-react";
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
    images: { url: string }[];
  };
};

type FormValues = {
  title: string;
  description: string;
  price: number;
  currency: string;
  condition: string;
  category_id: string;
  location?: string;
  item_size: string;
  weight_band: string;
  pickup_address: string;
  pickup_window?: string;
};

export function ListingForm({ categories, subcategories, initialData }: Props) {
  const t = useTranslations("common");
  const ft = useTranslations("listingForm");
  const router = useRouter();
  const isEditing = !!initialData;
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [removedImages, setRemovedImages] = useState<string[]>([]);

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
      price: initialData?.price ?? undefined,
      currency: "AED",
      condition: initialData?.condition ?? "new",
      category_id: initialData?.category_id ?? "",
      location: initialData?.location ?? "",
      item_size: initialData?.item_size ?? "small",
      weight_band: initialData?.weight_band ?? "under_5kg",
      pickup_address: initialData?.pickup_address ?? "",
      pickup_window: initialData?.pickup_window ?? "",
    },
  });

  const watchedPrice = Number(watch("price"));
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

      const imageInput = document.querySelector<HTMLInputElement>(
        'input[name="images"]',
      );
      if (imageInput?.files && imageInput.files.length > 0) {
        for (const file of Array.from(imageInput.files)) {
          formData.append("images", file);
        }
      }

      let result;
      if (isEditing && initialData) {
        result = await updateListing(initialData.id, formData);
      } else {
        result = await createListing(formData);
      }

      if (result && typeof result === "object" && "error" in result) {
        const err = result.error;
        const msg =
          typeof err === "string" ? err : "Please check the form fields for errors";
        setServerError(msg);
        return;
      }

      toast.success(isEditing ? t("listingUpdated") : t("listingCreated"));
      router.push("/dashboard");
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "An error occurred");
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

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="price">{t("price")} (AED)</Label>
            <Input
              id="price"
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              {...register("price")}
            />
            {errors.price && (
              <p className="text-sm text-destructive">{errors.price.message}</p>
            )}
          </div>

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
      </div>

      <div className="space-y-4">
        <div className="space-y-2">
          <Label>{t("images")}</Label>
          <p className="text-xs text-text-secondary">
            {ft("maxImages", { count: MAX_LISTING_IMAGES })}
          </p>
          <ImageUpload
            onChange={(files) => {
              const dt = new DataTransfer();
              files.forEach((f) => dt.items.add(f));

              const existing = document.querySelector<HTMLInputElement>(
                'input[name="images"]',
              );
              if (existing) {
                existing.files = dt.files;
              } else {
                const input = document.createElement("input");
                input.type = "file";
                input.name = "images";
                input.multiple = true;
                input.files = dt.files;
                input.className = "hidden";
                document.body.appendChild(input);
              }
            }}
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

"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ImageUpload } from "./image-upload";
import { createListing, updateListing } from "@/lib/actions/listings";
import type { Category } from "@/lib/db/types";
import { DUBAI_AREAS } from "@/lib/constants";
import { Loader2 } from "lucide-react";

type Props = {
  categories: Category[];
  subcategories: Record<string, Category[]>;
  initialData?: {
    id: string;
    title: string;
    description: string;
    price: number;
    condition: "new" | "used";
    category_id: string;
    location: string | null;
    contact_email: string | null;
    contact_phone: string | null;
    images: { url: string }[];
  };
};

export function ListingForm({ categories, subcategories, initialData }: Props) {
  const t = useTranslations("common");
  const isEditing = !!initialData;

  const [state, formAction, pending] = useActionState(
    async (_prev: unknown, formData: FormData) => {
      if (isEditing && initialData) {
        return updateListing(initialData.id, formData);
      }
      return createListing(formData);
    },
    null,
  );

  const errorMessage =
    state && typeof state === "object" && "error" in state
      ? (state as { error: { _form?: string[] } | string }).error
      : null;

  const displayError =
    errorMessage
      ? typeof errorMessage === "string"
        ? errorMessage
        : errorMessage._form?.join(", ") || "An error occurred"
      : null;

  return (
    <form action={formAction} className="space-y-8 max-w-2xl">
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="title">{t("title")}</Label>
          <Input
            id="title"
            name="title"
            defaultValue={initialData?.title}
            required
            placeholder="e.g. iPhone 15 Pro Max 256GB"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">{t("description")}</Label>
          <Textarea
            id="description"
            name="description"
            defaultValue={initialData?.description}
            required
            rows={5}
            placeholder="Describe your item in detail..."
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="price">{t("price")} (AED)</Label>
            <Input
              id="price"
              name="price"
              type="number"
              min="0"
              step="0.01"
              defaultValue={initialData?.price}
              required
              placeholder="0.00"
            />
            <input type="hidden" name="currency" value="AED" />
          </div>

          <div className="space-y-2">
            <Label htmlFor="condition">{t("condition")}</Label>
            <select
              id="condition"
              name="condition"
              defaultValue={initialData?.condition ?? "new"}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            >
              <option value="new">{t("new")}</option>
              <option value="used">{t("used")}</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label>{t("category")}</Label>
            <select
              name="category_id"
              defaultValue={initialData?.category_id}
              required
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            >
              <option value="">Select category</option>
              {categories.map((cat) => (
                <optgroup key={cat.id} label={cat.name}>
                  {subcategories[cat.id]?.map((sub) => (
                    <option key={sub.id} value={sub.id}>
                      {sub.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="location">{t("location")}</Label>
            <select
              id="location"
              name="location"
              defaultValue={initialData?.location ?? ""}
              className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm"
            >
              <option value="">Select area</option>
              {DUBAI_AREAS.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="contact_email">{t("email")}</Label>
            <Input
              id="contact_email"
              name="contact_email"
              type="email"
              defaultValue={initialData?.contact_email ?? ""}
              placeholder="optional"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="contact_phone">{t("phone")}</Label>
            <Input
              id="contact_phone"
              name="contact_phone"
              type="tel"
              defaultValue={initialData?.contact_phone ?? ""}
              placeholder="+971 XX XXX XXXX"
            />
          </div>
        </div>

        <input type="hidden" name="status" value="active" />

        <div className="space-y-2">
          <Label>{t("images")}</Label>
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
            existingImages={initialData?.images?.map((img) => img.url)}
          />
        </div>
      </div>

      {displayError && (
        <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-md">
          {displayError}
        </div>
      )}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? (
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

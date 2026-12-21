"use client";

import { useState, useRef } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { InvalidImageError, prepareAvatar } from "@/lib/images";
import { updateProfile } from "@/lib/actions/profile";
import { Loader2, Camera, X } from "lucide-react";
import Image from "next/image";
import type { Profile } from "@/lib/db/types";

type Props = {
  profile: Profile | null;
};

export function ProfileForm({ profile }: Props) {
  const t = useTranslations("common");
  const pt = useTranslations("profile");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    profile?.avatar_url ?? null,
  );
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleAvatarSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const removeAvatar = () => {
    setAvatarFile(null);
    setAvatarPreview(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError(null);
    setSuccess(false);

    try {
      const formData = new FormData(e.currentTarget);
      if (avatarFile) {
        formData.set("avatar", await prepareAvatar(avatarFile));
      } else if (profile?.avatar_url && !avatarPreview) {
        formData.set("remove_avatar", "true");
      }
      const result = await updateProfile(formData);
      if (result?.error) {
        setError(result.error);
      } else {
        setSuccess(true);
      }
    } catch (err) {
      if (err instanceof InvalidImageError) setError(pt("photoInvalid"));
      else setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{pt("title")}</h1>
        <p className="text-muted-foreground">{pt("subtitle")}</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex flex-col items-center gap-4">
          <div className="relative">
            {avatarPreview ? (
              <div className="relative size-24 overflow-hidden rounded-full">
                <Image
                  src={avatarPreview}
                  alt="Avatar"
                  width={96}
                  height={96}
                  className="size-24 rounded-full object-cover"
                />
                <button
                  type="button"
                  onClick={removeAvatar}
                  className="absolute -top-1 -right-1 rounded-full bg-destructive p-1 text-destructive-foreground"
                >
                  <X className="size-3" />
                </button>
              </div>
            ) : (
              <div className="flex size-24 items-center justify-center rounded-full bg-muted">
                <Camera className="size-8 text-muted-foreground" />
              </div>
            )}
            <input
              ref={inputRef}
              name="avatar"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleAvatarSelect}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="absolute bottom-0 right-0 rounded-full bg-primary-main p-1.5 text-white"
            >
              <Camera className="size-4" />
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="full_name">{t("fullName")}</Label>
          <Input
            id="full_name"
            name="full_name"
            defaultValue={profile?.full_name ?? ""}
            placeholder="John Doe"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="phone">{t("phone")}</Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            defaultValue={profile?.phone ?? ""}
            placeholder="+971 XX XXX XXXX"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="address">{pt("address")}</Label>
          <Textarea
            id="address"
            name="address"
            defaultValue={profile?.address ?? ""}
            placeholder={pt("addressPlaceholder")}
            rows={3}
          />
        </div>

        {error && (
          <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-md bg-green-50 p-3 text-sm text-green-700">
            {pt("saved")}
          </div>
        )}

        <Button
          type="submit"
          disabled={isLoading}
          className="w-full"
        >
          {isLoading ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              {t("loading")}
            </>
          ) : (
            t("save")
          )}
        </Button>
      </form>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { AlertTriangle, ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { reportProblem } from "@/lib/actions/problem-reports";
import {
  PROBLEM_DESCRIPTION_MAX,
  PROBLEM_DESCRIPTION_MIN,
  PROBLEM_PHOTO_MAX_BYTES,
  PROBLEM_PHOTO_TYPES,
  PROBLEM_PHOTOS_BUCKET,
  PROBLEM_PHOTOS_MAX,
  PROBLEM_REASONS,
  type ProblemReason,
} from "@/lib/orders/problem-reports";

type Photo = { file: File; preview: string };

export function ProblemReportForm({ orderId }: { orderId: string }) {
  const t = useTranslations("problemReports");
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ProblemReason | "">("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [pending, setPending] = useState(false);

  const trimmed = description.trim();
  const valid =
    reason !== "" &&
    trimmed.length >= PROBLEM_DESCRIPTION_MIN &&
    trimmed.length <= PROBLEM_DESCRIPTION_MAX;

  function addPhotos(files: FileList | null) {
    if (!files) return;
    const next: Photo[] = [];
    for (const file of Array.from(files)) {
      if (!PROBLEM_PHOTO_TYPES[file.type] || file.size > PROBLEM_PHOTO_MAX_BYTES) {
        toast.error(t("photoInvalid"));
        continue;
      }
      next.push({ file, preview: URL.createObjectURL(file) });
    }
    const room = PROBLEM_PHOTOS_MAX - photos.length;
    if (next.length > room) {
      toast.error(t("tooManyPhotos", { max: PROBLEM_PHOTOS_MAX }));
      next.slice(room).forEach((photo) => URL.revokeObjectURL(photo.preview));
    }
    setPhotos([...photos, ...next.slice(0, Math.max(room, 0))]);
    if (inputRef.current) inputRef.current.value = "";
  }

  function removePhoto(index: number) {
    URL.revokeObjectURL(photos[index].preview);
    setPhotos(photos.filter((_, i) => i !== index));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid) return;
    setPending(true);

    const storage = createClient().storage.from(PROBLEM_PHOTOS_BUCKET);
    const paths: string[] = [];
    for (const photo of photos) {
      const path = `${orderId}/${crypto.randomUUID()}.${PROBLEM_PHOTO_TYPES[photo.file.type]}`;
      const { error } = await storage.upload(path, photo.file, {
        contentType: photo.file.type,
        upsert: false,
      });
      if (error) {
        setPending(false);
        toast.error(t("uploadFailed"));
        return;
      }
      paths.push(path);
    }

    const result = await reportProblem({ orderId, reason, description: trimmed, photoPaths: paths });
    setPending(false);
    if ("error" in result) {
      toast.error(result.error);
      return;
    }
    toast.success(t("submitted"));
    setOpen(false);
    router.refresh();
  }

  if (!open) {
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        <AlertTriangle className="size-4" strokeWidth={1} />
        {t("reportButton")}
      </Button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 rounded-1 border border-sand-line p-4">
      <div className="space-y-1">
        <h3 className="font-semibold text-text-primary">{t("formTitle")}</h3>
        <p className="text-sm text-text-secondary">{t("formDescription")}</p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="problem-reason">{t("reason")}</Label>
        <Select value={reason} onValueChange={(value) => setReason(value as ProblemReason)}>
          <SelectTrigger id="problem-reason">
            <SelectValue placeholder={t("reasonPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {PROBLEM_REASONS.map((value) => (
              <SelectItem key={value} value={value}>
                {t(`reasons.${value}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="problem-description">{t("description")}</Label>
        <Textarea
          id="problem-description"
          rows={4}
          maxLength={PROBLEM_DESCRIPTION_MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <p className="text-xs text-text-secondary">
          {t("descriptionHint", { min: PROBLEM_DESCRIPTION_MIN, max: PROBLEM_DESCRIPTION_MAX })}
        </p>
      </div>

      <div className="space-y-2">
        <Label>{t("photos")}</Label>
        <input
          ref={inputRef}
          type="file"
          accept={Object.keys(PROBLEM_PHOTO_TYPES).join(",")}
          multiple
          className="hidden"
          onChange={(e) => addPhotos(e.target.files)}
        />
        <div className="flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <div key={photo.preview} className="relative">
              <Image
                src={photo.preview}
                alt=""
                width={80}
                height={80}
                unoptimized
                className="size-20 rounded-1 border border-sand-line object-cover"
              />
              <button
                type="button"
                onClick={() => removePhoto(index)}
                aria-label={t("removePhoto")}
                className="absolute -end-2 -top-2 rounded-full bg-destructive p-0.5 text-destructive-foreground"
              >
                <X className="size-4" strokeWidth={1} />
              </button>
            </div>
          ))}
          {photos.length < PROBLEM_PHOTOS_MAX && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex size-20 flex-col items-center justify-center gap-1 rounded-1 border border-dashed border-sand-line text-xs text-text-secondary hover:bg-sand/50"
            >
              <ImagePlus className="size-5" strokeWidth={1} />
              {t("addPhotos")}
            </button>
          )}
        </div>
        <p className="text-xs text-text-secondary">{t("photosHint", { max: PROBLEM_PHOTOS_MAX })}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="destructive" disabled={pending || !valid}>
          {pending && <Loader2 className="size-4 animate-spin" />}
          {t("submit")}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => setOpen(false)}>
          {t("cancel")}
        </Button>
      </div>
    </form>
  );
}

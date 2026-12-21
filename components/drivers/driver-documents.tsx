"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, Circle, Loader2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import { saveDriverDocument } from "@/lib/actions/drivers";
import {
  DRIVER_DOCUMENT_MAX_BYTES,
  DRIVER_DOCUMENTS_BUCKET,
  documentExpires,
  documentTypesFor,
  dubaiToday,
  isDocumentRequired,
  type DriverDocument,
  type DriverDocumentType,
  type OperatorType,
} from "@/lib/drivers/rules";
import { InvalidImageError, prepareListingImage } from "@/lib/images";
import { createClient } from "@/lib/supabase/client";

export function DriverDocuments({
  userId,
  operatorType,
  documents,
}: {
  userId: string;
  operatorType: OperatorType;
  documents: DriverDocument[];
}) {
  return (
    <ul className="divide-y divide-sand-line">
      {documentTypesFor(operatorType).map((type) => {
        const document = documents.find((item) => item.type === type);
        return (
          <DocumentRow
            key={`${type}-${document?.path ?? "empty"}`}
            userId={userId}
            type={type}
            required={isDocumentRequired(type, operatorType)}
            document={document}
          />
        );
      })}
    </ul>
  );
}

function DocumentRow({
  userId,
  type,
  required,
  document,
}: {
  userId: string;
  type: DriverDocumentType;
  required: boolean;
  document?: DriverDocument;
}) {
  const t = useTranslations("drivers.documents");
  const et = useTranslations("drivers.errors");
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [expiresOn, setExpiresOn] = useState(document?.expires_on ?? "");
  const [pending, setPending] = useState(false);
  const expires = documentExpires(type);
  const today = dubaiToday();
  const expired = Boolean(document?.expires_on && document.expires_on < today);

  function chooseFile() {
    if (expires && (!expiresOn || expiresOn < today)) {
      toast.error(et("expiryInvalid"));
      return;
    }
    inputRef.current?.click();
  }

  async function upload(file: File) {
    setPending(true);
    try {
      const isPdf = file.type === "application/pdf";
      const body = isPdf ? file : await prepareListingImage(file);
      if (body.size > DRIVER_DOCUMENT_MAX_BYTES) {
        toast.error(t("tooLarge"));
        return;
      }
      const fileName = `${crypto.randomUUID()}.${isPdf ? "pdf" : "jpg"}`;
      const { error } = await createClient()
        .storage.from(DRIVER_DOCUMENTS_BUCKET)
        .upload(`${userId}/${fileName}`, body, { contentType: body.type, upsert: false });
      if (error) {
        toast.error(t("uploadFailed"));
        return;
      }
      const result = await saveDriverDocument({ type, fileName, expiresOn: expires ? expiresOn : null });
      if ("error" in result) {
        toast.error(et(result.error));
        return;
      }
      toast.success(t("uploaded"));
      router.refresh();
    } catch (err) {
      toast.error(err instanceof InvalidImageError ? t("unreadable") : t("uploadFailed"));
    } finally {
      setPending(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 gap-3">
        {document && !expired ? (
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-primary-main" strokeWidth={1} />
        ) : (
          <Circle className="mt-0.5 size-5 shrink-0 text-text-secondary" strokeWidth={1} />
        )}
        <div className="min-w-0">
          <p className="font-medium text-text-primary">
            {t(`types.${type}`)}
            {!required && <span className="font-normal text-text-secondary"> · {t("optional")}</span>}
          </p>
          <p className="text-sm text-text-secondary">{t(`hints.${type}`)}</p>
          {expired && <p className="text-sm text-destructive">{t("expired")}</p>}
          {document?.url && (
            <a
              href={document.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-primary-main hover:underline"
            >
              {t("view")}
            </a>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-end gap-2 ps-8 sm:ps-0">
        {expires && (
          <div className="space-y-1">
            <Label htmlFor={`expiry-${type}`} className="text-xs text-text-secondary">
              {t("expiresOn")}
            </Label>
            <Input
              id={`expiry-${type}`}
              type="date"
              min={today}
              value={expiresOn}
              onChange={(event) => setExpiresOn(event.target.value)}
              className="w-40 bg-others-white"
            />
          </div>
        )}
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,application/pdf"
          className="hidden"
          aria-label={t(`types.${type}`)}
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) upload(file);
          }}
        />
        <Button type="button" variant="outline" disabled={pending} onClick={chooseFile}>
          {pending ? <Loader2 className="animate-spin" strokeWidth={1} /> : <Upload strokeWidth={1} />}
          {document ? t("replace") : t("upload")}
        </Button>
      </div>
    </li>
  );
}

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { useRouter } from "@/i18n/navigation";
import {
  acceptDriverAgreement,
  reopenDriverApplication,
  submitDriverApplication,
} from "@/lib/actions/drivers";

function useDriverAction() {
  const et = useTranslations("drivers.errors");
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run(action: typeof submitDriverApplication, message: string) {
    setPending(true);
    try {
      const result = await action();
      if ("error" in result) {
        toast.error(et(result.error));
        return;
      }
      toast.success(message);
      router.refresh();
    } catch {
      toast.error(et("generic"));
    } finally {
      setPending(false);
    }
  }

  return { pending, run };
}

export function SubmitApplicationButton({ disabled }: { disabled: boolean }) {
  const t = useTranslations("drivers.apply");
  const { pending, run } = useDriverAction();
  return (
    <Button
      size="lg"
      disabled={disabled || pending}
      onClick={() => run(submitDriverApplication, t("submitted"))}
    >
      {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
      {t("submit")}
    </Button>
  );
}

export function ReopenApplicationButton({ approved }: { approved: boolean }) {
  const t = useTranslations("drivers.apply");
  const { pending, run } = useDriverAction();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() => {
        if (window.confirm(t(approved ? "reopenApprovedConfirm" : "reopenConfirm"))) {
          run(reopenDriverApplication, t("reopened"));
        }
      }}
    >
      {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
      {t("reopen")}
    </Button>
  );
}

export function AcceptAgreementForm({ version, url }: { version: string; url: string }) {
  const t = useTranslations("drivers.apply");
  const { pending, run } = useDriverAction();
  const [checked, setChecked] = useState(false);
  return (
    <div className="space-y-4">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm font-medium text-primary-main hover:underline"
      >
        {t("readAgreement")}
      </a>
      <div className="flex items-start gap-2">
        <Checkbox
          id="driver-agreement"
          checked={checked}
          onCheckedChange={(value) => setChecked(value === true)}
        />
        <Label htmlFor="driver-agreement" className="font-normal leading-snug">
          {t("agreementCheckbox")}
        </Label>
      </div>
      <Button
        disabled={!checked || pending}
        onClick={() => run(() => acceptDriverAgreement(version), t("agreementAccepted"))}
      >
        {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
        {t("acceptAgreement")}
      </Button>
    </div>
  );
}

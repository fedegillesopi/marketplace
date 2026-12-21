"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRouter } from "@/i18n/navigation";
import { saveDriverDetails } from "@/lib/actions/drivers";
import {
  DRIVER_AREAS,
  OPERATOR_TYPES,
  VEHICLE_TYPES,
  WEEK_DAYS,
  type DriverDetailsInput,
  type DriverField,
} from "@/lib/drivers/rules";
import { cn } from "@/lib/utils";

type TextField =
  | "full_name"
  | "phone"
  | "company_name"
  | "trade_licence_number"
  | "company_contact"
  | "vehicle_plate"
  | "available_from"
  | "available_to"
  | "iban"
  | "trn";

export function DriverDetailsForm({
  initial,
  isNew,
}: {
  initial: DriverDetailsInput;
  isNew: boolean;
}) {
  const t = useTranslations("drivers.form");
  const et = useTranslations("drivers.errors");
  const at = useTranslations("delivery.areas");
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [invalidField, setInvalidField] = useState<DriverField | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function set<K extends DriverField>(field: K, value: DriverDetailsInput[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    if (invalidField === field) setInvalidField(null);
  }

  function toggle<T extends string>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setInvalidField(null);
    try {
      const result = await saveDriverDetails(values);
      if ("error" in result) {
        setInvalidField(result.field ?? null);
        setError(result.field ? t(`invalid.${result.field}`) : et(result.error));
        return;
      }
      toast.success(t("saved"));
      router.refresh();
    } catch {
      setError(et("generic"));
    } finally {
      setPending(false);
    }
  }

  const textField = (
    field: TextField,
    options: { type?: string; ltr?: boolean; hint?: string; required?: boolean; placeholder?: string } = {},
  ) => (
    <div className="space-y-2">
      <Label htmlFor={`driver-${field}`}>{t(field)}</Label>
      <Input
        id={`driver-${field}`}
        type={options.type ?? "text"}
        dir={options.ltr ? "ltr" : undefined}
        placeholder={options.placeholder}
        required={options.required ?? true}
        value={values[field]}
        aria-invalid={invalidField === field}
        onChange={(event) => set(field, event.target.value)}
        className={cn("bg-others-white", invalidField === field && "border-destructive")}
      />
      {options.hint && <p className="text-xs text-text-secondary">{options.hint}</p>}
    </div>
  );

  const chip = (selected: boolean) =>
    cn(
      "rounded-full border px-3 py-1.5 text-sm transition-colors",
      selected
        ? "border-primary-main bg-primary-main text-cream"
        : "border-sand-line bg-others-white text-text-primary hover:bg-sand/50",
    );

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-4 font-semibold text-text-primary">{t("aboutYou")}</legend>
        {textField("full_name", { hint: t("fullNameHint") })}
        {textField("phone", { type: "tel", ltr: true, placeholder: "+971 50 123 4567" })}
        <div className="space-y-2 sm:col-span-2">
          <Label>{t("operator_type")}</Label>
          <div className="flex flex-wrap gap-2">
            {OPERATOR_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                aria-pressed={values.operator_type === type}
                onClick={() => set("operator_type", type)}
                className={chip(values.operator_type === type)}
              >
                {t(`operatorTypes.${type}`)}
              </button>
            ))}
          </div>
        </div>
        {values.operator_type === "company" && (
          <>
            {textField("company_name")}
            {textField("trade_licence_number", { ltr: true })}
            {textField("company_contact")}
          </>
        )}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-4 font-semibold text-text-primary">{t("vehicle")}</legend>
        <div className="space-y-2">
          <Label htmlFor="driver-vehicle_type">{t("vehicle_type")}</Label>
          <Select
            value={values.vehicle_type}
            onValueChange={(value) => set("vehicle_type", value as DriverDetailsInput["vehicle_type"])}
          >
            <SelectTrigger id="driver-vehicle_type" className="bg-others-white">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {VEHICLE_TYPES.map((type) => (
                <SelectItem key={type} value={type}>
                  {t(`vehicleTypes.${type}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {textField("vehicle_plate", { ltr: true, placeholder: "Dubai A 12345" })}
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-4 font-semibold text-text-primary">{t("availability")}</legend>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label>{t("areas")}</Label>
            <button
              type="button"
              className="text-sm text-primary-main hover:underline"
              onClick={() =>
                set("areas", values.areas.length === DRIVER_AREAS.length ? [] : [...DRIVER_AREAS])
              }
            >
              {values.areas.length === DRIVER_AREAS.length ? t("clearAreas") : t("allAreas")}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {DRIVER_AREAS.map((area) => (
              <button
                key={area}
                type="button"
                aria-pressed={values.areas.includes(area)}
                onClick={() => set("areas", toggle(values.areas, area))}
                className={chip(values.areas.includes(area))}
              >
                {at(area)}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <Label>{t("days")}</Label>
          <div className="flex flex-wrap gap-2">
            {WEEK_DAYS.map((day) => (
              <button
                key={day}
                type="button"
                aria-pressed={values.days.includes(day)}
                onClick={() => set("days", toggle(values.days, day))}
                className={chip(values.days.includes(day))}
              >
                {t(`weekDays.${day}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {textField("available_from", { type: "time", ltr: true })}
          {textField("available_to", { type: "time", ltr: true })}
        </div>
        {(["accepts_same_day", "uses_helpers"] as const).map((field) => (
          <div key={field} className="flex items-center gap-2">
            <Checkbox
              id={`driver-${field}`}
              checked={values[field]}
              onCheckedChange={(checked) => set(field, checked === true)}
            />
            <Label htmlFor={`driver-${field}`} className="font-normal">
              {t(field)}
            </Label>
          </div>
        ))}
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-4 font-semibold text-text-primary">{t("payment")}</legend>
        {textField("iban", { ltr: true, hint: t("ibanHint"), placeholder: "AE.." })}
        {textField("trn", { ltr: true, required: false, hint: t("trnHint") })}
      </fieldset>

      {error && (
        <p role="alert" className="rounded-1 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button type="submit" variant={isNew ? "default" : "outline"} disabled={pending}>
        {pending && <Loader2 className="animate-spin" strokeWidth={1} />}
        {isNew ? t("saveAndContinue") : t("save")}
      </Button>
    </form>
  );
}

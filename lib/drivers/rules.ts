import { z } from "zod/v4";
import { DUBAI_AREAS } from "@/lib/marketplace";

export const DRIVER_STATUSES = ["draft", "applied", "approved", "rejected", "paused", "removed"] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];

export const EDITABLE_DRIVER_STATUSES: readonly DriverStatus[] = ["draft", "rejected"];
export const REOPENABLE_DRIVER_STATUSES: readonly DriverStatus[] = ["applied", "approved"];

export const DRIVER_REVIEW_TRANSITIONS: Record<DriverStatus, readonly DriverStatus[]> = {
  draft: [],
  applied: ["approved", "rejected"],
  approved: ["paused", "removed"],
  rejected: [],
  paused: ["approved", "removed"],
  removed: [],
};

export const VEHICLE_TYPES = ["motorbike", "car", "van", "pickup", "truck"] as const;
export const WEEK_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export const DRIVER_AREAS = DUBAI_AREAS.filter((area) => area !== "other");

export const DRIVER_DOCUMENTS_BUCKET = "driver-documents";
export const DRIVER_DOCUMENT_MAX_BYTES = 5 * 1024 * 1024;
export const DOCUMENT_EXPIRY_WARNING_DAYS = 30;

export const DRIVER_AGREEMENT: { version: string; url: string } | null = null as {
  version: string;
  url: string;
} | null;

export const DRIVER_DOCUMENT_TYPES = [
  "selfie",
  "emirates_id_front",
  "emirates_id_back",
  "driving_licence",
  "vehicle_registration",
  "vehicle_insurance",
  "vehicle_photo_outside",
  "vehicle_photo_cargo",
  "trade_licence",
  "goods_insurance",
  "transport_permit",
] as const;
export type DriverDocumentType = (typeof DRIVER_DOCUMENT_TYPES)[number];

const EXPIRING: readonly DriverDocumentType[] = [
  "emirates_id_front",
  "driving_licence",
  "vehicle_registration",
  "vehicle_insurance",
  "trade_licence",
  "goods_insurance",
  "transport_permit",
];
const OPTIONAL: readonly DriverDocumentType[] = ["goods_insurance", "transport_permit"];

export const documentExpires = (type: DriverDocumentType) => EXPIRING.includes(type);

export function isDocumentRequired(type: DriverDocumentType, operatorType: OperatorType) {
  if (type === "trade_licence") return operatorType === "company";
  return !OPTIONAL.includes(type);
}

export function documentTypesFor(operatorType: OperatorType) {
  return DRIVER_DOCUMENT_TYPES.filter((type) => type !== "trade_licence" || operatorType === "company");
}

export function dubaiToday(offsetDays = 0): string {
  return new Date(Date.now() + 4 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

type StoredDocument = { type: DriverDocumentType; expires_on: string | null };

export function documentProblems(documents: StoredDocument[], operatorType: OperatorType) {
  const byType = new Map(documents.map((document) => [document.type, document]));
  const types = documentTypesFor(operatorType);
  const today = dubaiToday();
  return {
    missing: types.filter((type) => isDocumentRequired(type, operatorType) && !byType.has(type)),
    expired: types.filter((type) => {
      const expiresOn = byType.get(type)?.expires_on;
      return Boolean(expiresOn && expiresOn < today);
    }),
  };
}

export function isValidUaeIban(iban: string): boolean {
  if (!/^AE\d{21}$/.test(iban)) return false;
  const digits = `${iban.slice(4)}1014${iban.slice(2, 4)}`;
  let remainder = 0;
  for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
  return remainder === 1;
}

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);

export const OPERATOR_TYPES = ["individual", "company"] as const;
export type OperatorType = (typeof OPERATOR_TYPES)[number];

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const driverDetailsSchema = z
  .object({
    full_name: z.string().trim().min(2).max(120),
    phone: z
      .string()
      .transform((value) => value.replace(/[\s()-]/g, ""))
      .pipe(z.string().regex(/^\+?\d{7,15}$/)),
    operator_type: z.enum(OPERATOR_TYPES),
    company_name: optionalText(160),
    trade_licence_number: optionalText(60),
    company_contact: optionalText(120),
    vehicle_type: z.enum(VEHICLE_TYPES),
    vehicle_plate: z.string().trim().min(1).max(20),
    areas: z.array(z.enum(DUBAI_AREAS)).min(1).max(40),
    days: z.array(z.enum(WEEK_DAYS)).min(1).max(7),
    available_from: time,
    available_to: time,
    accepts_same_day: z.boolean(),
    uses_helpers: z.boolean(),
    iban: z
      .string()
      .transform((value) => value.replace(/\s/g, "").toUpperCase())
      .refine(isValidUaeIban),
    trn: z
      .string()
      .transform((value) => value.replace(/\s/g, "") || null)
      .refine((value) => value === null || /^\d{15}$/.test(value)),
  })
  .refine((value) => value.available_to > value.available_from, { path: ["available_to"] })
  .refine((value) => value.operator_type === "individual" || Boolean(value.company_name), {
    path: ["company_name"],
  })
  .refine((value) => value.operator_type === "individual" || Boolean(value.trade_licence_number), {
    path: ["trade_licence_number"],
  })
  .refine((value) => value.operator_type === "individual" || Boolean(value.company_contact), {
    path: ["company_contact"],
  });

export type DriverDetailsInput = z.input<typeof driverDetailsSchema>;
export type DriverField = keyof DriverDetailsInput;

export type Driver = z.output<typeof driverDetailsSchema> & {
  user_id: string;
  status: DriverStatus;
  review_note: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  created_at: string;
};

export type DriverDocument = {
  id: string;
  type: DriverDocumentType;
  path: string;
  expires_on: string | null;
  url?: string;
};

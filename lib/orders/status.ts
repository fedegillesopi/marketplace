export const ORDER_STATUSES = [
  "awaiting_payment",
  "paid",
  "awaiting_pickup",
  "picked_up",
  "out_for_delivery",
  "delivered",
  "completed",
  "payment_failed",
  "cancelled",
  "delivery_failed",
  "disputed",
  "refunded",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export type OrderActorRole = "buyer" | "seller" | "admin" | "system";

export const ORDER_PROGRESS: OrderStatus[] = [
  "paid",
  "awaiting_pickup",
  "picked_up",
  "out_for_delivery",
  "delivered",
  "completed",
];

export const OPEN_ORDER_STATUSES: OrderStatus[] = [
  "awaiting_payment",
  "paid",
  "awaiting_pickup",
  "picked_up",
  "out_for_delivery",
  "delivered",
  "delivery_failed",
  "disputed",
];

const MANUAL_TRANSITIONS: Partial<Record<OrderStatus, OrderStatus[]>> = {
  paid: ["awaiting_pickup", "delivery_failed"],
  awaiting_pickup: ["picked_up", "delivery_failed"],
  picked_up: ["out_for_delivery", "delivery_failed"],
  out_for_delivery: ["delivered", "delivery_failed"],
  delivery_failed: ["awaiting_pickup", "out_for_delivery"],
  delivered: ["disputed"],
};

export function manualTransitionsFrom(status: OrderStatus): OrderStatus[] {
  return MANUAL_TRANSITIONS[status] ?? [];
}

export const CANCELLABLE_STATUSES: OrderStatus[] = ["paid", "awaiting_pickup"];

export const REFUNDABLE_STATUSES: OrderStatus[] = [
  "paid",
  "awaiting_pickup",
  "picked_up",
  "out_for_delivery",
  "delivered",
  "delivery_failed",
  "disputed",
];

export const RELEASABLE_STATUSES: OrderStatus[] = ["delivered", "disputed"];

export function isCancellable(status: OrderStatus): boolean {
  return CANCELLABLE_STATUSES.includes(status);
}

export function isRefundable(status: OrderStatus): boolean {
  return REFUNDABLE_STATUSES.includes(status);
}

export function isReleasable(status: OrderStatus): boolean {
  return RELEASABLE_STATUSES.includes(status);
}

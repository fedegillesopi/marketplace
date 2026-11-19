import { getFormatter, getTranslations } from "next-intl/server";
import type { OrderEvent } from "@/lib/db/types";

export async function OrderTimeline({
  events,
  showNotes = false,
}: {
  events: OrderEvent[];
  showNotes?: boolean;
}) {
  const t = await getTranslations("orders");
  const format = await getFormatter();

  return (
    <ol className="space-y-3">
      {events.map((event) => (
        <li key={event.id} className="flex gap-3">
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary-main" />
          <div>
            <p className="text-sm font-medium text-text-primary">
              {t(`statuses.${event.to_status}`)}
            </p>
            <p className="text-xs text-text-secondary">
              {format.dateTime(new Date(event.created_at), {
                dateStyle: "medium",
                timeStyle: "short",
              })}
              {showNotes && ` · ${event.actor_role}`}
            </p>
            {showNotes && event.note && (
              <p className="text-sm text-text-secondary">{event.note}</p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

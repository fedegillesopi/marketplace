"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

export function formatTimeLeft(ms: number) {
  const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  const seconds = Math.max(0, Math.floor((ms % 60_000) / 1000));
  return { days, hours, minutes, seconds };
}

export function TimeLeft({
  endsAt,
  onEnd,
}: {
  endsAt: string;
  onEnd?: () => void;
}) {
  const t = useTranslations("auction");
  const [now, setNow] = useState(() => Date.now());
  const remaining = Date.parse(endsAt) - now;

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const ended = remaining <= 0;

  useEffect(() => {
    if (ended) onEnd?.();
  }, [ended, onEnd]);

  if (ended) return <span>{t("ended")}</span>;

  const { days, hours, minutes, seconds } = formatTimeLeft(remaining);
  if (days > 0) return <span>{t("timeLeftDays", { days, hours })}</span>;
  if (hours > 0) return <span>{t("timeLeftHours", { hours, minutes })}</span>;
  return (
    <span className="text-destructive">
      {t("timeLeftMinutes", { minutes, seconds })}
    </span>
  );
}

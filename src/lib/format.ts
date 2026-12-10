export const money = (n: number) => `$${n.toLocaleString("en-US")}`;

export function dateRange(start: string | null, end: string | null) {
  if (!start && !end) return "Dates flexible";
  const f = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  if (start && end) return `${f(start)} – ${f(end)}`;
  return f((start ?? end)!);
}

export function timeLeft(ms: number) {
  if (ms <= 0) return "closing…";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${sec.toString().padStart(2, "0")}s`;
}

export function deadlineLabel(iso: string) {
  return new Date(iso).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" });
}

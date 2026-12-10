import { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { timeLeft } from "@/lib/format";

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function Countdown({ deadline, onExpire }: { deadline: string; onExpire?: () => void }) {
  const now = useNow();
  const ms = now === null ? null : new Date(deadline).getTime() - now;
  const expired = ms !== null && ms <= 0;
  useEffect(() => {
    if (expired) onExpire?.();
  }, [expired, onExpire]);
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
      <Clock className="size-4" />
      {ms === null ? "…" : timeLeft(ms)}
    </span>
  );
}

export function VoteProgress({ voted, expected }: { voted: number; expected: number }) {
  const pct = Math.min(100, Math.round((voted / Math.max(1, expected)) * 100));
  return (
    <div>
      <div className="flex justify-between text-sm font-semibold">
        <span>
          {voted} of {expected} voted
        </span>
        <span className="text-muted-foreground">{pct}%</span>
      </div>
      <div className="mt-1.5 h-3 overflow-hidden rounded-full border-2 border-ink bg-card">
        <div className="h-full bg-approve transition-all duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Loader2, Minus, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Logo } from "@/components/shortlist/Logo";
import { createTrip } from "@/lib/trips.functions";
import { DEFAULT_DEADLINE_HOURS } from "@/lib/voting";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/new")({
  head: () => ({
    meta: [
      { title: "Plan a trip — Shortlist" },
      { name: "description", content: "Tell Shortlist the vibe, dates and budget. AI drafts options your group can vote on." },
      { property: "og:title", content: "Plan a trip — Shortlist" },
      { property: "og:description", content: "Set the vibe, dates and budget; get 3–5 options to vote on." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewTrip,
});

const DEADLINES = [12, 24, 48, 72];

function NewTrip() {
  const navigate = useNavigate();
  const create = useServerFn(createTrip);
  const [busy, setBusy] = useState(false);
  const [groupSize, setGroupSize] = useState(6);
  const [deadline, setDeadline] = useState(DEFAULT_DEADLINE_HOURS);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "").trim();
    const budget = Number(s("budget"));
    if (!Number.isFinite(budget) || budget < 50) {
      toast.error("Enter a budget per person of at least $50.");
      return;
    }
    setBusy(true);
    const res = await create({
      data: {
        organizerName: s("organizerName"),
        title: s("title"),
        occasion: s("occasion"),
        dateStart: s("dateStart") || null,
        dateEnd: s("dateEnd") || null,
        groupSize,
        homeCities: s("homeCities"),
        budgetPerPerson: Math.round(budget),
        hardNos: s("hardNos"),
        deadlineHours: deadline,
      },
    });
    if (!res.ok) {
      setBusy(false);
      toast.error(res.error);
      return;
    }
    navigate({ to: "/t/$code", params: { code: res.data.code } });
  }

  return (
    <main className="mx-auto min-h-screen max-w-md px-5 pb-28 pt-5">
      <Logo />
      <h1 className="mt-6 text-3xl font-extrabold">Plan a trip</h1>
      <p className="mt-1 text-muted-foreground">Takes a minute. AI drafts the options; your group picks.</p>

      <form onSubmit={onSubmit} className="mt-6 space-y-5">
        <Field label="Your name" hint="Shown to the group as the organizer.">
          <Input name="organizerName" required maxLength={40} placeholder="Maya" className="h-12 text-base" />
        </Field>
        <Field label="Trip name">
          <Input name="title" required maxLength={80} placeholder="Jess's bachelorette" className="h-12 text-base" />
        </Field>
        <Field label="Occasion & vibe" hint="What's it for, what should it feel like?">
          <Textarea
            name="occasion"
            required
            minLength={3}
            maxLength={400}
            rows={3}
            placeholder="Bachelorette weekend: dancing, great food, one fancy dinner, nothing too exhausting."
            className="text-base"
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">
            <Input type="date" name="dateStart" className="h-12 text-base" />
          </Field>
          <Field label="To">
            <Input type="date" name="dateEnd" className="h-12 text-base" />
          </Field>
        </div>
        <Field label="Group size">
          <div className="flex items-center gap-3">
            <Button type="button" variant="chunky" size="icon" aria-label="Fewer people" onClick={() => setGroupSize((n) => Math.max(2, n - 1))}>
              <Minus />
            </Button>
            <span className="w-12 text-center font-display text-3xl font-extrabold tabular-nums">{groupSize}</span>
            <Button type="button" variant="chunky" size="icon" aria-label="More people" onClick={() => setGroupSize((n) => Math.min(40, n + 1))}>
              <Plus />
            </Button>
            <span className="text-sm text-muted-foreground">people incl. you</span>
          </div>
        </Field>
        <Field label="Home cities" hint="Where everyone's coming from.">
          <Input name="homeCities" maxLength={200} placeholder="New York, Boston, Philadelphia" className="h-12 text-base" />
        </Field>
        <Field label="Budget per person (all-in)">
          <div className="relative">
            <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-semibold text-muted-foreground">$</span>
            <Input name="budget" type="number" inputMode="numeric" required min={50} placeholder="900" className="h-12 pl-8 text-base" />
          </div>
        </Field>
        <Field label="Hard no's" hint="Anything that's a dealbreaker for anyone.">
          <Textarea name="hardNos" maxLength={400} rows={2} placeholder="No camping. No red-eyes." className="text-base" />
        </Field>
        <Field label="Voting window" hint="The round closes at the deadline or when everyone's voted.">
          <div className="grid grid-cols-4 gap-2">
            {DEADLINES.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setDeadline(h)}
                className={cn(
                  "press h-12 rounded-xl border-2 border-ink font-bold",
                  deadline === h ? "bg-ink text-paper" : "bg-card shadow-hard-sm",
                )}
              >
                {h}h
              </button>
            ))}
          </div>
        </Field>

        <div className="fixed inset-x-0 bottom-0 border-t-2 border-ink bg-background/95 px-5 py-3 backdrop-blur">
          <div className="mx-auto max-w-md">
            <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />}
              {busy ? "Drafting your options…" : "Draft options with AI"}
            </Button>
          </div>
        </div>
      </form>
    </main>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-bold">{label}</Label>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

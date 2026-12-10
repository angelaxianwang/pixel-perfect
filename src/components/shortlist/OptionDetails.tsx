import { Plane, Sparkles, TriangleAlert, Users } from "lucide-react";
import type { OptionView } from "@/lib/trip-types";
import { money } from "@/lib/format";
import { cn } from "@/lib/utils";

export function KindChip({ kind, className }: { kind: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border-2 border-ink bg-accent px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide",
        className,
      )}
    >
      {kind}
    </span>
  );
}

export function Price({ value, size = "md" }: { value: number; size?: "md" | "lg" }) {
  return (
    <div className="text-right leading-none">
      <div className={cn("font-display font-extrabold", size === "lg" ? "text-4xl" : "text-2xl")}>~{money(value)}</div>
      <div className="mt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">est. / person</div>
    </div>
  );
}

export function OptionDetails({ option }: { option: OptionView }) {
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <KindChip kind={option.kind} />
          <h3 className="mt-2 text-xl font-bold leading-tight">{option.name}</h3>
        </div>
        <Price value={option.costPerPerson} />
      </div>
      <p className="mt-2 text-[15px] leading-snug">{option.pitch}</p>
      {option.changeNote && (
        <div className="mt-3 flex gap-2 rounded-xl bg-secondary px-3 py-2 text-sm text-secondary-foreground">
          <Sparkles className="mt-0.5 size-4 shrink-0" />
          <span>
            {option.basedOnName ? <b>From {option.basedOnName}: </b> : <b>New: </b>}
            {option.changeNote}
          </span>
        </div>
      )}
      <dl className="mt-3 space-y-2 text-sm">
        <Row icon={<span className="text-xs font-bold">$</span>} label="Includes" value={option.costIncludes} />
        <Row icon={<Plane className="size-3.5" />} label="Travel" value={option.travelEffort} />
        <Row icon={<Users className="size-3.5" />} label="Best for" value={option.bestFor} />
        <Row icon={<TriangleAlert className="size-3.5" />} label="Watch out" value={option.watchOutFor} />
      </dl>
    </>
  );
}

function Row({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex gap-2.5">
      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-muted">{icon}</span>
      <div>
        <dt className="inline font-semibold">{label}: </dt>
        <dd className="inline text-muted-foreground">{value}</dd>
      </div>
    </div>
  );
}

export function EstimateNote() {
  return (
    <p className="text-xs text-muted-foreground">
      All prices are rough AI estimates, not live quotes. Shortlist has no live pricing or booking links.
    </p>
  );
}

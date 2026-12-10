import type { OptionView } from "@/lib/trip-types";
import { money } from "@/lib/format";

const rows: { label: string; get: (o: OptionView) => string }[] = [
  { label: "Est. cost / person", get: (o) => `~${money(o.costPerPerson)}` },
  { label: "Includes", get: (o) => o.costIncludes },
  { label: "Travel", get: (o) => o.travelEffort },
  { label: "Best for", get: (o) => o.bestFor },
  { label: "Watch out", get: (o) => o.watchOutFor },
];

export function CompareTable({ options }: { options: OptionView[] }) {
  return (
    <div className="sticker overflow-hidden rounded-2xl">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-left text-sm">
          <thead>
            <tr className="bg-muted">
              <th className="sticky left-0 z-10 w-28 bg-muted p-3 text-xs font-bold uppercase tracking-wide text-muted-foreground" />
              {options.map((o) => (
                <th key={o.id} className="min-w-40 p-3 align-bottom font-display text-base font-bold leading-tight">
                  {o.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-t border-border">
                <th className="sticky left-0 z-10 bg-card p-3 align-top text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  {r.label}
                </th>
                {options.map((o) => (
                  <td key={o.id} className="p-3 align-top leading-snug">
                    {r.get(o)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

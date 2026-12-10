import { generateMessage, GatewayError } from "@lovable.dev/ai-gateway";
import { z } from "zod";

const MODEL = "anthropic/claude-sonnet-5" as const;

const SYSTEM_BASE = `You are Shortlist, a neutral trip-planning assistant for a group of friends.
Rules you always follow:
- Be neutral and honest. Never favor an option for commission or sponsorship. Never pick for the group; the group decides by voting.
- You have NO live pricing, availability or booking data. All costs are rough estimates in USD per person, all-in. Never claim a price is current.
- Never include URLs, links, phone numbers, or specific business names you are not sure exist.
- Keep every field short and scannable on a phone: pitches under 110 characters, other fields under 90 characters.
- Respect the group's hard no's and budget strictly.`;

export class AiError extends Error {}

async function callTool<T>(args: {
  system: string;
  user: string;
  toolName: string;
  toolDescription: string;
  inputSchema: Record<string, unknown>;
  parse: z.ZodType<T>;
  maxTokens?: number;
}): Promise<T> {
  try {
    const res = await generateMessage({
      model: MODEL,
      max_tokens: args.maxTokens ?? 2500,
      system: `${SYSTEM_BASE}\n\n${args.system}`,
      messages: [{ role: "user", content: args.user }],
      tools: [{ name: args.toolName, description: args.toolDescription, input_schema: args.inputSchema }],
      tool_choice: { type: "tool", name: args.toolName },
    });
    const block = res.content.find((b) => b.type === "tool_use");
    if (!block || block.type !== "tool_use") throw new AiError("The AI didn't return structured output.");
    const parsed = args.parse.safeParse(block.input);
    if (!parsed.success) {
      console.error("AI output failed validation", parsed.error.issues);
      throw new AiError("The AI returned options in an unexpected shape. Please try again.");
    }
    return parsed.data;
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (err instanceof GatewayError) {
      console.error("AI gateway error", err.code, err.httpStatus);
      if (err.httpStatus === 402) throw new AiError("AI credits have run out for this workspace.");
      if (err.httpStatus === 429) throw new AiError("The AI is busy right now. Try again in a minute.");
      throw new AiError("The AI couldn't respond. Please try again.");
    }
    throw err;
  }
}

// ---------- Schemas ----------

const optionFields = {
  kind: { type: "string", description: "Short label like 'Splurge', 'Value pick', 'Wildcard', 'Crowd-pleaser'" },
  name: { type: "string", description: "Destination + theme, e.g. 'New Orleans Jazz & Brunch'" },
  pitch: { type: "string", description: "One-line pitch" },
  costPerPerson: { type: "integer", description: "Estimated all-in USD per person" },
  costIncludes: { type: "string", description: "What the estimate includes" },
  travelEffort: { type: "string", description: "e.g. '~2h direct flight' or '5h drive'" },
  bestFor: { type: "string" },
  watchOutFor: { type: "string" },
} as const;

const OptionZ = z.object({
  kind: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  pitch: z.string().min(1).max(200),
  costPerPerson: z.number().int().positive(),
  costIncludes: z.string().max(200),
  travelEffort: z.string().max(120),
  bestFor: z.string().max(120),
  watchOutFor: z.string().max(160),
});
export type AiOption = z.infer<typeof OptionZ>;

const RefinedOptionZ = OptionZ.extend({
  basedOn: z.string().nullable(),
  changeNote: z.string().min(1).max(200),
});
export type AiRefinedOption = z.infer<typeof RefinedOptionZ>;

export interface TripBrief {
  title: string;
  occasion: string;
  dateStart: string | null;
  dateEnd: string | null;
  groupSize: number;
  homeCities: string;
  budgetPerPerson: number;
  hardNos: string;
}

function briefText(t: TripBrief) {
  return [
    `Trip: ${t.title}`,
    `Occasion / vibe: ${t.occasion}`,
    `Dates: ${t.dateStart ?? "flexible"} to ${t.dateEnd ?? "flexible"}`,
    `Group size: ${t.groupSize}`,
    `Home cities: ${t.homeCities || "not given"}`,
    `Budget per person (all-in, USD): ${t.budgetPerPerson}`,
    `Hard no's: ${t.hardNos || "none"}`,
  ].join("\n");
}

// ---------- Calls ----------

export async function generateOptions(trip: TripBrief): Promise<AiOption[]> {
  const out = await callTool({
    system:
      "Generate 4 meaningfully different trip options (minimum 3, maximum 5). Make them genuinely distinct: e.g. one splurge near the top of the budget, one value pick well under it, one wildcard, one crowd-pleaser. Every option must fit the budget and avoid all hard no's.",
    user: briefText(trip),
    toolName: "propose_options",
    toolDescription: "Return the trip options for the group to vote on.",
    inputSchema: {
      type: "object",
      properties: {
        options: {
          type: "array",
          minItems: 3,
          maxItems: 5,
          items: { type: "object", properties: optionFields, required: Object.keys(optionFields) },
        },
      },
      required: ["options"],
    },
    parse: z.object({ options: z.array(OptionZ).min(3).max(5) }),
  });
  return out.options;
}

export interface RoundDigest {
  options: {
    name: string;
    costPerPerson: number;
    score: number;
    approvals: number;
    stars: number;
    vetoed: boolean;
    vetoReasons: string[];
    comments: string[];
  }[];
  votedCount: number;
  expectedCount: number;
}

function digestText(d: RoundDigest, names?: Map<string, string>) {
  return d.options
    .map(
      (o) =>
        `- ${o.name} ($${o.costPerPerson} est.): score ${o.score} (${o.approvals} in, ${o.stars} favorite)` +
        (o.vetoed ? `; VETOED: ${o.vetoReasons.join(" | ")}` : "") +
        (o.comments.length ? `\n  Comments: ${o.comments.join(" | ")}` : ""),
    )
    .join("\n");
}

export async function refineOptions(trip: TripBrief, digest: RoundDigest, eliminatedNames: string[]) {
  return callTool({
    system:
      "Run a refinement round. Drop every vetoed option entirely. Use the comments to propose 2-3 new or adjusted options (you may keep a strong option with tweaks). For each option say what it is based on (exact previous option name, or null if new) and a short changeNote that states what changed and why, citing the group's feedback. Also write a 1-2 sentence changeSummary of the whole round's changes. Stay neutral: do not recommend a winner.",
    user: `${briefText(trip)}\n\nPrevious round results:\n${digestText(digest)}\n\nEliminated (never propose again): ${eliminatedNames.join(", ") || "none"}`,
    toolName: "refine_options",
    toolDescription: "Return the refined options and what changed.",
    inputSchema: {
      type: "object",
      properties: {
        changeSummary: { type: "string" },
        options: {
          type: "array",
          minItems: 2,
          maxItems: 3,
          items: {
            type: "object",
            properties: {
              ...optionFields,
              basedOn: { type: ["string", "null"], description: "Exact previous option name, or null" },
              changeNote: { type: "string", description: "What changed and why" },
            },
            required: [...Object.keys(optionFields), "basedOn", "changeNote"],
          },
        },
      },
      required: ["changeSummary", "options"],
    },
    parse: z.object({ changeSummary: z.string().min(1).max(400), options: z.array(RefinedOptionZ).min(2).max(3) }),
  });
}

export async function summarizeRound(trip: TripBrief, digest: RoundDigest, commentsByName: string[]) {
  const out = await callTool({
    system:
      "Write a short, neutral summary of the round results for a group chat, 2-3 sentences, max 320 characters. Mention who loved what and any vetoes with their reason, using people's names. Example tone: '4 love Option B; Sam vetoed it over the 6-hour drive.' Do not recommend or pick a winner beyond stating the ranking.",
    user: `${briefText(trip)}\n\nVoted: ${digest.votedCount} of ${digest.expectedCount}\n\nResults (ranked):\n${digestText(digest)}\n\nComments and vetoes with names:\n${commentsByName.join("\n") || "none"}`,
    toolName: "round_summary",
    toolDescription: "Return the neutral round summary.",
    inputSchema: { type: "object", properties: { summary: { type: "string" } }, required: ["summary"] },
    parse: z.object({ summary: z.string().min(1).max(600) }),
    maxTokens: 600,
  });
  return out.summary;
}

export interface ChecklistItem {
  task: string;
  detail: string;
}

export async function bookingChecklist(trip: TripBrief, option: AiOption): Promise<ChecklistItem[]> {
  const out = await callTool({
    system:
      "Write a practical booking checklist (6-9 items) for the group's final pick, in the order they should be done. Each item: a short task and a one-line detail. No links, no specific vendors you are unsure of. Remind them prices are estimates to confirm when booking.",
    user: `${briefText(trip)}\n\nFinal pick: ${option.name}: ${option.pitch}\nEstimate: $${option.costPerPerson}/person incl. ${option.costIncludes}\nTravel: ${option.travelEffort}`,
    toolName: "booking_checklist",
    toolDescription: "Return the booking checklist.",
    inputSchema: {
      type: "object",
      properties: {
        items: {
          type: "array",
          minItems: 4,
          maxItems: 10,
          items: {
            type: "object",
            properties: { task: { type: "string" }, detail: { type: "string" } },
            required: ["task", "detail"],
          },
        },
      },
      required: ["items"],
    },
    parse: z.object({ items: z.array(z.object({ task: z.string().max(100), detail: z.string().max(200) })).min(3).max(10) }),
    maxTokens: 1200,
  });
  return out.items;
}

export function fallbackChecklist(option: { name: string; costIncludes: string }): ChecklistItem[] {
  return [
    { task: "Confirm who's in", detail: "Get a firm yes from everyone before anyone pays." },
    { task: "Pick a booking lead", detail: "One person books shared costs; others pay them back." },
    { task: "Book travel", detail: `Compare flights or transport for ${option.name}; prices here are estimates.` },
    { task: "Book the stay", detail: "Reserve lodging with a flexible cancellation policy if possible." },
    { task: "Reserve key activities", detail: `Lock in what's included: ${option.costIncludes}.` },
    { task: "Split costs", detail: "Share the real totals and collect money from the group." },
    { task: "Share the plan", detail: "Post times, addresses and confirmations in the group chat." },
  ];
}

// Pure voting rules for Shortlist. Shared by server (enforcement) and UI (display).

export const APPROVAL_POINTS = 1;
export const STAR_POINTS = 2;
export const VETOES_PER_TRIP = 1;
export const COMMENT_MAX = 140;
export const DEFAULT_DEADLINE_HOURS = 24;
export const MIN_VETO_REASON = 3;

export interface BallotLike {
  memberId: string;
  approvals: string[];
  starOptionId: string;
  vetoOptionId: string | null;
  vetoReason: string | null;
}

export interface OptionLike {
  id: string;
  name: string;
  costPerPerson: number;
}

export interface RankedOption<O extends OptionLike = OptionLike> {
  option: O;
  approvals: number;
  stars: number;
  score: number;
  vetoes: { memberId: string; reason: string }[];
  rank: number;
  /** True when still tied with a neighbour after vetoes and cost: organizer decides. */
  organizerDecides: boolean;
}

/** Score = approvals (1 pt each) + star (2 pts). */
export function scoreOption(optionId: string, ballots: BallotLike[]) {
  let approvals = 0;
  let stars = 0;
  for (const b of ballots) {
    if (b.approvals.includes(optionId)) approvals++;
    if (b.starOptionId === optionId) stars++;
  }
  return { approvals, stars, score: approvals * APPROVAL_POINTS + stars * STAR_POINTS };
}

/** Tie-break order: score desc, then fewer vetoes, then lower cost per person, then organizer decides. */
export function rankOptions<O extends OptionLike>(options: O[], ballots: BallotLike[]): RankedOption<O>[] {
  const rows = options.map((option) => {
    const s = scoreOption(option.id, ballots);
    const vetoes = ballots
      .filter((b) => b.vetoOptionId === option.id)
      .map((b) => ({ memberId: b.memberId, reason: b.vetoReason ?? "" }));
    return { option, ...s, vetoes, rank: 0, organizerDecides: false };
  });

  const cmp = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    b.score - a.score ||
    a.vetoes.length - b.vetoes.length ||
    a.option.costPerPerson - b.option.costPerPerson;

  rows.sort(cmp);
  rows.forEach((row, i) => {
    const prev = rows[i - 1];
    row.rank = prev && cmp(prev, row) === 0 ? prev.rank : i + 1;
  });
  rows.forEach((row) => {
    row.organizerDecides = rows.some((other) => other !== row && other.rank === row.rank);
  });
  return rows;
}

/** Everyone expected: the planned group size, or more if extra people joined. */
export function expectedVoters(groupSize: number, memberCount: number) {
  return Math.max(groupSize, memberCount);
}

/** A round closes at the deadline or when all expected members have voted, whichever comes first. */
export function shouldCloseRound(args: {
  deadline: Date;
  now: Date;
  votedCount: number;
  expectedCount: number;
}): "deadline" | "all_voted" | null {
  if (args.votedCount >= args.expectedCount) return "all_voted";
  if (args.now.getTime() >= args.deadline.getTime()) return "deadline";
  return null;
}

/** Vetoes are per trip, not per round. `vetoesUsedElsewhere` counts vetoes in other rounds. */
export function vetoesLeft(vetoesUsed: number) {
  return Math.max(0, VETOES_PER_TRIP - vetoesUsed);
}

export interface BallotInput {
  approvals: string[];
  starOptionId: string | null;
  veto: { optionId: string; reason: string } | null;
  comments: { optionId: string; body: string }[];
}

/** Returns a list of human-readable problems; empty means the ballot is valid. */
export function validateBallot(
  input: BallotInput,
  ctx: { optionIds: string[]; vetoesUsedInOtherRounds: number },
): string[] {
  const errors: string[] = [];
  const valid = new Set(ctx.optionIds);

  if (!input.starOptionId) errors.push("Star exactly one favorite.");
  else if (!valid.has(input.starOptionId)) errors.push("Your favorite isn't in this round.");

  if (input.approvals.some((id) => !valid.has(id))) errors.push("An option you're in on isn't in this round.");

  if (input.veto) {
    if (vetoesLeft(ctx.vetoesUsedInOtherRounds) < 1) errors.push("You've already used your veto on this trip.");
    if (!valid.has(input.veto.optionId)) errors.push("The option you vetoed isn't in this round.");
    if (input.veto.reason.trim().length < MIN_VETO_REASON) errors.push("A veto needs a written reason.");
    if (input.veto.optionId === input.starOptionId) errors.push("You can't veto your favorite.");
    if (input.approvals.includes(input.veto.optionId)) errors.push("You can't be in on an option you veto.");
  }

  for (const c of input.comments) {
    if (!valid.has(c.optionId)) errors.push("A comment is attached to an option not in this round.");
    if (c.body.length > COMMENT_MAX) errors.push(`Comments are limited to ${COMMENT_MAX} characters.`);
  }
  return errors;
}

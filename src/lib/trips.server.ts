import { getCookie, setCookie } from "@tanstack/react-start/server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { expectedVoters, rankOptions, shouldCloseRound, vetoesLeft } from "./voting";
import type { ChecklistItem, OptionView, ResultRow, RoundView, TripState } from "./trip-types";
import type { RoundDigest, TripBrief } from "./ai.server";

type Tables = Database["public"]["Tables"];
export type TripRow = Tables["trips"]["Row"];
type MemberRow = Tables["members"]["Row"];
type RoundRow = Tables["rounds"]["Row"];
type OptionRow = Tables["options"]["Row"];
type BallotRow = Tables["ballots"]["Row"];
type CommentRow = Tables["comments"]["Row"];

export class UserError extends Error {}

export const db = () => supabaseAdmin;

function must<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error) {
    console.error(`DB error (${what})`, res.error.message);
    throw new Error(`Couldn't ${what}.`);
  }
  if (res.data === null || res.data === undefined) throw new Error(`Couldn't ${what}.`);
  return res.data as NonNullable<T>;
}

// ---------- identity (cookie) ----------

const YEAR = 60 * 60 * 24 * 365;
const cookieOpts = { httpOnly: true, secure: true, sameSite: "none" as const, partitioned: true, path: "/", maxAge: YEAR };

export const memberCookie = (code: string) => `sl_m_${code}`;

export function setMemberCookie(code: string, token: string, name: string) {
  setCookie(memberCookie(code), token, cookieOpts);
  setCookie("sl_name", encodeURIComponent(name), cookieOpts);
}

export function randomCode() {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export async function loadTrip(code: string): Promise<TripRow> {
  const res = await db().from("trips").select("*").eq("code", code).eq("is_template", false).maybeSingle();
  if (res.error) throw new Error("Couldn't load the trip.");
  if (!res.data) throw new UserError("Trip not found. Check the link.");
  return res.data as NonNullable<T>;
}

export async function currentMember(trip: TripRow): Promise<MemberRow | null> {
  const token = getCookie(memberCookie(trip.code));
  if (!token || !/^[0-9a-f-]{36}$/i.test(token)) return null;
  const res = await db().from("members").select("*").eq("trip_id", trip.id).eq("token", token).maybeSingle();
  return res.data ?? null;
}

export async function requireMember(trip: TripRow) {
  const me = await currentMember(trip);
  if (!me) throw new UserError("Join the trip first.");
  return me;
}

export async function requireOrganizer(trip: TripRow) {
  const me = await requireMember(trip);
  if (!me.is_organizer) throw new UserError("Only the organizer can do that.");
  return me;
}

// ---------- rounds ----------

export async function latestRound(tripId: string): Promise<RoundRow | null> {
  const res = await db().from("rounds").select("*").eq("trip_id", tripId).order("number", { ascending: false }).limit(1).maybeSingle();
  return res.data ?? null;
}

export async function closeRound(round: RoundRow, reason: string) {
  const upd = await db()
    .from("rounds")
    .update({ closed_at: new Date().toISOString(), close_reason: reason })
    .eq("id", round.id)
    .is("closed_at", null)
    .select("id");
  if (upd.error) throw new Error("Couldn't close the round.");
  // Vetoed options are eliminated from future rounds.
  const ballots = await db().from("ballots").select("veto_option_id").eq("round_id", round.id).not("veto_option_id", "is", null);
  const vetoed = (ballots.data ?? []).map((b) => b.veto_option_id).filter((x): x is string => !!x);
  if (vetoed.length) await db().from("options").update({ eliminated: true }).in("id", vetoed);
}

/** Lazily close the latest round at its deadline or once everyone has voted. */
export async function maybeCloseLatestRound(trip: TripRow) {
  const round = await latestRound(trip.id);
  if (!round || round.closed_at) return;
  const [ballots, members] = await Promise.all([
    db().from("ballots").select("id", { count: "exact", head: true }).eq("round_id", round.id),
    db().from("members").select("id", { count: "exact", head: true }).eq("trip_id", trip.id),
  ]);
  const reason = shouldCloseRound({
    deadline: new Date(round.deadline),
    now: new Date(),
    votedCount: ballots.count ?? 0,
    expectedCount: expectedVoters(trip.group_size, members.count ?? 0),
  });
  if (reason) await closeRound(round, reason);
}

// ---------- view model ----------

function toOptionView(o: OptionRow, byId: Map<string, OptionRow>): OptionView {
  return {
    id: o.id,
    kind: o.kind,
    name: o.name,
    pitch: o.pitch,
    costPerPerson: o.cost_per_person,
    costIncludes: o.cost_includes,
    travelEffort: o.travel_effort,
    bestFor: o.best_for,
    watchOutFor: o.watch_out_for,
    changeNote: o.change_note,
    basedOnName: o.based_on_option_id ? (byId.get(o.based_on_option_id)?.name ?? null) : null,
    eliminated: o.eliminated,
  };
}

export function tripBrief(t: TripRow): TripBrief {
  return {
    title: t.title,
    occasion: t.occasion,
    dateStart: t.date_start,
    dateEnd: t.date_end,
    groupSize: t.group_size,
    homeCities: t.home_cities,
    budgetPerPerson: t.budget_per_person,
    hardNos: t.hard_nos,
  };
}

interface TripData {
  members: MemberRow[];
  rounds: RoundRow[];
  options: OptionRow[];
  ballots: BallotRow[];
  comments: CommentRow[];
}

export async function loadTripData(trip: TripRow): Promise<TripData> {
  const [members, rounds, options] = await Promise.all([
    db().from("members").select("*").eq("trip_id", trip.id).order("created_at"),
    db().from("rounds").select("*").eq("trip_id", trip.id).order("number"),
    db().from("options").select("*").eq("trip_id", trip.id).order("position"),
  ]);
  const roundIds = (rounds.data ?? []).map((r) => r.id);
  const [ballots, comments] = roundIds.length
    ? await Promise.all([
        db().from("ballots").select("*").in("round_id", roundIds),
        db().from("comments").select("*").in("round_id", roundIds).order("created_at"),
      ])
    : [{ data: [] as BallotRow[] }, { data: [] as CommentRow[] }];
  return {
    members: members.data ?? [],
    rounds: rounds.data ?? [],
    options: options.data ?? [],
    ballots: ballots.data ?? [],
    comments: comments.data ?? [],
  };
}

export function computeResults(trip: TripRow, data: TripData, round: RoundRow): ResultRow[] {
  const optById = new Map(data.options.map((o) => [o.id, o]));
  const nameOf = new Map(data.members.map((m) => [m.id, m.name]));
  const roundOptions = data.options.filter((o) => o.round_id === round.id);
  const roundBallots = data.ballots.filter((b) => b.round_id === round.id);
  const ranked = rankOptions(
    roundOptions.map((o) => ({ id: o.id, name: o.name, costPerPerson: o.cost_per_person, row: o })),
    roundBallots.map((b) => ({
      memberId: b.member_id,
      approvals: b.approvals,
      starOptionId: b.star_option_id,
      vetoOptionId: b.veto_option_id,
      vetoReason: b.veto_reason,
    })),
  );
  return ranked.map((r) => ({
    option: toOptionView(r.option.row, optById),
    approvals: r.approvals,
    stars: r.stars,
    score: r.score,
    rank: r.rank,
    organizerDecides: r.organizerDecides,
    approvers: roundBallots.filter((b) => b.approvals.includes(r.option.id)).map((b) => nameOf.get(b.member_id) ?? "?"),
    starredBy: roundBallots.filter((b) => b.star_option_id === r.option.id).map((b) => nameOf.get(b.member_id) ?? "?"),
    vetoes: r.vetoes.map((v) => ({ name: nameOf.get(v.memberId) ?? "?", reason: v.reason })),
    comments: data.comments
      .filter((c) => c.option_id === r.option.id)
      .map((c) => ({ name: nameOf.get(c.member_id) ?? "?", body: c.body })),
  }));
}

export function roundDigest(trip: TripRow, data: TripData, round: RoundRow): { digest: RoundDigest; lines: string[] } {
  const results = computeResults(trip, data, round);
  const votedCount = data.ballots.filter((b) => b.round_id === round.id).length;
  const digest: RoundDigest = {
    votedCount,
    expectedCount: expectedVoters(trip.group_size, data.members.length),
    options: results.map((r) => ({
      name: r.option.name,
      costPerPerson: r.option.costPerPerson,
      score: r.score,
      approvals: r.approvals,
      stars: r.stars,
      vetoed: r.vetoes.length > 0,
      vetoReasons: r.vetoes.map((v) => v.reason),
      comments: r.comments.map((c) => c.body),
    })),
  };
  const lines: string[] = [];
  for (const r of results) {
    if (r.starredBy.length) lines.push(`${r.starredBy.join(", ")} starred ${r.option.name}`);
    for (const v of r.vetoes) lines.push(`${v.name} vetoed ${r.option.name}: "${v.reason}"`);
    for (const c of r.comments) lines.push(`${c.name} on ${r.option.name}: "${c.body}"`);
  }
  return { digest, lines };
}

export function fallbackSummary(results: ResultRow[]) {
  const top = results[0];
  if (!top) return "No votes were cast this round.";
  const parts = [`${top.option.name} leads with ${top.score} pts (${top.approvals} in, ${top.stars} favorite).`];
  for (const r of results) for (const v of r.vetoes) parts.push(`${v.name} vetoed ${r.option.name}: "${v.reason}"`);
  return parts.join(" ");
}

export async function buildState(trip: TripRow): Promise<TripState> {
  await maybeCloseLatestRound(trip);
  const me = await currentMember(trip);
  const data = await loadTripData(trip);
  const organizer = data.members.find((m) => m.is_organizer);
  const optById = new Map(data.options.map((o) => [o.id, o]));
  const suggestedRaw = getCookie("sl_name");
  let suggestedName: string | null = null;
  try {
    suggestedName = suggestedRaw ? decodeURIComponent(suggestedRaw) : null;
  } catch {
    suggestedName = null;
  }

  const base: TripState = {
    trip: {
      code: trip.code,
      title: trip.title,
      occasion: trip.occasion,
      dateStart: trip.date_start,
      dateEnd: trip.date_end,
      groupSize: trip.group_size,
      homeCities: trip.home_cities,
      budgetPerPerson: trip.budget_per_person,
      hardNos: trip.hard_nos,
      isDemo: trip.is_demo,
      lockedAt: trip.locked_at,
      finalOptionId: trip.final_option_id,
      finalChecklist: (trip.final_checklist as ChecklistItem[] | null) ?? null,
      organizerName: organizer?.name ?? "The organizer",
      memberCount: data.members.length,
    },
    me: null,
    members: [],
    rounds: [],
    myBallot: null,
    voterStatus: null,
    results: {},
    finalOption: null,
    suggestedName,
    serverNow: new Date().toISOString(),
  };
  if (!me) return base;

  const expected = expectedVoters(trip.group_size, data.members.length);
  const rounds: RoundView[] = data.rounds.map((r) => ({
    id: r.id,
    number: r.number,
    deadline: r.deadline,
    closedAt: r.closed_at,
    closeReason: r.close_reason,
    changeSummary: r.change_summary,
    aiSummary: r.closed_at ? r.ai_summary : null,
    votedCount: data.ballots.filter((b) => b.round_id === r.id).length,
    expectedCount: expected,
    options: data.options.filter((o) => o.round_id === r.id).map((o) => toOptionView(o, optById)),
  }));
  const current = data.rounds.at(-1);

  const myBallots = data.ballots.filter((b) => b.member_id === me.id);
  const vetoesUsedTotal = myBallots.filter((b) => b.veto_option_id).length;
  const vetoesUsedInOtherRounds = myBallots.filter((b) => b.veto_option_id && b.round_id !== current?.id).length;
  const mine = current ? myBallots.find((b) => b.round_id === current.id) : undefined;

  // Hidden votes: tallies, comments and others' ballots only for closed rounds.
  const results: Record<string, ResultRow[]> = {};
  for (const r of data.rounds) if (r.closed_at) results[r.id] = computeResults(trip, data, r);

  const voterStatus =
    me.is_organizer && current
      ? data.members.map((m) => ({
          memberId: m.id,
          name: m.name,
          hasVoted: data.ballots.some((b) => b.round_id === current.id && b.member_id === m.id),
        }))
      : null;

  return {
    ...base,
    me: {
      id: me.id,
      name: me.name,
      isOrganizer: me.is_organizer,
      vetoesLeft: vetoesLeft(vetoesUsedTotal),
      vetoesUsedInOtherRounds,
    },
    members: data.members.map((m) => ({ id: m.id, name: m.name, isOrganizer: m.is_organizer })),
    rounds,
    myBallot: mine
      ? {
          approvals: mine.approvals,
          starOptionId: mine.star_option_id,
          vetoOptionId: mine.veto_option_id,
          vetoReason: mine.veto_reason,
          comments: Object.fromEntries(
            data.comments.filter((c) => c.member_id === me.id && c.round_id === current?.id).map((c) => [c.option_id, c.body]),
          ),
          submittedAt: mine.submitted_at,
        }
      : null,
    voterStatus,
    results,
    finalOption: trip.final_option_id && optById.get(trip.final_option_id) ? toOptionView(optById.get(trip.final_option_id)!, optById) : null,
  };
}

// ---------- demo cloning ----------

export async function cloneDemoTrip(): Promise<{ code: string; token: string; name: string }> {
  const tpl = must(await db().from("trips").select("*").eq("is_template", true).limit(1).maybeSingle(), "find the demo");
  const data = await loadTripData(tpl);
  const map = new Map<string, string>();
  const id = (old: string) => {
    if (!map.has(old)) map.set(old, crypto.randomUUID());
    return map.get(old)!;
  };
  const code = `demo${randomCode().slice(0, 5)}`;
  const now = Date.now();
  const newTripId = crypto.randomUUID();

  must(
    await db()
      .from("trips")
      .insert({
        id: newTripId,
        code,
        title: tpl.title,
        occasion: tpl.occasion,
        date_start: tpl.date_start,
        date_end: tpl.date_end,
        group_size: tpl.group_size,
        home_cities: tpl.home_cities,
        budget_per_person: tpl.budget_per_person,
        hard_nos: tpl.hard_nos,
        is_demo: true,
      })
      .select("id")
      .single(),
    "create the demo",
  );
  must(
    await db()
      .from("members")
      .insert(data.members.map((m) => ({ id: id(m.id), trip_id: newTripId, name: m.name, is_organizer: m.is_organizer })))
      .select("id"),
    "copy demo members",
  );
  must(
    await db()
      .from("rounds")
      .insert(
        data.rounds.map((r) => ({
          id: id(r.id),
          trip_id: newTripId,
          number: r.number,
          deadline: new Date(now + 20 * 3600_000).toISOString(),
          closed_at: r.closed_at ? new Date(now - 3600_000).toISOString() : null,
          close_reason: r.close_reason,
          ai_summary: r.ai_summary,
          change_summary: r.change_summary,
        })),
      )
      .select("id"),
    "copy demo rounds",
  );
  must(
    await db()
      .from("options")
      .insert(
        data.options.map((o) => ({
          id: id(o.id),
          trip_id: newTripId,
          round_id: id(o.round_id),
          position: o.position,
          kind: o.kind,
          name: o.name,
          pitch: o.pitch,
          cost_per_person: o.cost_per_person,
          cost_includes: o.cost_includes,
          travel_effort: o.travel_effort,
          best_for: o.best_for,
          watch_out_for: o.watch_out_for,
          change_note: o.change_note,
          based_on_option_id: o.based_on_option_id ? id(o.based_on_option_id) : null,
          eliminated: o.eliminated,
        })),
      )
      .select("id"),
    "copy demo options",
  );
  if (data.ballots.length)
    must(
      await db()
        .from("ballots")
        .insert(
          data.ballots.map((b) => ({
            round_id: id(b.round_id),
            member_id: id(b.member_id),
            approvals: b.approvals.map(id),
            star_option_id: id(b.star_option_id),
            veto_option_id: b.veto_option_id ? id(b.veto_option_id) : null,
            veto_reason: b.veto_reason,
            submitted_at: new Date(now - 2 * 3600_000).toISOString(),
          })),
        )
        .select("id"),
      "copy demo votes",
    );
  if (data.comments.length)
    must(
      await db()
        .from("comments")
        .insert(
          data.comments.map((c) => ({ round_id: id(c.round_id), member_id: id(c.member_id), option_id: id(c.option_id), body: c.body })),
        )
        .select("id"),
      "copy demo comments",
    );

  const org = must(
    await db().from("members").select("token, name").eq("trip_id", newTripId).eq("is_organizer", true).single(),
    "find the demo organizer",
  );
  return { code, token: org.token, name: org.name };
}

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { TripState } from "./trip-types";
import { COMMENT_MAX, DEFAULT_DEADLINE_HOURS, validateBallot } from "./voting";
import {
  UserError,
  buildState,
  cloneDemoTrip,
  closeRound,
  computeResults,
  db,
  fallbackSummary,
  latestRound,
  loadTrip,
  loadTripData,
  maybeCloseLatestRound,
  randomCode,
  requireMember,
  requireOrganizer,
  roundDigest,
  setMemberCookie,
  tripBrief,
} from "./trips.server";
import { AiError, bookingChecklist, fallbackChecklist, generateOptions, refineOptions, summarizeRound } from "./ai.server";

export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof UserError || err instanceof AiError) return { ok: false, error: err.message };
    console.error(err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

const codeZ = z.string().min(3).max(20).regex(/^[a-z0-9-]+$/);
const hoursZ = z.number().int().min(1).max(168);

// ---------- read ----------

export const getTrip = createServerFn({ method: "GET" })
  .inputValidator((d: { code: string }) => z.object({ code: codeZ }).parse(d))
  .handler(async ({ data }): Promise<Result<TripState>> => run(async () => buildState(await loadTrip(data.code))));

export const ensureRoundSummary = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; roundId: string }) => z.object({ code: codeZ, roundId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) =>
    run(async () => {
      const trip = await loadTrip(data.code);
      await requireMember(trip);
      const round = (await db().from("rounds").select("*").eq("id", data.roundId).eq("trip_id", trip.id).maybeSingle()).data;
      if (!round || !round.closed_at) throw new UserError("Results unlock when the round closes.");
      if (round.ai_summary) return { summary: round.ai_summary, generated: true };
      const td = await loadTripData(trip);
      const { digest, lines } = roundDigest(trip, td, round);
      try {
        const summary = await summarizeRound(tripBrief(trip), digest, lines);
        await db().from("rounds").update({ ai_summary: summary }).eq("id", round.id);
        return { summary, generated: true };
      } catch (err) {
        console.error("summary failed", err);
        return { summary: fallbackSummary(computeResults(trip, td, round)), generated: false };
      }
    }),
  );

// ---------- create / join ----------

const createZ = z.object({
  organizerName: z.string().trim().min(1).max(40),
  title: z.string().trim().min(1).max(80),
  occasion: z.string().trim().min(3).max(400),
  dateStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  dateEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  groupSize: z.number().int().min(2).max(40),
  homeCities: z.string().trim().max(200),
  budgetPerPerson: z.number().int().min(50).max(50000),
  hardNos: z.string().trim().max(400),
  deadlineHours: hoursZ,
});
export type CreateTripInput = z.infer<typeof createZ>;

export const createTrip = createServerFn({ method: "POST" })
  .inputValidator((d: CreateTripInput) => createZ.parse(d))
  .handler(async ({ data }) =>
    run(async () => {
      if (data.dateStart && data.dateEnd && data.dateEnd < data.dateStart) throw new UserError("The end date is before the start date.");
      const brief = { ...data };
      const options = await generateOptions(brief);

      const code = randomCode();
      const trip = (
        await db()
          .from("trips")
          .insert({
            code,
            title: data.title,
            occasion: data.occasion,
            date_start: data.dateStart,
            date_end: data.dateEnd,
            group_size: data.groupSize,
            home_cities: data.homeCities,
            budget_per_person: data.budgetPerPerson,
            hard_nos: data.hardNos,
          })
          .select("*")
          .single()
      ).data;
      if (!trip) throw new Error("trip insert failed");
      const member = (
        await db().from("members").insert({ trip_id: trip.id, name: data.organizerName, is_organizer: true }).select("*").single()
      ).data;
      const round = (
        await db()
          .from("rounds")
          .insert({ trip_id: trip.id, number: 1, deadline: new Date(Date.now() + data.deadlineHours * 3600_000).toISOString() })
          .select("*")
          .single()
      ).data;
      if (!member || !round) throw new Error("trip setup failed");
      const ins = await db()
        .from("options")
        .insert(
          options.map((o, i) => ({
            trip_id: trip.id,
            round_id: round.id,
            position: i,
            kind: o.kind,
            name: o.name,
            pitch: o.pitch,
            cost_per_person: o.costPerPerson,
            cost_includes: o.costIncludes,
            travel_effort: o.travelEffort,
            best_for: o.bestFor,
            watch_out_for: o.watchOutFor,
          })),
        );
      if (ins.error) throw new Error(ins.error.message);
      setMemberCookie(code, member.token, member.name);
      return { code };
    }),
  );

export const joinTrip = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; name: string }) => z.object({ code: codeZ, name: z.string().trim().min(1).max(40) }).parse(d))
  .handler(async ({ data }) =>
    run(async () => {
      const trip = await loadTrip(data.code);
      const res = await db().from("members").insert({ trip_id: trip.id, name: data.name }).select("*").single();
      if (res.error?.code === "23505") throw new UserError("Someone in this trip already uses that name. Add an initial?");
      if (!res.data) throw new Error(res.error?.message ?? "join failed");
      setMemberCookie(trip.code, res.data.token, res.data.name);
      return { joined: true };
    }),
  );

export const startDemo = createServerFn({ method: "POST" }).handler(async () =>
  run(async () => {
    const demo = await cloneDemoTrip();
    setMemberCookie(demo.code, demo.token, demo.name);
    return { code: demo.code };
  }),
);

export const demoSwitchMember = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; memberId: string }) => z.object({ code: codeZ, memberId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) =>
    run(async () => {
      const trip = await loadTrip(data.code);
      if (!trip.is_demo) throw new UserError("Switching people only works in the demo.");
      const m = (await db().from("members").select("*").eq("id", data.memberId).eq("trip_id", trip.id).maybeSingle()).data;
      if (!m) throw new UserError("That person isn't in this trip.");
      setMemberCookie(trip.code, m.token, m.name);
      return { name: m.name };
    }),
  );

// ---------- voting ----------

const ballotZ = z.object({
  code: codeZ,
  approvals: z.array(z.string().uuid()).max(10),
  starOptionId: z.string().uuid().nullable(),
  veto: z.object({ optionId: z.string().uuid(), reason: z.string().max(280) }).nullable(),
  comments: z.array(z.object({ optionId: z.string().uuid(), body: z.string().max(COMMENT_MAX + 20) })).max(10),
});
export type BallotPayload = z.infer<typeof ballotZ>;

export const submitBallot = createServerFn({ method: "POST" })
  .inputValidator((d: BallotPayload) => ballotZ.parse(d))
  .handler(async ({ data }) =>
    run(async () => {
      const trip = await loadTrip(data.code);
      if (trip.locked_at) throw new UserError("The final pick is locked. Voting is over.");
      const me = await requireMember(trip);
      await maybeCloseLatestRound(trip);
      const round = await latestRound(trip.id);
      if (!round || round.closed_at) throw new UserError("This round has closed. Check the results.");

      const opts = (await db().from("options").select("id").eq("round_id", round.id)).data ?? [];
      const otherVetoes = await db()
        .from("ballots")
        .select("id", { count: "exact", head: true })
        .eq("member_id", me.id)
        .neq("round_id", round.id)
        .not("veto_option_id", "is", null);

      const comments = data.comments.map((c) => ({ optionId: c.optionId, body: c.body.trim() })).filter((c) => c.body.length > 0);
      const approvals = [...new Set(data.approvals)];
      const errors = validateBallot(
        { approvals, starOptionId: data.starOptionId, veto: data.veto, comments },
        { optionIds: opts.map((o) => o.id), vetoesUsedInOtherRounds: otherVetoes.count ?? 0 },
      );
      if (errors.length) throw new UserError(errors[0]!);

      const up = await db()
        .from("ballots")
        .upsert(
          {
            round_id: round.id,
            member_id: me.id,
            approvals,
            star_option_id: data.starOptionId!,
            veto_option_id: data.veto?.optionId ?? null,
            veto_reason: data.veto ? data.veto.reason.trim() : null,
            submitted_at: new Date().toISOString(),
          },
          { onConflict: "round_id,member_id" },
        );
      if (up.error?.code === "23505") throw new UserError("You've already used your veto on this trip.");
      if (up.error) throw new Error(up.error.message);

      await db().from("comments").delete().eq("round_id", round.id).eq("member_id", me.id);
      if (comments.length) {
        const ci = await db()
          .from("comments")
          .insert(comments.map((c) => ({ round_id: round.id, member_id: me.id, option_id: c.optionId, body: c.body })));
        if (ci.error) throw new Error(ci.error.message);
      }
      await maybeCloseLatestRound(trip);
      return { saved: true };
    }),
  );

// ---------- organizer ----------

export const closeRoundNow = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string }) => z.object({ code: codeZ }).parse(d))
  .handler(async ({ data }) =>
    run(async () => {
      const trip = await loadTrip(data.code);
      await requireOrganizer(trip);
      const round = await latestRound(trip.id);
      if (!round || round.closed_at) throw new UserError("This round is already closed.");
      await closeRound(round, "organizer");
      return { closed: true };
    }),
  );

export const startRefinement = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; deadlineHours: number }) => z.object({ code: codeZ, deadlineHours: hoursZ }).parse(d))
  .handler(async ({ data }) =>
    run(async () => {
      const trip = await loadTrip(data.code);
      await requireOrganizer(trip);
      if (trip.locked_at) throw new UserError("The final pick is already locked.");
      const prev = await latestRound(trip.id);
      if (!prev || !prev.closed_at) throw new UserError("Close the current round before refining.");

      const td = await loadTripData(trip);
      const { digest } = roundDigest(trip, td, prev);
      const eliminated = td.options.filter((o) => o.eliminated).map((o) => o.name);
      const refined = await refineOptions(tripBrief(trip), digest, eliminated);

      const prevOptions = td.options.filter((o) => o.round_id === prev.id && !o.eliminated);
      const round = (
        await db()
          .from("rounds")
          .insert({
            trip_id: trip.id,
            number: prev.number + 1,
            deadline: new Date(Date.now() + (data.deadlineHours ?? DEFAULT_DEADLINE_HOURS) * 3600_000).toISOString(),
            change_summary: refined.changeSummary,
          })
          .select("*")
          .single()
      ).data;
      if (!round) throw new UserError("A refinement round is already being created.");
      const ins = await db()
        .from("options")
        .insert(
          refined.options.map((o, i) => ({
            trip_id: trip.id,
            round_id: round.id,
            position: i,
            kind: o.kind,
            name: o.name,
            pitch: o.pitch,
            cost_per_person: o.costPerPerson,
            cost_includes: o.costIncludes,
            travel_effort: o.travelEffort,
            best_for: o.bestFor,
            watch_out_for: o.watchOutFor,
            change_note: o.changeNote,
            based_on_option_id: o.basedOn
              ? (prevOptions.find((p) => p.name.toLowerCase() === o.basedOn!.toLowerCase())?.id ?? null)
              : null,
          })),
        );
      if (ins.error) throw new Error(ins.error.message);
      return { round: round.number };
    }),
  );

export const lockFinalPick = createServerFn({ method: "POST" })
  .inputValidator((d: { code: string; optionId: string }) => z.object({ code: codeZ, optionId: z.string().uuid() }).parse(d))
  .handler(async ({ data }) =>
    run(async () => {
      const trip = await loadTrip(data.code);
      await requireOrganizer(trip);
      if (trip.locked_at) throw new UserError("The final pick is already locked.");
      const round = await latestRound(trip.id);
      if (!round || !round.closed_at) throw new UserError("Wait for the round to close before locking a pick.");
      const opt = (await db().from("options").select("*").eq("id", data.optionId).eq("round_id", round.id).maybeSingle()).data;
      if (!opt) throw new UserError("Pick an option from the latest round.");
      if (opt.eliminated) throw new UserError("That option was vetoed.");

      const asAi = {
        kind: opt.kind,
        name: opt.name,
        pitch: opt.pitch,
        costPerPerson: opt.cost_per_person,
        costIncludes: opt.cost_includes,
        travelEffort: opt.travel_effort,
        bestFor: opt.best_for,
        watchOutFor: opt.watch_out_for,
      };
      let checklist;
      try {
        checklist = await bookingChecklist(tripBrief(trip), asAi);
      } catch (err) {
        console.error("checklist failed", err);
        checklist = fallbackChecklist(asAi);
      }
      const upd = await db()
        .from("trips")
        .update({ final_option_id: opt.id, final_checklist: JSON.parse(JSON.stringify(checklist)), locked_at: new Date().toISOString() })
        .eq("id", trip.id)
        .is("locked_at", null);
      if (upd.error) throw new Error(upd.error.message);
      return { locked: true };
    }),
  );

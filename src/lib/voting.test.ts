import { describe, expect, it } from "vitest";
import {
  expectedVoters,
  rankOptions,
  scoreOption,
  shouldCloseRound,
  validateBallot,
  vetoesLeft,
  type BallotLike,
} from "./voting";

const opts = [
  { id: "a", name: "A", costPerPerson: 780 },
  { id: "b", name: "B", costPerPerson: 690 },
  { id: "c", name: "C", costPerPerson: 420 },
];
const ballot = (p: Partial<BallotLike> & { memberId: string; starOptionId: string }): BallotLike => ({
  approvals: [],
  vetoOptionId: null,
  vetoReason: null,
  ...p,
});

describe("scoring", () => {
  it("counts 1 point per approval and 2 points per star", () => {
    const ballots = [
      ballot({ memberId: "1", approvals: ["a", "b"], starOptionId: "a" }),
      ballot({ memberId: "2", approvals: ["a"], starOptionId: "b" }),
    ];
    expect(scoreOption("a", ballots)).toEqual({ approvals: 2, stars: 1, score: 4 });
    expect(scoreOption("b", ballots)).toEqual({ approvals: 1, stars: 1, score: 3 });
  });
});

describe("tie-breaks", () => {
  it("breaks a score tie by fewer vetoes first", () => {
    const ballots = [
      ballot({ memberId: "1", approvals: ["a"], starOptionId: "c" }),
      ballot({ memberId: "2", approvals: ["c"], starOptionId: "a", vetoOptionId: "b", vetoReason: "too far" }),
      ballot({ memberId: "3", approvals: ["b"], starOptionId: "b" }),
    ];
    // a = 1+2 = 3, c = 1+2 = 3, b = 1+2 = 3; b has a veto so it ranks last
    const ranked = rankOptions(opts, ballots);
    expect(ranked.at(-1)?.option.id).toBe("b");
  });

  it("breaks a remaining tie by lower cost per person", () => {
    const ballots = [
      ballot({ memberId: "1", approvals: ["a", "b"], starOptionId: "a" }),
      ballot({ memberId: "2", approvals: ["a", "b"], starOptionId: "b" }),
    ];
    const ranked = rankOptions(opts, ballots);
    expect(ranked[0]?.option.id).toBe("b"); // 690 < 780
    expect(ranked[0]?.organizerDecides).toBe(false);
  });

  it("flags organizer decides when score, vetoes and cost are all equal", () => {
    const same = [
      { id: "x", name: "X", costPerPerson: 500 },
      { id: "y", name: "Y", costPerPerson: 500 },
    ];
    const ballots = [
      ballot({ memberId: "1", approvals: ["x"], starOptionId: "y" }),
      ballot({ memberId: "2", approvals: ["y"], starOptionId: "x" }),
    ];
    const ranked = rankOptions(same, ballots);
    expect(ranked[0]?.rank).toBe(1);
    expect(ranked[1]?.rank).toBe(1);
    expect(ranked.every((r) => r.organizerDecides)).toBe(true);
  });
});

describe("round closing", () => {
  const deadline = new Date("2026-10-21T00:00:00Z");
  it("closes when everyone has voted, before the deadline", () => {
    expect(shouldCloseRound({ deadline, now: new Date("2026-10-20T01:00:00Z"), votedCount: 6, expectedCount: 6 })).toBe("all_voted");
  });
  it("closes at the deadline even if people haven't voted", () => {
    expect(shouldCloseRound({ deadline, now: deadline, votedCount: 2, expectedCount: 6 })).toBe("deadline");
  });
  it("stays open before the deadline while votes are missing", () => {
    expect(shouldCloseRound({ deadline, now: new Date("2026-10-20T01:00:00Z"), votedCount: 5, expectedCount: 6 })).toBeNull();
  });
  it("expects the planned group size, or more if extra people joined", () => {
    expect(expectedVoters(6, 4)).toBe(6);
    expect(expectedVoters(6, 7)).toBe(7);
  });
});

describe("ballot validation", () => {
  const ctx = { optionIds: ["a", "b", "c"], vetoesUsedInOtherRounds: 0 };
  const base = { approvals: ["a"], starOptionId: "a", veto: null, comments: [] };

  it("requires exactly one star", () => {
    expect(validateBallot({ ...base, starOptionId: null }, ctx)).toContain("Star exactly one favorite.");
  });
  it("gives each member one veto per trip, not per round", () => {
    expect(vetoesLeft(0)).toBe(1);
    expect(vetoesLeft(1)).toBe(0);
    const errs = validateBallot({ ...base, veto: { optionId: "b", reason: "6 hour drive" } }, { ...ctx, vetoesUsedInOtherRounds: 1 });
    expect(errs).toContain("You've already used your veto on this trip.");
  });
  it("requires a written reason for a veto", () => {
    expect(validateBallot({ ...base, veto: { optionId: "b", reason: "  " } }, ctx)).toContain("A veto needs a written reason.");
    expect(validateBallot({ ...base, veto: { optionId: "b", reason: "Too far to drive" } }, ctx)).toEqual([]);
  });
  it("limits comments to 140 characters", () => {
    expect(validateBallot({ ...base, comments: [{ optionId: "a", body: "x".repeat(140) }] }, ctx)).toEqual([]);
    expect(validateBallot({ ...base, comments: [{ optionId: "a", body: "x".repeat(141) }] }, ctx)).toContain(
      "Comments are limited to 140 characters.",
    );
  });
});

import { describe, it, expect } from "vitest";

import {
  gameSchema,
  ratingEntrySchema,
  puzzleSchema,
  goalSchema,
  profileSchema,
  rowIdSchema,
  goalProgressSchema,
  dateWindowSchema,
  MAX_AGGREGATE_DAYS,
  firstIssue,
} from "./validation";

const validGame = {
  opponent: "Magnus",
  played_at: "2026-01-15",
  platform: "Chess.com" as const,
  result: "win" as const,
  opening: "Sicilian Defense",
  format: "Rapid" as const,
};

describe("gameSchema", () => {
  it("accepts a minimal valid game", () => {
    expect(gameSchema.safeParse(validGame).success).toBe(true);
  });

  it("rejects an empty opponent", () => {
    const r = gameSchema.safeParse({ ...validGame, opponent: "  " });
    expect(r.success).toBe(false);
  });

  it("rejects an out-of-range accuracy", () => {
    expect(gameSchema.safeParse({ ...validGame, accuracy: 150 }).success).toBe(false);
    expect(gameSchema.safeParse({ ...validGame, accuracy: -1 }).success).toBe(false);
  });

  it("rejects a malformed date", () => {
    expect(gameSchema.safeParse({ ...validGame, played_at: "15/01/2026" }).success).toBe(false);
  });

  it("rejects an unknown platform or result", () => {
    expect(gameSchema.safeParse({ ...validGame, platform: "OverTheBoard" }).success).toBe(false);
    expect(gameSchema.safeParse({ ...validGame, result: "victory" }).success).toBe(false);
  });

  it("trims whitespace off text fields", () => {
    const r = gameSchema.safeParse({ ...validGame, opponent: "  Hikaru  " });
    expect(r.success && r.data.opponent).toBe("Hikaru");
  });
});

describe("ratingEntrySchema", () => {
  it("enforces the rating bounds", () => {
    const base = { entry_date: "2026-01-15" };
    expect(ratingEntrySchema.safeParse({ ...base, rating: 99 }).success).toBe(false);
    expect(ratingEntrySchema.safeParse({ ...base, rating: 3501 }).success).toBe(false);
    expect(ratingEntrySchema.safeParse({ ...base, rating: 1200 }).success).toBe(true);
  });

  it("rejects a non-integer rating", () => {
    expect(
      ratingEntrySchema.safeParse({ entry_date: "2026-01-15", rating: 1200.5 }).success,
    ).toBe(false);
  });
});

describe("puzzleSchema", () => {
  it("requires at least one puzzle", () => {
    expect(puzzleSchema.safeParse({ session_date: "2026-01-15", count: 0 }).success).toBe(false);
    expect(puzzleSchema.safeParse({ session_date: "2026-01-15", count: 20 }).success).toBe(true);
  });
});

describe("goalSchema", () => {
  it("requires a positive target", () => {
    const base = { title: "Reach 1500", metric: "rating" as const };
    expect(goalSchema.safeParse({ ...base, target_value: 0 }).success).toBe(false);
    expect(goalSchema.safeParse({ ...base, target_value: 1500 }).success).toBe(true);
  });
});

describe("firstIssue", () => {
  it("surfaces the first validation message", () => {
    const r = gameSchema.safeParse({ ...validGame, opponent: "" });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(firstIssue(r.error)).toMatch(/opponent/i);
    }
  });
});

describe("profileSchema platform handles", () => {
  it("accepts real-looking Chess.com / Lichess usernames and empty strings", () => {
    expect(profileSchema.safeParse({ chess_com_username: "Hikaru_99" }).success).toBe(true);
    expect(profileSchema.safeParse({ lichess_username: "DrNykterstein-2" }).success).toBe(true);
    expect(profileSchema.safeParse({ chess_com_username: "" }).success).toBe(true);
    expect(profileSchema.safeParse({ lichess_username: null }).success).toBe(true);
  });

  it("rejects handles with URL / path characters", () => {
    expect(profileSchema.safeParse({ chess_com_username: "../../admin" }).success).toBe(false);
    expect(profileSchema.safeParse({ lichess_username: "a b" }).success).toBe(false);
    expect(profileSchema.safeParse({ lichess_username: "x?max=1" }).success).toBe(false);
  });
});

describe("rowIdSchema", () => {
  it("accepts a v4 UUID", () => {
    expect(rowIdSchema.safeParse("3f2b8c1e-9a4d-4c6b-8e2f-1a2b3c4d5e6f").success).toBe(true);
  });

  it("rejects non-UUID values", () => {
    expect(rowIdSchema.safeParse("g1").success).toBe(false);
    expect(rowIdSchema.safeParse("").success).toBe(false);
    expect(rowIdSchema.safeParse(42).success).toBe(false);
  });
});

describe("goalProgressSchema", () => {
  const id = "3f2b8c1e-9a4d-4c6b-8e2f-1a2b3c4d5e6f";

  it("accepts a whole, non-negative value", () => {
    expect(goalProgressSchema.safeParse({ id, current_value: 1200 }).success).toBe(true);
  });

  it("rejects negative, fractional, NaN or absurd values", () => {
    for (const v of [-1, 1.5, Number.NaN, 10_000_000]) {
      expect(goalProgressSchema.safeParse({ id, current_value: v }).success).toBe(false);
    }
  });
});

describe("dateWindowSchema", () => {
  it("accepts a valid window", () => {
    expect(dateWindowSchema.safeParse({ start: "2026-01-01", end: "2026-12-31" }).success).toBe(true);
  });

  it("rejects reversed or malformed windows", () => {
    expect(dateWindowSchema.safeParse({ start: "2026-02-01", end: "2026-01-01" }).success).toBe(false);
    expect(dateWindowSchema.safeParse({ start: "yesterday", end: "2026-01-01" }).success).toBe(false);
  });

  it(`rejects windows longer than ${MAX_AGGREGATE_DAYS} days`, () => {
    expect(dateWindowSchema.safeParse({ start: "1900-01-01", end: "2026-01-01" }).success).toBe(false);
  });
});

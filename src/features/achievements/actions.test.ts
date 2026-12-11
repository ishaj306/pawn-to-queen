import { describe, it, expect, vi, beforeEach } from "vitest";

// unlockMany / unlockAchievement take keys straight from the client.
// They must only ever persist catalogued badge keys for the caller.

const h = vi.hoisted(() => {
  const calls: { method: string; args: unknown[] }[] = [];
  const state: { existing: { key: string }[] } = { existing: [] };
  function from(...args: unknown[]) {
    calls.push({ method: "from", args });
    const builder: Record<string, unknown> = {};
    for (const m of ["select", "eq", "in", "insert"]) {
      builder[m] = (...a: unknown[]) => {
        calls.push({ method: m, args: a });
        return builder;
      };
    }
    builder.then = (resolve: (v: unknown) => unknown) =>
      Promise.resolve({ data: state.existing, error: null }).then(resolve);
    return builder;
  }
  return { calls, state, authMock: vi.fn(), adminSpy: vi.fn(() => ({ from })) };
});

vi.mock("@clerk/nextjs/server", () => ({ auth: () => h.authMock() }));
vi.mock("next/cache", () => ({
  unstable_cache: (fn: (...a: unknown[]) => unknown) => fn,
  updateTag: vi.fn(),
}));
vi.mock("@/supabase/admin", () => ({ createAdminClient: () => h.adminSpy() }));
vi.mock("@/supabase/read", () => ({ createReadClient: () => h.adminSpy() }));

import { unlockAchievement, unlockMany } from "./actions";

const inserted = () =>
  h.calls.filter((c) => c.method === "insert").flatMap((c) => {
    const rows = c.args[0];
    return Array.isArray(rows) ? rows : [rows];
  }) as { user_id: string; key: string }[];

beforeEach(() => {
  h.calls.length = 0;
  h.state.existing = [];
  h.authMock.mockReset();
  h.adminSpy.mockClear();
  h.authMock.mockResolvedValue({ userId: "user_abc" });
});

describe("unlockMany", () => {
  it("refuses when signed out", async () => {
    h.authMock.mockResolvedValue({ userId: null });
    const res = await unlockMany(["games_first"]);
    expect(res.success).toBe(false);
    expect(h.adminSpy).not.toHaveBeenCalled();
  });

  it("drops unknown keys and duplicates, inserting only catalogued badges for the caller", async () => {
    const res = await unlockMany(["games_first", "games_first", "totally_fake", "x".repeat(5000)]);
    expect(res).toEqual({ success: true, unlocked: 1 });
    expect(inserted()).toEqual([{ user_id: "user_abc", key: "games_first" }]);
  });

  it("does not touch the DB when every key is unknown", async () => {
    const res = await unlockMany(["nope", "also_nope"]);
    expect(res).toEqual({ success: true, unlocked: 0 });
    expect(h.adminSpy).not.toHaveBeenCalled();
  });

  it("skips badges the user already has", async () => {
    h.state.existing = [{ key: "journal_first" }];
    const res = await unlockMany(["journal_first", "streak_3"]);
    expect(res).toEqual({ success: true, unlocked: 1 });
    expect(inserted().map((r) => r.key)).toEqual(["streak_3"]);
  });

  it("rejects non-array input", async () => {
    const res = await unlockMany("games_first" as unknown as string[]);
    expect(res.success).toBe(false);
  });
});

describe("unlockAchievement", () => {
  it("rejects an unknown key without writing", async () => {
    const res = await unlockAchievement("grandmaster_instant");
    expect(res.success).toBe(false);
    expect(inserted()).toEqual([]);
  });

  it("records a catalogued key for the caller", async () => {
    const res = await unlockAchievement("rating_1000");
    expect(res.success).toBe(true);
    expect(inserted()).toEqual([{ user_id: "user_abc", key: "rating_1000" }]);
  });
});

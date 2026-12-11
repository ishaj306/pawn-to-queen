import { describe, it, expect, vi, beforeEach } from "vitest";

// ─────────────────────────────────────────────────────────────────
//  Account export / erase. Both run on the service-role client, so
//  the only thing standing between users is the user_id filter —
//  these tests pin it down for every table.
// ─────────────────────────────────────────────────────────────────

const h = vi.hoisted(() => {
  type Call = { table: string; method: string; args: unknown[] };
  type Result = { data: unknown; error: { message: string } | null };
  const calls: Call[] = [];
  const state: { failOn: string | null; rows: Record<string, unknown[]> } = {
    failOn: null,
    rows: {},
  };

  function from(table: string) {
    const builder: Record<string, unknown> = {};
    for (const m of ["select", "delete", "eq"]) {
      builder[m] = (...args: unknown[]) => {
        calls.push({ table, method: m, args });
        return builder;
      };
    }
    builder.then = (resolve: (v: Result) => unknown) => {
      const result: Result =
        state.failOn === table
          ? { data: null, error: { message: "boom" } }
          : { data: state.rows[table] ?? [], error: null };
      return Promise.resolve(result).then(resolve);
    };
    return builder;
  }

  return {
    calls,
    state,
    authMock: vi.fn(),
    adminSpy: vi.fn(() => ({ from })),
    updateTag: vi.fn(),
  };
});

vi.mock("@clerk/nextjs/server", () => ({ auth: () => h.authMock() }));
vi.mock("next/cache", () => ({ updateTag: h.updateTag }));
vi.mock("@/supabase/admin", () => ({ createAdminClient: () => h.adminSpy() }));

import { deleteAccountData, exportAccountData } from "./actions";
import { USER_TABLES, exportFileName } from "@/lib/account";

beforeEach(() => {
  h.calls.length = 0;
  h.state.failOn = null;
  h.state.rows = {};
  h.authMock.mockReset();
  h.adminSpy.mockClear();
  h.updateTag.mockClear();
});

describe("auth gate", () => {
  beforeEach(() => h.authMock.mockResolvedValue({ userId: null }));

  it("deleteAccountData refuses without touching the DB", async () => {
    const res = await deleteAccountData();
    expect(res.success).toBe(false);
    expect(h.adminSpy).not.toHaveBeenCalled();
  });

  it("exportAccountData refuses without touching the DB", async () => {
    const res = await exportAccountData();
    expect(res.success).toBe(false);
    expect(h.adminSpy).not.toHaveBeenCalled();
  });
});

describe("deleteAccountData", () => {
  beforeEach(() => h.authMock.mockResolvedValue({ userId: "user_abc" }));

  it("deletes from every user table, scoped to the caller, profile last", async () => {
    const res = await deleteAccountData();
    expect(res.success).toBe(true);

    const deletes = h.calls.filter((c) => c.method === "delete").map((c) => c.table);
    expect(deletes).toEqual([...USER_TABLES]);
    expect(deletes[deletes.length - 1]).toBe("profiles");

    for (const table of USER_TABLES) {
      expect(h.calls).toContainEqual({ table, method: "eq", args: ["user_id", "user_abc"] });
    }
    // Never an unscoped filter.
    expect(h.calls.filter((c) => c.method === "eq").every((c) => c.args[1] === "user_abc")).toBe(true);
    expect(h.updateTag).toHaveBeenCalled();
  });

  it("stops at the first failing table and leaves the profile in place", async () => {
    h.state.failOn = "goals";
    const res = await deleteAccountData();
    expect(res.success).toBe(false);

    const deletes = h.calls.filter((c) => c.method === "delete").map((c) => c.table);
    expect(deletes).toContain("goals");
    expect(deletes).not.toContain("profiles");
  });
});

describe("exportAccountData", () => {
  beforeEach(() => h.authMock.mockResolvedValue({ userId: "user_abc" }));

  it("returns every table's rows, each query scoped to the caller", async () => {
    h.state.rows = { games: [{ id: "g1" }], journal: [{ id: "j1" }, { id: "j2" }] };
    const res = await exportAccountData();
    expect(res.success).toBe(true);
    if (!res.success) return;

    expect(res.data.user_id).toBe("user_abc");
    expect(res.data.games).toEqual([{ id: "g1" }]);
    expect(res.data.journal).toHaveLength(2);
    for (const table of USER_TABLES) {
      expect(Array.isArray(res.data[table])).toBe(true);
      expect(h.calls).toContainEqual({ table, method: "eq", args: ["user_id", "user_abc"] });
    }
    expect(h.calls.some((c) => c.method === "delete")).toBe(false);
  });

  it("fails cleanly when any table read errors", async () => {
    h.state.failOn = "puzzles";
    const res = await exportAccountData();
    expect(res.success).toBe(false);
  });
});

describe("exportFileName", () => {
  it("uses the export date", () => {
    expect(exportFileName("2026-12-10T08:30:00.000Z")).toBe("pawn-to-queen-export-2026-12-10.json");
  });
});

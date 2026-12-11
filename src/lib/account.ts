// Every table holding per-user rows, keyed by `user_id`.
// Child tables first, profile last, so a partial delete never leaves
// activity rows without the profile that owns them.
export const USER_TABLES = [
  "rating_entries",
  "games",
  "puzzles",
  "goals",
  "journal",
  "study_sessions",
  "achievements",
  "profiles",
] as const;

export type UserTable = (typeof USER_TABLES)[number];

export type AccountExport = {
  exported_at: string;
  user_id: string;
} & Record<UserTable, unknown[]>;

// File name for the downloaded JSON export, e.g. pawn-to-queen-export-2026-12-10.json
export function exportFileName(exportedAt: string): string {
  return `pawn-to-queen-export-${exportedAt.slice(0, 10)}.json`;
}

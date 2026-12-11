"use server";

import { auth } from "@clerk/nextjs/server";
import { updateTag } from "next/cache";

import { createAdminClient } from "@/supabase/admin";
import { allUserTags } from "@/lib/cache-tags";
import { USER_TABLES, type AccountExport } from "@/lib/account";

// ─────────────────────────────────────────────────────────────
//  Account-level data actions — export + erase.
//
//  Migration 0003 dropped the `on delete cascade` FKs to auth.users
//  (Clerk owns identity now), so deleting the Clerk user alone leaves
//  every Postgres row behind. The Settings → Delete Account flow calls
//  deleteAccountData() first, then removes the Clerk user.
// ─────────────────────────────────────────────────────────────

export async function deleteAccountData() {
  const { userId } = await auth();
  if (!userId) return { success: false as const, error: "Not signed in." };

  try {
    const supabase = createAdminClient();
    for (const table of USER_TABLES) {
      const { error } = await supabase.from(table).delete().eq("user_id", userId);
      if (error) {
        console.error(`deleteAccountData ${table} error:`, error.message);
        return { success: false as const, error: "Could not delete all of your data. Your account was not removed — try again." };
      }
    }
    for (const tag of allUserTags(userId)) updateTag(tag);
    return { success: true as const };
  } catch (err) {
    console.error("deleteAccountData error:", err);
    return { success: false as const, error: "Could not delete your data. Try again." };
  }
}

export async function exportAccountData() {
  const { userId } = await auth();
  if (!userId) return { success: false as const, error: "Not signed in." };

  try {
    const supabase = createAdminClient();
    const results = await Promise.all(
      USER_TABLES.map((table) => supabase.from(table).select("*").eq("user_id", userId)),
    );

    const data = {
      exported_at: new Date().toISOString(),
      user_id: userId,
    } as AccountExport;

    for (let i = 0; i < USER_TABLES.length; i++) {
      const { data: rows, error } = results[i];
      if (error) {
        console.error(`exportAccountData ${USER_TABLES[i]} error:`, error.message);
        return { success: false as const, error: "Could not export your data. Try again." };
      }
      data[USER_TABLES[i]] = rows ?? [];
    }

    return { success: true as const, data };
  } catch (err) {
    console.error("exportAccountData error:", err);
    return { success: false as const, error: "Could not export your data. Try again." };
  }
}

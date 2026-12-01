import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "../../../lib/supabase/server";

export interface FriendStudyRecord {
  email: string;
  name: string;
  avatarUrl?: string | null;
  studyDate: string;
  totalSeconds: number;
  bySubject: Record<string, number>;
  isStudying: boolean;
  activeSubject?: string | null;
  updatedAt: string;
  hasSynced: boolean;
}

interface LocalStoreShape {
  profiles: Record<string, FriendStudyRecord>;
  friends: Record<string, string[]>;
}

declare global {
  // eslint-disable-next-line no-var
  var __studyos_friends_store__: LocalStoreShape | undefined;
}

const DATA_DIR = path.join(process.cwd(), ".studyos-data");
const DATA_FILE = path.join(DATA_DIR, "study-friends.json");

function readLocalStore(): LocalStoreShape {
  if (global.__studyos_friends_store__) {
    return global.__studyos_friends_store__;
  }
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as LocalStoreShape;
      global.__studyos_friends_store__ = {
        profiles: parsed.profiles ?? {},
        friends: parsed.friends ?? {},
      };
      return global.__studyos_friends_store__;
    }
  } catch {
    // Ignore fs read errors in read-only environments
  }
  global.__studyos_friends_store__ = { profiles: {}, friends: {} };
  return global.__studyos_friends_store__;
}

function writeLocalStore(data: LocalStoreShape) {
  global.__studyos_friends_store__ = data;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), "utf8");
  } catch {
    // Ignore fs write errors in read-only environments
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function localToday(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

async function getAuthenticatedContext(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  // If a bearer token is supplied, build an RLS-authenticated client with that JWT
  if (bearerToken) {
    const client = createSupabaseJsClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${bearerToken}` } },
      auth: { persistSession: false },
    });
    const { data, error } = await client.auth.getUser(bearerToken);
    if (!error && data?.user?.email) {
      return { user: data.user, supabase: client };
    }
  }

  // Fallback to cookie-based SSR client
  const serverClient = await createServerSupabaseClient();
  const { data, error } = await serverClient.auth.getUser();
  if (!error && data?.user?.email) {
    return { user: data.user, supabase: serverClient };
  }

  return null;
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    Boolean(error.message?.includes("does not exist")) ||
    Boolean(error.message?.includes("schema cache"))
  );
}

function normalizeRecordForDate(
  rec: Partial<FriendStudyRecord> & { email: string },
  date: string
): FriendStudyRecord {
  const sameDay = rec.studyDate === date;
  return {
    email: rec.email,
    name: rec.name || rec.email.split("@")[0],
    avatarUrl: rec.avatarUrl ?? null,
    studyDate: rec.studyDate || date,
    totalSeconds: sameDay ? Math.max(0, Number(rec.totalSeconds) || 0) : 0,
    bySubject: sameDay && rec.bySubject ? rec.bySubject : {},
    isStudying: sameDay ? Boolean(rec.isStudying) : false,
    activeSubject: sameDay ? (rec.activeSubject ?? null) : null,
    updatedAt: rec.updatedAt || "",
    hasSynced: Boolean(rec.hasSynced ?? rec.updatedAt),
  };
}

export async function GET(req: NextRequest) {
  const ctx = await getAuthenticatedContext(req);
  if (!ctx) {
    return NextResponse.json({ error: "Sign in with Google to view study friends." }, { status: 401 });
  }

  const userEmail = ctx.user.email!.trim().toLowerCase();
  const date = req.nextUrl.searchParams.get("date") || localToday();

  // 1. Try Supabase tables first
  try {
    const { data: links, error: linksErr } = await ctx.supabase
      .from("study_friends")
      .select("friend_email")
      .eq("user_email", userEmail);

    if (linksErr) {
      if (!isMissingTableError(linksErr)) {
        throw linksErr;
      }
    } else {
      const friendEmails = (links ?? []).map((r: { friend_email: string }) =>
        r.friend_email.trim().toLowerCase()
      );
      const lookupEmails = Array.from(new Set([userEmail, ...friendEmails]));

      const { data: rows, error: profErr } = await ctx.supabase
        .from("study_profiles")
        .select("*")
        .in("email", lookupEmails);

      if (!profErr && rows) {
        const byEmail = new Map<string, FriendStudyRecord>();
        for (const r of rows as Array<{
          email: string;
          name: string;
          avatar_url: string | null;
          study_date: string;
          total_seconds: number;
          by_subject: Record<string, number>;
          is_studying: boolean;
          active_subject: string | null;
          updated_at: string;
        }>) {
          byEmail.set(
            r.email.toLowerCase(),
            normalizeRecordForDate(
              {
                email: r.email.toLowerCase(),
                name: r.name,
                avatarUrl: r.avatar_url,
                studyDate: r.study_date,
                totalSeconds: r.total_seconds,
                bySubject: r.by_subject ?? {},
                isStudying: r.is_studying,
                activeSubject: r.active_subject,
                updatedAt: r.updated_at,
                hasSynced: true,
              },
              date
            )
          );
        }

        const friends = friendEmails.map((em) =>
          byEmail.get(em) ??
          normalizeRecordForDate({ email: em, hasSynced: false }, date)
        );
        return NextResponse.json({
          me: byEmail.get(userEmail) ?? null,
          friends,
          storageMode: "supabase",
        });
      }
    }
  } catch (err) {
    console.error("[StudyFriends GET Supabase error]", err);
  }

  // 2. Fallback to local server store
  const store = readLocalStore();
  const friendEmails = store.friends[userEmail] ?? [];
  const friends = friendEmails.map((em) => {
    const rec = store.profiles[em];
    return rec
      ? normalizeRecordForDate({ ...rec, hasSynced: true }, date)
      : normalizeRecordForDate({ email: em, hasSynced: false }, date);
  });

  const me = store.profiles[userEmail]
    ? normalizeRecordForDate({ ...store.profiles[userEmail], hasSynced: true }, date)
    : null;

  return NextResponse.json({ me, friends, storageMode: "local" });
}

export async function POST(req: NextRequest) {
  const ctx = await getAuthenticatedContext(req);
  if (!ctx) {
    return NextResponse.json({ error: "Sign in with Google first." }, { status: 401 });
  }

  const userEmail = ctx.user.email!.trim().toLowerCase();
  const body = await req.json();
  const action = body?.action as string;

  if (action === "sync") {
    const date = (body.date as string) || localToday();
    const totalSeconds = Math.max(0, Math.round(Number(body.totalSeconds) || 0));
    const bySubject = (body.bySubject && typeof body.bySubject === "object" ? body.bySubject : {}) as Record<
      string,
      number
    >;
    const isStudying = Boolean(body.isStudying);
    const activeSubject = typeof body.activeSubject === "string" ? body.activeSubject.slice(0, 60) : null;
    const displayName =
      (typeof body.displayName === "string" && body.displayName.trim()) ||
      (ctx.user.user_metadata?.full_name as string | undefined) ||
      userEmail.split("@")[0];
    const avatarUrl =
      (ctx.user.user_metadata?.avatar_url as string | undefined) ??
      (ctx.user.user_metadata?.picture as string | undefined) ??
      null;
    const nowIso = new Date().toISOString();

    try {
      const { error } = await ctx.supabase.from("study_profiles").upsert(
        {
          email: userEmail,
          user_id: ctx.user.id,
          name: displayName.slice(0, 50),
          avatar_url: avatarUrl,
          study_date: date,
          total_seconds: totalSeconds,
          by_subject: bySubject,
          is_studying: isStudying,
          active_subject: activeSubject,
          updated_at: nowIso,
        },
        { onConflict: "email" }
      );
      if (!error) {
        return NextResponse.json({ ok: true, storageMode: "supabase" });
      }
      if (!isMissingTableError(error)) {
        throw error;
      }
    } catch (err) {
      console.error("[StudyFriends sync Supabase error]", err);
    }

    const store = readLocalStore();
    store.profiles[userEmail] = {
      email: userEmail,
      name: displayName.slice(0, 50),
      avatarUrl,
      studyDate: date,
      totalSeconds,
      bySubject,
      isStudying,
      activeSubject,
      updatedAt: nowIso,
      hasSynced: true,
    };
    writeLocalStore(store);
    return NextResponse.json({ ok: true, storageMode: "local" });
  }

  if (action === "add") {
    const friendEmail = String(body.friendEmail || "").trim().toLowerCase();
    if (!isValidEmail(friendEmail)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (friendEmail === userEmail) {
      return NextResponse.json({ error: "You cannot add your own email as a friend." }, { status: 400 });
    }

    try {
      const { error } = await ctx.supabase
        .from("study_friends")
        .upsert(
          { user_email: userEmail, friend_email: friendEmail },
          { onConflict: "user_email,friend_email" }
        );
      if (!error) {
        return NextResponse.json({ ok: true, friendEmail, storageMode: "supabase" });
      }
      if (!isMissingTableError(error)) {
        throw error;
      }
    } catch (err) {
      console.error("[StudyFriends add Supabase error]", err);
    }

    const store = readLocalStore();
    const list = store.friends[userEmail] ?? [];
    if (!list.includes(friendEmail)) {
      store.friends[userEmail] = [...list, friendEmail];
      writeLocalStore(store);
    }
    return NextResponse.json({ ok: true, friendEmail, storageMode: "local" });
  }

  if (action === "remove") {
    const friendEmail = String(body.friendEmail || "").trim().toLowerCase();
    if (!friendEmail) {
      return NextResponse.json({ error: "Missing friendEmail." }, { status: 400 });
    }

    try {
      const { error } = await ctx.supabase
        .from("study_friends")
        .delete()
        .eq("user_email", userEmail)
        .eq("friend_email", friendEmail);
      if (!error) {
        return NextResponse.json({ ok: true, storageMode: "supabase" });
      }
      if (!isMissingTableError(error)) {
        throw error;
      }
    } catch (err) {
      console.error("[StudyFriends remove Supabase error]", err);
    }

    const store = readLocalStore();
    store.friends[userEmail] = (store.friends[userEmail] ?? []).filter((e) => e !== friendEmail);
    writeLocalStore(store);
    return NextResponse.json({ ok: true, storageMode: "local" });
  }

  return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
}

/** Whole-Day Study Timer + Friends Study Tracker for the Student Dashboard.
 * Tracks live stopwatch time per subject across the whole day, logs sessions,
 * and connects with friends via email to compare today's study hours. */
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useTracker, todayString } from "../lib/storage";
import { getSubjectsForProfile } from "../lib/chapters";
import { useAuthUser, signInWithGoogle } from "../lib/auth/helpers";
import { createClient } from "../lib/supabase/client";
import {
  formatDurationClock,
  formatDurationCompact,
  getTodayStudySummary,
} from "../lib/study-timer";
import { Card, SpotCard } from "./tracker-ui";
import { EduYouTubeModal } from "./focus-lock-overlay";

interface FriendStudyRecord {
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

async function authFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  try {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${session.access_token}`);
    }
  } catch {
    // Ignore offline
  }
  return fetch(input, { ...init, headers, credentials: "include" });
}

export default function StudyTimerAndFriends() {
  const store = useTracker();
  const { profile } = store;
  const { user, loading: authLoading } = useAuthUser();

  const subjects = useMemo(
    () => (profile ? getSubjectsForProfile(profile) : []),
    [profile],
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [topicNote, setTopicNote] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showManual, setShowManual] = useState(false);
  const [manualMins, setManualMins] = useState("30");
  const [focusLockEnabled, setFocusLockEnabled] = useState(true);
  const [eduYtOpen, setEduYtOpen] = useState(false);

  // Friends state
  const [friendEmail, setFriendEmail] = useState("");
  const [friends, setFriends] = useState<FriendStudyRecord[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendStatusMsg, setFriendStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [syncing, setSyncing] = useState(false);

  const activeTimer = profile?.activeTimer ?? null;
  const isRunning = Boolean(activeTimer?.running);

  // Keep default subject selected
  useEffect(() => {
    if (activeTimer?.subjectId) {
      setSelectedSubjectId(activeTimer.subjectId);
      if (activeTimer.note) setTopicNote(activeTimer.note);
    } else if (!selectedSubjectId && subjects.length > 0) {
      setSelectedSubjectId(subjects[0].id);
    }
  }, [activeTimer, subjects, selectedSubjectId]);

  // 1-second tick when timer is running
  useEffect(() => {
    if (!isRunning) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isRunning]);

  const today = todayString();
  const summary = useMemo(() => {
    if (!profile) {
      return { totalSeconds: 0, bySubject: {}, sessions: [], liveSeconds: 0 };
    }
    return getTodayStudySummary(profile, today, nowMs);
  }, [profile, today, nowMs]);

  const subjectMap = useMemo(
    () => Object.fromEntries(subjects.map((s) => [s.id, s.name])),
    [subjects],
  );

  // Sync own study stats to server + fetch friends
  const syncAndLoadFriends = useCallback(async () => {
    if (!user || !profile) return;
    setSyncing(true);
    try {
      const currentSummary = getTodayStudySummary(profile, todayString(), Date.now());
      const namedBySubject: Record<string, number> = {};
      for (const [sid, secs] of Object.entries(currentSummary.bySubject)) {
        if (secs > 0) {
          namedBySubject[subjectMap[sid] || sid] = secs;
        }
      }

      await authFetch("/api/study-friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync",
          date: todayString(),
          totalSeconds: currentSummary.totalSeconds,
          bySubject: namedBySubject,
          isStudying: Boolean(profile.activeTimer?.running),
          activeSubject: profile.activeTimer?.running ? profile.activeTimer.subjectName : null,
          displayName: profile.name || user.name || user.email?.split("@")[0],
        }),
      });

      const res = await authFetch(`/api/study-friends?date=${encodeURIComponent(todayString())}`);
      if (res.ok) {
        const data = await res.json();
        setFriends(data.friends ?? []);
      }
    } catch {
      // Silently ignore network errors when offline
    } finally {
      setSyncing(false);
    }
  }, [user, profile, subjectMap]);

  // Initial load + periodic 30s sync when signed in
  useEffect(() => {
    if (!user || !profile) return;
    syncAndLoadFriends();
    const interval = setInterval(syncAndLoadFriends, 30000);
    return () => clearInterval(interval);
  }, [user, profile?.id, isRunning, summary.sessions.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Build sorted leaderboard (You + Friends)
  const leaderboard = useMemo(() => {
    const myEntry: FriendStudyRecord & { isMe?: boolean } = {
      email: user?.email || "you",
      name: `${profile?.name || "Student"} (You)`,
      avatarUrl: user?.avatarUrl ?? null,
      studyDate: today,
      totalSeconds: summary.totalSeconds,
      bySubject: Object.fromEntries(
        Object.entries(summary.bySubject)
          .filter(([, s]) => s > 0)
          .map(([sid, s]) => [subjectMap[sid] || sid, s]),
      ),
      isStudying: isRunning,
      activeSubject: isRunning ? activeTimer?.subjectName : null,
      updatedAt: new Date().toISOString(),
      hasSynced: true,
      isMe: true,
    };

    return [myEntry, ...friends.map((f) => ({ ...f, isMe: false }))].sort(
      (a, b) => b.totalSeconds - a.totalSeconds,
    );
  }, [user, profile?.name, today, summary.totalSeconds, summary.bySubject, subjectMap, isRunning, activeTimer?.subjectName, friends]);

  if (!profile) return null;

  const selectedSubject =
    subjects.find((s) => s.id === selectedSubjectId) ??
    subjects[0] ?? { id: "general", name: "General Study" };

  const handleStartOrPause = async () => {
    if (isRunning) {
      store.pauseStudyTimer();
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // Ignore
      }
    } else {
      if (focusLockEnabled) {
        try {
          if (!document.fullscreenElement) {
            await document.documentElement.requestFullscreen();
          }
        } catch {
          // Browser/PWA may block fullscreen on some platforms
        }
      }
      store.startStudyTimer(selectedSubject.id, selectedSubject.name, topicNote, focusLockEnabled);
    }
  };

  const handleSubjectPick = (subId: string, subName: string) => {
    setSelectedSubjectId(subId);
    if (isRunning && activeTimer?.subjectId !== subId) {
      store.switchStudySubject(subId, subName, topicNote);
    }
  };

  const handleManualLog = (mins: number) => {
    if (!Number.isFinite(mins) || mins <= 0) return;
    store.logManualStudySession(selectedSubject.id, selectedSubject.name, mins, topicNote);
    setShowManual(false);
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    setFriendStatusMsg(null);
    const cleanEmail = friendEmail.trim().toLowerCase();
    if (!cleanEmail) return;

    setFriendsLoading(true);
    try {
      const res = await authFetch("/api/study-friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "add", friendEmail: cleanEmail }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFriendStatusMsg({ type: "err", text: data.error || "Could not add friend." });
      } else {
        setFriendEmail("");
        setFriendStatusMsg({ type: "ok", text: `Connected with ${cleanEmail}!` });
        await syncAndLoadFriends();
      }
    } catch {
      setFriendStatusMsg({ type: "err", text: "Network error while adding friend." });
    } finally {
      setFriendsLoading(false);
    }
  };

  const handleRemoveFriend = async (emailToRemove: string) => {
    try {
      await authFetch("/api/study-friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "remove", friendEmail: emailToRemove }),
      });
      setFriends((prev) => prev.filter((f) => f.email !== emailToRemove));
    } catch {
      // Ignore
    }
  };

  const subjectEntries = Object.entries(summary.bySubject)
    .filter(([, secs]) => secs > 0)
    .sort((a, b) => b[1] - a[1]);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* LEFT: Whole-Day Study Timer */}
      <SpotCard className="lg:col-span-7 rounded-[20px] bg-[#141414] p-5 ring-1 ring-white/[0.07] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-xl text-[17px] ring-1 ${
                isRunning
                  ? "bg-[#22c55e]/15 text-[#4ade80] ring-[#22c55e]/30"
                  : "bg-white/[0.06] text-white ring-white/10"
              }`}
              aria-hidden
            >
              ⏱️
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[16px] font-semibold tracking-tight text-white">
                  Whole-Day Study Timer
                </h2>
                {isRunning && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#22c55e]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#4ade80] ring-1 ring-[#22c55e]/30">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#4ade80]" />
                    Live
                  </span>
                )}
              </div>
              <p className="text-[12px] text-[#888]">
                Tracks every minute you study today across all subjects
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEduYtOpen(true)}
              className="rounded-full bg-[#ef4444]/15 px-3 py-1.5 text-[11.5px] font-semibold text-[#fca5a5] ring-1 ring-[#ef4444]/30 hover:bg-[#ef4444]/25"
            >
              📺 Edu YouTube
            </button>
            <button
              type="button"
              onClick={() => setShowManual((v) => !v)}
              className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11.5px] font-semibold text-[#ccc] ring-1 ring-white/10 hover:bg-white/[0.1] hover:text-white"
            >
              {showManual ? "Close" : "+ Log time"}
            </button>
            {summary.totalSeconds > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("Reset today's study timer and sessions?")) {
                    store.resetTodayStudyTimer();
                  }
                }}
                className="rounded-full px-2.5 py-1.5 text-[11.5px] font-medium text-[#888] hover:bg-white/[0.06] hover:text-[#f87171]"
              >
                Reset today
              </button>
            )}
          </div>
        </div>

        {/* Big Clock Readout + Primary Control */}
        <div className="mt-5 flex flex-col gap-4 rounded-[16px] bg-[#1a1a1a] p-4 ring-1 ring-white/[0.06] sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#888]">
              Studied Today ({today})
            </p>
            <p className="tnum mt-1 font-mono text-[38px] font-bold leading-none tracking-tight text-white sm:text-[44px]">
              {formatDurationClock(summary.totalSeconds)}
            </p>
            <p className="mt-1.5 text-[12.5px] text-[#999]">
              {isRunning ? (
                <>
                  Focusing on{" "}
                  <strong className="text-[#4ade80]">{activeTimer?.subjectName}</strong>
                  {activeTimer?.note ? ` · ${activeTimer.note}` : ""} (
                  {formatDurationCompact(summary.liveSeconds)} this session)
                </>
              ) : (
                <>Select a subject below and press Start to track your day.</>
              )}
            </p>
          </div>

          <div className="flex flex-col items-stretch gap-2 sm:items-end">
            <button
              type="button"
              onClick={handleStartOrPause}
              className={`inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-full px-6 text-[14px] font-semibold transition-all active:scale-[0.97] ${
                isRunning
                  ? "bg-[#f59e0b] text-black hover:bg-[#fbbf24]"
                  : "bg-white text-black hover:bg-white/90"
              }`}
            >
              {isRunning ? "⏸ Stop Timer & Unlock" : "▶ Start Studying"}
            </button>
            {!isRunning && (
              <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 text-[11.5px] text-[#aaa] select-none">
                <input
                  type="checkbox"
                  checked={focusLockEnabled}
                  onChange={(e) => setFocusLockEnabled(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#a855f7]"
                />
                <span>🔒 Strict Focus Lock + Edu YT only</span>
              </label>
            )}
          </div>
        </div>

        {/* Manual Time Logger */}
        {showManual && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[14px] bg-white/[0.04] p-3 ring-1 ring-white/[0.08]">
            <span className="text-[12px] font-medium text-[#bbb]">
              Add to {selectedSubject.name}:
            </span>
            {[15, 30, 45, 60].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleManualLog(m)}
                className="rounded-full bg-white/[0.07] px-3 py-1 text-[12px] font-semibold text-white ring-1 ring-white/10 hover:bg-white/[0.14]"
              >
                +{m}m
              </button>
            ))}
            <div className="ml-auto flex items-center gap-1.5">
              <input
                type="number"
                min={1}
                max={720}
                value={manualMins}
                onChange={(e) => setManualMins(e.target.value)}
                className="w-16 rounded-lg bg-[#121212] px-2.5 py-1 font-mono text-[12px] text-white ring-1 ring-white/15 outline-none"
                aria-label="Custom minutes"
              />
              <button
                type="button"
                onClick={() => handleManualLog(Number(manualMins))}
                className="rounded-lg bg-[var(--theme-highlight,#a855f7)] px-3 py-1 text-[12px] font-semibold text-white hover:brightness-110"
              >
                Add min
              </button>
            </div>
          </div>
        )}

        {/* Subject Selector + Optional Chapter/Topic Note */}
        <div className="mt-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-[#888]">
              Which subject are you studying?
            </span>
            <input
              type="text"
              value={topicNote}
              onChange={(e) => setTopicNote(e.target.value)}
              placeholder="Optional topic / chapter (e.g. Ch 4 Quadratics)"
              maxLength={80}
              className="w-full rounded-xl bg-[#1c1c1c] px-3 py-1.5 text-[12.5px] text-white placeholder:text-[#666] ring-1 ring-white/[0.08] outline-none focus:ring-white/25 sm:w-64"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {subjects.map((sub) => {
              const active = selectedSubject.id === sub.id;
              const secs = summary.bySubject[sub.id] ?? 0;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => handleSubjectPick(sub.id, sub.name)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-all ${
                    active
                      ? "bg-white text-black shadow-sm"
                      : "bg-white/[0.05] text-[#ccc] ring-1 ring-white/[0.08] hover:bg-white/[0.1] hover:text-white"
                  }`}
                >
                  <span>{sub.name}</span>
                  {secs > 0 && (
                    <span
                      className={`font-mono text-[11px] ${
                        active ? "text-black/70" : "text-[#888]"
                      }`}
                    >
                      · {formatDurationCompact(secs)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Today's Subject Breakdown + Recent Sessions */}
        {subjectEntries.length > 0 && (
          <div className="mt-5 space-y-2.5 border-t border-white/[0.06] pt-4">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#888]">
              Today&apos;s Subject Breakdown
            </p>
            <div className="space-y-2">
              {subjectEntries.map(([sid, secs]) => {
                const pct =
                  summary.totalSeconds > 0
                    ? Math.max(4, Math.round((secs / summary.totalSeconds) * 100))
                    : 0;
                return (
                  <div key={sid} className="space-y-1">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-[#e5e5e5]">
                        {subjectMap[sid] || sid}
                      </span>
                      <span className="tnum font-mono text-[12px] text-[#aaa]">
                        {formatDurationCompact(secs)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.06]">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          background:
                            "var(--theme-gradient, linear-gradient(90deg, #6a4cf5, #d44df0))",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {summary.sessions.length > 0 && (
          <div className="mt-4 border-t border-white/[0.06] pt-3">
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-[#888]">
              Today&apos;s Sessions ({summary.sessions.length})
            </p>
            <div className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
              {summary.sessions.slice(0, 8).map((sess) => {
                const tStart = new Date(sess.startedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                const tEnd = new Date(sess.endedAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                });
                return (
                  <div
                    key={sess.id}
                    className="flex items-center justify-between gap-2 rounded-[10px] bg-[#1a1a1a] px-3 py-2 text-[12px] ring-1 ring-white/[0.05]"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-white">{sess.subjectName}</span>
                      {sess.note && (
                        <span className="ml-1.5 text-[#888]">· {sess.note}</span>
                      )}
                    </div>
                    <div className="shrink-0 font-mono text-[11.5px] text-[#aaa]">
                      {formatDurationCompact(sess.durationSeconds)}{" "}
                      <span className="text-[#666]">
                        ({tStart}–{tEnd})
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </SpotCard>

      {/* RIGHT: Connect with Friends by Email */}
      <Card className="lg:col-span-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/[0.06] text-[17px] ring-1 ring-white/10"
                aria-hidden
              >
                👥
              </span>
              <div>
                <h2 className="text-[16px] font-semibold tracking-tight text-white">
                  Study Friends
                </h2>
                <p className="text-[12px] text-[#888]">
                  Connect by email to see how much friends studied today
                </p>
              </div>
            </div>

            {user && (
              <button
                type="button"
                onClick={syncAndLoadFriends}
                disabled={syncing}
                className="rounded-full bg-white/[0.06] px-3 py-1.5 text-[11.5px] font-semibold text-[#ccc] ring-1 ring-white/10 hover:bg-white/[0.1] disabled:opacity-50"
              >
                {syncing ? "Syncing…" : "↻ Refresh"}
              </button>
            )}
          </div>

          {!authLoading && !user ? (
            <div className="mt-5 rounded-[16px] bg-[#1c1c1c] p-5 text-center ring-1 ring-white/[0.06]">
              <p className="text-[14px] font-semibold text-white">
                Sign in with Google to connect with friends
              </p>
              <p className="mt-1.5 text-[12.5px] text-[#888] leading-relaxed">
                Add friends using their Gmail address and compare today&apos;s live study hours together.
              </p>
              <button
                type="button"
                onClick={() => signInWithGoogle("/app/dashboard")}
                className="mt-4 inline-flex h-10 items-center justify-center gap-2 rounded-full bg-white px-5 text-[13px] font-semibold text-black hover:bg-white/90 active:scale-[0.98]"
              >
                Continue with Google
              </button>
            </div>
          ) : (
            <>
              {/* Add friend by email form */}
              <form onSubmit={handleAddFriend} className="mt-4 flex gap-2">
                <input
                  type="email"
                  required
                  value={friendEmail}
                  onChange={(e) => setFriendEmail(e.target.value)}
                  placeholder="Enter friend's email (e.g. rahul@gmail.com)"
                  className="min-w-0 flex-1 rounded-xl bg-[#1c1c1c] px-3.5 py-2.5 text-[13px] text-white placeholder:text-[#666] ring-1 ring-white/[0.08] outline-none focus:ring-white/30"
                />
                <button
                  type="submit"
                  disabled={friendsLoading}
                  className="shrink-0 rounded-xl bg-white px-4 py-2.5 text-[13px] font-semibold text-black hover:bg-white/90 active:scale-[0.98] disabled:opacity-60"
                >
                  {friendsLoading ? "Adding…" : "Connect"}
                </button>
              </form>

              {friendStatusMsg && (
                <p
                  className={`mt-2 text-[12px] font-medium ${
                    friendStatusMsg.type === "ok" ? "text-[#4ade80]" : "text-[#f87171]"
                  }`}
                >
                  {friendStatusMsg.text}
                </p>
              )}

              {/* Friends Leaderboard */}
              <div className="mt-4 space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {leaderboard.map((person, idx) => {
                  const topSubjects = Object.entries(person.bySubject)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 3);
                  return (
                    <div
                      key={person.email}
                      className={`rounded-[14px] p-3.5 ring-1 transition-colors ${
                        person.isMe
                          ? "bg-white/[0.06] ring-white/[0.14]"
                          : "bg-[#1a1a1a] ring-white/[0.06]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 font-mono text-[11px] font-bold text-white">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-[13.5px] font-semibold text-white">
                                {person.name}
                              </p>
                              {person.isStudying && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#22c55e]/15 px-2 py-0.5 text-[10px] font-semibold text-[#4ade80]">
                                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#4ade80]" />
                                  {person.activeSubject || "Studying"}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11.5px] text-[#777]">
                              {person.email}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="tnum font-mono text-[14px] font-bold text-white">
                            {formatDurationCompact(person.totalSeconds)}
                          </span>
                          {!person.isMe && (
                            <button
                              type="button"
                              onClick={() => handleRemoveFriend(person.email)}
                              aria-label={`Remove ${person.email}`}
                              title="Remove friend"
                              className="rounded-md px-1.5 py-0.5 text-[12px] text-[#666] hover:bg-white/10 hover:text-[#f87171]"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>

                      {!person.hasSynced && !person.isMe ? (
                        <p className="mt-2 text-[11.5px] text-[#777]">
                          Waiting for friend to open StudyOS &amp; start their timer.
                        </p>
                      ) : topSubjects.length > 0 ? (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {topSubjects.map(([subName, secs]) => (
                            <span
                              key={subName}
                              className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-[#ccc]"
                            >
                              {subName}: {formatDurationCompact(secs)}
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {user && (
          <p className="mt-4 border-t border-white/[0.06] pt-3 text-[11.5px] text-[#666]">
            Your email (<span className="text-[#999]">{user.email}</span>) is visible to friends who add you.
          </p>
        )}
      </Card>
      <EduYouTubeModal open={eduYtOpen} onClose={() => setEduYtOpen(false)} />
    </div>
  );
}

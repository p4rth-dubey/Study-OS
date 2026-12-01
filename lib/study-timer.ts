/** Pure helper utilities for Whole-Day Study Timer & Friends Study Sync. */
import type { ActiveStudyTimer, DailyStudyLog, Profile } from "./storage";

export function formatDurationClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, "0")).join(":");
}

export function formatDurationCompact(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  if (mins > 0) return `${mins}m`;
  if (s > 0) return `${s}s`;
  return "0m";
}

export function getLiveElapsedSeconds(activeTimer: ActiveStudyTimer | null | undefined, nowMs = Date.now()): number {
  if (!activeTimer || !activeTimer.running) return 0;
  const startMs = Date.parse(activeTimer.startedAt);
  if (!Number.isFinite(startMs)) return 0;
  return Math.min(16 * 3600, Math.max(0, Math.floor((nowMs - startMs) / 1000)));
}

export function getTodayStudySummary(
  profile: Pick<Profile, "studyLogs" | "activeTimer">,
  dateKey: string,
  nowMs = Date.now(),
): {
  totalSeconds: number;
  bySubject: Record<string, number>;
  sessions: DailyStudyLog["sessions"];
  liveSeconds: number;
} {
  const dayLog = profile.studyLogs?.[dateKey];
  const baseTotal = dayLog?.totalSeconds ?? 0;
  const bySubject: Record<string, number> = { ...(dayLog?.bySubject ?? {}) };
  const sessions = dayLog?.sessions ?? [];

  const liveSeconds = getLiveElapsedSeconds(profile.activeTimer, nowMs);
  if (liveSeconds > 0 && profile.activeTimer?.subjectId) {
    const sid = profile.activeTimer.subjectId;
    bySubject[sid] = (bySubject[sid] ?? 0) + liveSeconds;
  }

  return {
    totalSeconds: baseTotal + liveSeconds,
    bySubject,
    sessions,
    liveSeconds,
  };
}

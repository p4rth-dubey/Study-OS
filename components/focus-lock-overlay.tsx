/** Focus Lock Guard & Approved Educational YouTube Hub.
 * Active across all /app/* routes whenever the student's study timer is running
 * with Focus Lock enabled:
 * - Guards tab/app close via `beforeunload`
 * - Tracks tab/app switches (`visibilitychange`) as distractions
 * - Requests Screen Wake Lock & Fullscreen mode
 * - Embeds a strict whitelist of Educational YouTube channels inside the app */
"use client";

import { useEffect, useState } from "react";
import { useTracker, todayString } from "../lib/storage";
import { formatDurationClock, getTodayStudySummary } from "../lib/study-timer";
import {
  EDU_YOUTUBE_CHANNELS,
  getEmbedUrlForChannel,
  type EduYouTubeChannel,
} from "../lib/edu-youtube";

const CATEGORIES = ["All", "CBSE 9-10", "JEE / NEET", "General & Science", "UPSC / Govt"] as const;

export function EduYouTubeModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [selected, setSelected] = useState<EduYouTubeChannel>(EDU_YOUTUBE_CHANNELS[0]);

  if (!open) return null;

  const filtered =
    category === "All"
      ? EDU_YOUTUBE_CHANNELS
      : EDU_YOUTUBE_CHANNELS.filter((c) => c.category === category);

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Approved Educational YouTube Channels"
    >
      <div className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-[22px] bg-[#111] ring-1 ring-white/15 shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#ef4444]/15 text-[16px] ring-1 ring-[#ef4444]/30">
              📺
            </span>
            <div>
              <h2 className="text-[15px] font-semibold text-white">
                Educational YouTube (Whitelisted Channels Only)
              </h2>
              <p className="text-[11.5px] text-[#888]">
                Distraction-free lectures — non-educational videos &amp; feeds are blocked during Focus Lock
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white/10 px-4 py-1.5 text-[12.5px] font-semibold text-white hover:bg-white/20"
          >
            ✕ Close Player
          </button>
        </div>

        {/* Category filter */}
        <div className="flex flex-wrap gap-1.5 border-b border-white/[0.06] bg-[#0c0c0c] px-4 py-2.5 sm:px-6">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition-colors ${
                category === cat
                  ? "bg-white text-black"
                  : "bg-white/[0.06] text-[#aaa] hover:bg-white/[0.12] hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Main split: Channel list + Embedded Player */}
        <div className="grid flex-1 overflow-hidden lg:grid-cols-12">
          <div className="max-h-52 space-y-1.5 overflow-y-auto border-b border-white/[0.06] p-3 lg:col-span-4 lg:max-h-[65dvh] lg:border-r lg:border-b-0">
            {filtered.map((ch) => {
              const active = selected.id === ch.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setSelected(ch)}
                  className={`w-full rounded-[12px] p-3 text-left ring-1 transition-all ${
                    active
                      ? "bg-white/[0.1] ring-white/30"
                      : "bg-[#171717] ring-white/[0.05] hover:bg-[#1e1e1e]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-white">
                      {ch.name}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold"
                      style={{
                        backgroundColor: `${ch.badgeColor}20`,
                        color: ch.badgeColor,
                      }}
                    >
                      {ch.category}
                    </span>
                  </div>
                  <p className="mt-1 text-[11.5px] text-[#888] leading-snug">
                    {ch.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col bg-black p-3 sm:p-4 lg:col-span-8">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-white">
                Now Playing: <span className="text-[#4ade80]">{selected.name}</span>
              </p>
              <span className="rounded-full bg-[#22c55e]/15 px-2.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#4ade80]">
                ✓ Approved Channel
              </span>
            </div>
            <div className="relative aspect-video w-full overflow-hidden rounded-[14px] bg-[#090909] ring-1 ring-white/10">
              <iframe
                key={selected.id}
                src={getEmbedUrlForChannel(selected)}
                title={`${selected.name} Educational Lectures`}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>
            <p className="mt-2.5 text-[11.5px] text-[#666]">
              Tip: Use the playlist icon in the top-right of the video player to browse recent lectures from {selected.name}.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function FocusLockOverlay() {
  const store = useTracker();
  const { profile } = store;
  const activeTimer = profile?.activeTimer ?? null;
  const isRunning = Boolean(activeTimer?.running);
  const isLocked = Boolean(isRunning && activeTimer?.focusLock);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [ytOpen, setYtOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [switchAlert, setSwitchAlert] = useState(false);

  // Live 1s tick for the Focus Lock HUD
  useEffect(() => {
    if (!isLocked) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isLocked]);

  // 1. Prevent accidental tab close / PWA quit while timer is running
  useEffect(() => {
    if (!isRunning) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "Your study timer is still running. Stop the timer before leaving StudyOS.";
      return e.returnValue;
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isRunning]);

  // 2. Track fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    onFsChange();
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // 3. Detect leaving the tab/PWA during Focus Lock
  useEffect(() => {
    if (!isLocked) {
      setSwitchAlert(false);
      return;
    }
    const handleVisibility = () => {
      if (document.hidden) {
        store.incrementFocusDistraction();
        setSwitchAlert(true);
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [isLocked]); // eslint-disable-line react-hooks/exhaustive-deps

  // 4. Keep screen awake while Focus Lock is active
  useEffect(() => {
    if (!isLocked || typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    let sentinel: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const wl = await (
          navigator as unknown as {
            wakeLock: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
          }
        ).wakeLock.request("screen");
        if (!cancelled) sentinel = wl;
        else wl.release().catch(() => {});
      } catch {
        // Wake Lock not supported or blocked by battery saver
      }
    };
    acquire();

    return () => {
      cancelled = true;
      sentinel?.release().catch(() => {});
    };
  }, [isLocked]);

  if (!profile || !isLocked) return null;

  const summary = getTodayStudySummary(profile, todayString(), nowMs);
  const distractions = activeTimer?.distractions ?? 0;

  const enterFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore if browser blocks programmatic fullscreen
    }
  };

  const handleStopAndUnlock = async () => {
    store.pauseStudyTimer();
    setYtOpen(false);
    setSwitchAlert(false);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore
    }
  };

  return (
    <>
      {/* Persistent Top Focus Lock Bar */}
      <div className="sticky top-0 z-[85] border-b border-[#a855f7]/30 bg-[#0d0718]/95 px-3 py-2.5 backdrop-blur-xl sm:px-6 lg:pl-68">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#a855f7]/20 px-2.5 py-1 font-mono text-[11px] font-bold text-[#d8b4fe] ring-1 ring-[#a855f7]/40">
              🔒 FOCUS LOCKED
            </span>
            <span className="tnum font-mono text-[15px] font-bold text-white">
              {formatDurationClock(summary.totalSeconds)}
            </span>
            <span className="text-[12.5px] font-medium text-[#ccc]">
              {activeTimer?.subjectName}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold ${
                distractions === 0
                  ? "bg-[#22c55e]/15 text-[#4ade80]"
                  : "bg-[#f59e0b]/15 text-[#fbbf24]"
              }`}
            >
              {distractions === 0 ? "0 switches" : `${distractions} app switch${distractions > 1 ? "es" : ""}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setYtOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#ef4444]/15 px-3.5 py-1.5 text-[12px] font-semibold text-[#fca5a5] ring-1 ring-[#ef4444]/35 hover:bg-[#ef4444]/25"
            >
              📺 Edu YouTube
            </button>
            {!isFullscreen && (
              <button
                type="button"
                onClick={enterFullscreen}
                className="rounded-full bg-white/[0.08] px-3 py-1.5 text-[12px] font-semibold text-white ring-1 ring-white/15 hover:bg-white/[0.15]"
              >
                ⛶ Fullscreen
              </button>
            )}
            <button
              type="button"
              onClick={handleStopAndUnlock}
              className="rounded-full bg-[#f59e0b] px-3.5 py-1.5 text-[12px] font-semibold text-black hover:bg-[#fbbf24]"
            >
              ⏹ Stop Timer &amp; Unlock
            </button>
          </div>
        </div>

        {switchAlert && (
          <div className="mx-auto mt-2 flex max-w-6xl items-center justify-between gap-2 rounded-xl bg-[#f59e0b]/15 px-3 py-1.5 text-[12px] text-[#fbbf24] ring-1 ring-[#f59e0b]/30">
            <span>
              ⚠️ You switched away from StudyOS during Focus Lock. Stay locked in until your timer finishes!
            </span>
            <button
              type="button"
              onClick={() => setSwitchAlert(false)}
              className="shrink-0 font-semibold text-white hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      <EduYouTubeModal open={ytOpen} onClose={() => setYtOpen(false)} />
    </>
  );
}

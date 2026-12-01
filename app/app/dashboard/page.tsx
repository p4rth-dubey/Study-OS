/** Dashboard - greeting band, live stats, subject pace cards, Today's list.
 * Entrances + count-ups via GSAP primitives; no scroll-jacking. */
"use client";

import Link from "next/link";
import { useTracker } from "../../../lib/storage";
import { getSubjects, getSubjectsForProfile } from "../../../lib/chapters";
import { getStageKeys } from "../../../lib/stages";
import { EXAM_REGISTRY } from "../../../lib/exams/registry";
import { getOrderedSubjectPaces } from "../../../lib/planner";
import { calculateSubjectAnalytics } from "../../../lib/insights";
import { CountUp, Reveal } from "../../../lib/motion";
import { celebrate } from "../../../lib/celebrate";
import { Card, CircleChart, EmptyNotice, PrimaryButton, SpotCard, StatusTag } from "../../../components/tracker-ui";
import { getDailyQuote } from "../../../lib/quotes";
import ThemeSwitcher from "../../../components/theme-switcher";
import FounderBadge from "../../../components/dev/FounderBadge";
import StudyTimerAndFriends from "../../../components/study-timer-friends";

export default function DashboardPage() {
  const store = useTracker();
  const { profile, ready } = store;
  if (!ready) return null;
  if (!profile)
    return (
      <EmptyNotice
        title="No student yet"
        copy="Add your first student to start tracking exam preparation."
        action={
          <Link href="/app/onboarding">
            <PrimaryButton small>Get started</PrimaryButton>
          </Link>
        }
      />
    );

  const subjects = getSubjectsForProfile(profile);
  const paces = getOrderedSubjectPaces(profile, subjects);
  const analyticsById = Object.fromEntries(
    subjects.map((s) => [s.id, calculateSubjectAnalytics(profile, s)]),
  );
  const stageKeys = getStageKeys(profile.targetExam || profile.grade);
  const stageCount = stageKeys.length;

  const totalStages = paces.reduce((n, p) => n + p.totalStages, 0);
  const doneStages = paces.reduce((n, p) => n + p.completedStages, 0);
  const overall = totalStages > 0 ? Math.round((doneStages / totalStages) * 100) : 0;
  const withDates = paces.filter((p) => p.daysLeft !== null && !p.isPastExam);
  const nearest = withDates.length > 0 ? Math.min(...withDates.map((p) => p.daysLeft as number)) : null;

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const quote = getDailyQuote();

  return (
    <div className="space-y-4 lg:space-y-5">
      {profile.v6PreResourceNoticeNeeded && (
        <Banner
          copy="Class 9 stage update: CBQ/PYQ/Exemplar tracking was removed -” no official material exists for the new edition. Prior progress was archived in Settings."
          cta="Got it"
          onCta={() => store.dismissNotice("v6PreResourceNoticeNeeded")}
        />
      )}
      {profile.v5NoticeNeeded && (
        <Banner
          copy="Your Class 9 books moved to the new NCERT edition. Old chapter tracking was archived -” please re-check your exam syllabus."
          cta="Got it"
          onCta={() => store.dismissNotice("v5NoticeNeeded")}
        />
      )}
      {!profile.v6PreResourceNoticeNeeded && !profile.v5NoticeNeeded && profile.needsSyllabusConfirmation && (
        <Banner
          copy="Confirm your exam syllabus for accurate pace tracking."
          cta="Review syllabus"
          link="/app/settings"
        />
      )}
      {!profile.needsSyllabusConfirmation && store.shouldNudgeBackup() && (
        <Banner
          copy="Progress lives only on this device. Save it to a file so a lost phone doesn't mean lost prep."
          cta="Save progress"
          link="/app/settings"
        />
      )}

      {/* Hero band */}
      <Reveal>
        <section className="relative overflow-hidden rounded-[20px] bg-[#141414] p-5 ring-1 ring-white/[0.06] sm:p-7 lg:p-8">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-24 right-[-60px] h-56 w-56 rounded-full opacity-[0.14] blur-[90px] transition-colors duration-500"
            style={{ background: "var(--theme-gradient, linear-gradient(135deg, #6a4cf5, #d44df0))" }}
          />
          <div className="relative flex flex-wrap items-center gap-4 sm:gap-5 lg:gap-8">
            <CircleChart pct={overall} size={88} sub="complete" />
            <div className="min-w-[180px] flex-1">
              {(() => {
                const examConfig = profile.targetExam ? EXAM_REGISTRY[profile.targetExam] : null;
                const streamTitle = examConfig?.shortName ?? `Class ${profile.grade}`;
                return (
                  <p className="font-mono text-[11px] tracking-[0.08em] text-[#777] uppercase">
                    {greeting} · {streamTitle}
                  </p>
                );
              })()}
              <h1 className="display-tight tnum mt-1 text-[26px] break-words sm:text-[38px]">
                {profile.name}&apos;s prep is <CountUp to={overall} suffix="%" /> there.
              </h1>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <span className="tnum rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-semibold ring-1 ring-white/[0.07]">
                  {Math.round(doneStages)}/{totalStages} stages
                </span>
                {nearest !== null && (
                  <span className="tnum rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-semibold ring-1 ring-white/[0.07]">
                    nearest exam {nearest}d
                  </span>
                )}
                <span className="rounded-full bg-white/[0.07] px-3 py-1.5 text-[12px] font-semibold ring-1 ring-white/[0.07]">
                  {stageCount} stages/chapter
                </span>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
              {(profile.targetExam === "jee-main" || profile.targetExam === "jee-advanced") && (
                <Link href="/app/jee" className="relative w-full sm:w-auto">
                  <span className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#0284c7] px-5 text-sm font-semibold text-white transition-transform hover:scale-[1.03] active:scale-[0.98] sm:w-auto">
                    JEE Command Center →
                  </span>
                </Link>
              )}
              {profile.targetExam === "neet-ug" && (
                <Link href="/app/neet" className="relative w-full sm:w-auto">
                  <span className="inline-flex h-12 w-full items-center justify-center rounded-full bg-[#10b981] px-5 text-sm font-semibold text-white transition-transform hover:scale-[1.03] active:scale-[0.98] sm:w-auto">
                    NEET Command Center →
                  </span>
                </Link>
              )}
              <Link href="/app/chapters" className="relative w-full sm:w-auto">
                <span className="inline-flex h-12 w-full items-center justify-center rounded-full bg-white px-6 text-sm font-medium text-black transition-transform hover:scale-[1.03] active:scale-[0.98] sm:w-auto">
                  Continue studying
                </span>
              </Link>
            </div>
          </div>
        </section>
      </Reveal>

      {/* Motivational Quote & Atmosphere Panel */}
      <Reveal delay={0.03}>
        <div className="relative overflow-hidden rounded-[20px] bg-gradient-to-r from-white/[0.04] via-[#141414] to-white/[0.02] p-4.5 ring-1 ring-white/[0.07] sm:p-5">
          <div
            aria-hidden
            className="pointer-events-none absolute -left-12 -top-12 h-36 w-36 rounded-full opacity-[0.15] blur-[55px] transition-colors duration-500"
            style={{ background: "var(--theme-gradient, linear-gradient(135deg, #6a4cf5, #d44df0))" }}
          />
          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-[18px] ring-1 ring-white/10" aria-hidden="true">
                ✨
              </span>
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--theme-highlight,#a855f7)]">
                    Daily Spark · Mindset
                  </span>
                  <span className="text-[11px] text-[#555]">•</span>
                  <span className="text-[11px] text-[#777]">Steady daily motivation</span>
                </div>
                <p className="text-[14px] sm:text-[15px] font-medium text-[#eee] italic leading-relaxed">
                  &ldquo;{quote.quote}&rdquo;
                </p>
                <p className="mt-1 text-[12px] font-semibold text-[#aaa]">
                  — {quote.author} <span className="text-[#666] font-normal">({quote.role})</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <FounderBadge small />
              <span className="text-[11px] font-mono text-[#666] uppercase tracking-wider hidden md:inline">Theme</span>
              <ThemeSwitcher compact />
            </div>
          </div>
        </div>
      </Reveal>

      {/* Whole-Day Study Timer & Friends */}
      <Reveal delay={0.04}>
        <StudyTimerAndFriends />
      </Reveal>

      {/* Subjects */}
      <div>
        <Reveal>
          <div className="mb-2.5 flex items-baseline justify-between">
            <h2 className="text-[15px] font-semibold tracking-tight lg:text-[17px]">
              Subject preparation
            </h2>
            <span className="font-mono text-[12px] text-[#666]">01</span>
          </div>
        </Reveal>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {paces.map((p, i) => (
            <Reveal key={p.subjectId} delay={Math.min(i * 0.07, 0.21)}>
              <Link href={`/app/chapters?subject=${p.subjectId}`} className="block h-full">
                <SpotCard className="h-full rounded-[20px] bg-[#141414] ring-1 ring-white/[0.06] transition-all duration-300 hover:-translate-y-1 hover:bg-[#181818] hover:ring-white/[0.14]">
                <div className="p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[16px] font-semibold tracking-tight">{p.subjectName}</p>
                    <StatusTag color={p.statusColor} label={p.statusLabel} />
                  </div>
                  <p className="tnum mt-1.5 font-mono text-[11px] tracking-[0.08em] text-[#777] uppercase">
                    {p.examDate
                      ? `Exam ${new Date(p.examDate + "T12:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" }).toUpperCase()}`
                      : "No exam date"}
                    {p.daysLeft !== null && !p.isPastExam && p.remainingStages > 0
                      ? ` · ${p.daysLeft}d left`
                      : ""}
                  </p>
                  <div className="mt-3 flex items-center gap-4">
                    <CircleChart pct={p.completionPercentage} size={84} />
                    <div className="min-w-0">
                      {p.totalStages === 0 ? (
                        <p className="text-[15px] font-semibold">No chapters in exam</p>
                      ) : p.remainingStages === 0 ? (
                        <p className="text-[15px] font-semibold">All 100% completed</p>
                      ) : (
                        <>
                          <p className="tnum text-[26px] leading-none font-bold">
                            {Math.round(p.remainingStages)}
                            <span className="ml-1 align-middle text-[12px] font-medium text-[#999]">stages left</span>
                          </p>
                          <p className="tnum mt-1.5 text-[13px] text-[#999]">
                            {p.scopedChapterCount} chapters ·{" "}
                            <strong className="text-white">{p.requiredPace}/day</strong> needed
                          </p>
                        </>
                      )}
                      {p.isPastExam && p.remainingStages > 0 && (
                        <p className="mt-1 text-[12.5px] text-[#999]">Update datesheet in Settings.</p>
                      )}
                    </div>
                  </div>
                  {p.totalStages > 0 && (
                    <div className="bar-shimmer mt-3 h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                      <div
                        className="h-full rounded-full bg-white transition-[width] duration-700"
                        style={{ width: `${p.completionPercentage}%` }}
                      />
                    </div>
                  )}
                  {p.totalStages > 0 && (
                    <div className="mt-2.5 flex items-center gap-1.5" aria-label="Per-stage progress">
                      {analyticsById[p.subjectId].stageBreakdown.map((s) => (
                        <span
                          key={s.key}
                          title={`${s.label}: ${s.pct}%`}
                          style={{ width: `${100 / Math.max(1, analyticsById[p.subjectId].stageBreakdown.length)}%` }}
                          className={`h-1.5 rounded-full ${
                            s.pct >= 100 ? "bg-[#22c55e]" : s.pct > 0 ? "bg-[#f59e0b]" : "bg-white/[0.12]"
                          }`}
                        />
                      ))}
                      <span className="ml-1 shrink-0 text-[11px] text-[#666]">stages</span>
                    </div>
                  )}
                </div>
                </SpotCard>
              </Link>
            </Reveal>
          ))}
        </div>
      </div>

      {/* Today's list */}
      <Reveal>
        <Card>
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[15px] font-semibold tracking-tight lg:text-[17px]">
              Today&apos;s list
            </h2>
            <span className="font-mono text-[12px] text-[#666]">02</span>
          </div>
          <div className="mt-1 flex justify-end">
            <Link href="/app/todo" className="shrink-0 text-[13px] font-medium text-[#0099ff] hover:underline">
              Open to-do &rarr;
            </Link>
          </div>
          {(profile.todos ?? []).filter((t) => !t.done).length === 0 ? (
            <div className="mt-3 flex min-h-[64px] flex-col items-center justify-center gap-2 rounded-[12px] bg-[#1c1c1c] px-4 py-4 text-center ring-1 ring-white/[0.05]">
              <p className="text-[14px] text-[#999]">Nothing on the list. Add today&apos;s three.</p>
              <Link href="/app/todo" className="inline-flex h-10 items-center rounded-full bg-white px-5 text-[13px] font-medium text-black">
                Create tasks
              </Link>
            </div>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {(profile.todos ?? [])
                .filter((t) => !t.done)
                .slice(0, 3)
                .map((t) => (
                  <li
                    key={t.id}
                    className="flex min-h-[56px] items-center gap-3 rounded-[12px] bg-[#1c1c1c] px-3.5 py-2.5 ring-1 ring-white/[0.05]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        store.toggleTodo(t.id);
                        celebrate("stage");
                      }}
                      aria-label={`Complete ${t.text}`}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-2 ring-white/25 transition-all hover:ring-white/50 active:scale-90"
                    />
                    <p className="min-w-0 flex-1 truncate text-[14px] font-medium">{t.text}</p>
                  </li>
                ))}
          </ul>
        )}
      </Card>
      </Reveal>

      {/* Multi-Exam Platform & AI Practice Lab */}
      <Reveal>
        <div className="mb-2.5 flex items-baseline justify-between">
          <h2 className="text-[15px] font-semibold tracking-tight lg:text-[17px]">
            Platform modules & AI Practice
          </h2>
          <span className="font-mono text-[12px] text-[#666]">03</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Link href="/app/practice" className="block">
            <SpotCard className="h-full rounded-[18px] bg-[#141414] p-4 ring-1 ring-white/[0.06] transition-all hover:bg-[#181818] hover:ring-white/[0.12]">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#22c55e]/15 text-[#4ade80] font-bold text-[15px]">
                  ⚡
                </span>
                <span className="font-mono text-[11px] text-[#4ade80]">CBT Engine</span>
              </div>
              <p className="mt-3 text-[15px] font-semibold text-white">AI Practice Lab</p>
              <p className="mt-1 text-[12.5px] text-[#888] leading-relaxed">
                Take timed CBT mock tests, authentic PYQ drills, and get step-by-step explanations.
              </p>
            </SpotCard>
          </Link>

          <Link href="/app/exams" className="block">
            <SpotCard className="h-full rounded-[18px] bg-[#141414] p-4 ring-1 ring-white/[0.06] transition-all hover:bg-[#181818] hover:ring-white/[0.12]">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0099ff]/15 text-[#38bdf8] font-bold text-[15px]">
                  🏛
                </span>
                <span className="font-mono text-[11px] text-[#38bdf8]">12 Exams</span>
              </div>
              <p className="mt-3 text-[15px] font-semibold text-white">Multi-Exam Hub</p>
              <p className="mt-1 text-[12.5px] text-[#888] leading-relaxed">
                Syllabi, marking schemes, and blueprints for CBSE 9-12, JEE, NEET, UPSC, and SSC.
              </p>
            </SpotCard>
          </Link>

          <Link href="/app/updates" className="block">
            <SpotCard className="h-full rounded-[18px] bg-[#141414] p-4 ring-1 ring-white/[0.06] transition-all hover:bg-[#181818] hover:ring-white/[0.12]">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f59e0b]/15 text-[#fbbf24] font-bold text-[15px]">
                  📢
                </span>
                <span className="font-mono text-[11px] text-[#fbbf24]">Deadlines</span>
              </div>
              <p className="mt-3 text-[15px] font-semibold text-white">Exam Updates</p>
              <p className="mt-1 text-[12.5px] text-[#888] leading-relaxed">
                Admit cards, official circulars, datesheet announcements, and application deadlines.
              </p>
            </SpotCard>
          </Link>

          <Link href="/app/scholarships" className="block">
            <SpotCard className="h-full rounded-[18px] bg-[#141414] p-4 ring-1 ring-white/[0.06] transition-all hover:bg-[#181818] hover:ring-white/[0.12]">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#a855f7]/15 text-[#c084fc] font-bold text-[15px]">
                  🎓
                </span>
                <span className="font-mono text-[11px] text-[#c084fc]">NSP & DST</span>
              </div>
              <p className="mt-3 text-[15px] font-semibold text-white">Scholarship Finder</p>
              <p className="mt-1 text-[12.5px] text-[#888] leading-relaxed">
                Pre-Matric, Post-Matric, and STEM grants with direct government application links.
              </p>
            </SpotCard>
          </Link>

          <Link href="/app/current-affairs" className="block sm:col-span-2 lg:col-span-2">
            <SpotCard className="h-full rounded-[18px] bg-[#141414] p-4 ring-1 ring-white/[0.06] transition-all hover:bg-[#181818] hover:ring-white/[0.12]">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white font-bold text-[15px]">
                  📰
                </span>
                <span className="font-mono text-[11px] text-[#aaa]">Daily Feed</span>
              </div>
              <p className="mt-3 text-[15px] font-semibold text-white">Current Affairs & Daily 5-Q Quiz</p>
              <p className="mt-1 text-[12.5px] text-[#888] leading-relaxed">
                Daily news digests tailored for competitive exams with instant mini-quiz drills and flashcards.
              </p>
            </SpotCard>
          </Link>
        </div>
      </Reveal>

      {profile.grade === 10 && (
      <Reveal>
        <div className="mb-2.5 flex items-baseline justify-between">
          <h2 className="text-[15px] font-semibold tracking-tight lg:text-[17px]">
            CBSE news - Class 10
          </h2>
          <span className="font-mono text-[12px] text-[#666]">04</span>
        </div>
        <Card>
          <div className="flex items-center gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.07] ring-1 ring-white/10">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-[#999]">
                <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.7 21a2 2 0 01-3.4 0" />
              </svg>
            </span>
            <div>
              <p className="text-[15px] font-semibold tracking-tight">Board updates, soon</p>
              <p className="mt-0.5 text-[13px] text-[#999]">
                Datesheets, syllabus notices, and paper patterns will land here. Nothing yet - check back soon.
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            {[
              { label: "Datesheets", href: "https://www.cbse.gov.in/cbsenew/datesheet.html" },
              { label: "Syllabus and circulars", href: "https://cbseacademic.nic.in/" },
              { label: "Results", href: "https://results.cbse.nic.in/" },
            ].map((c) => (
              <a
                key={c.label}
                href={c.href}
                target="_blank"
                rel="noopener"
                className="group flex min-h-[52px] items-center justify-between gap-2 rounded-[12px] bg-[#1c1c1c] px-4 ring-1 ring-white/[0.06] transition-colors hover:bg-[#222]"
              >
                <span className="text-[13.5px] font-medium">{c.label}</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-[#777] transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white">
                  <path d="M7 17L17 7M8 7h9v9" />
                </svg>
              </a>
            ))}
          </div>
          <p className="mt-3 text-[12px] text-[#666]">
            Official CBSE channels. Open outside the app and need internet.
          </p>
        </Card>
      </Reveal>
      )}
    </div>
  );
}

function Banner({ copy, cta, onCta, link }: { copy: string; cta: string; onCta?: () => void; link?: string }) {
  const btn = (
    <span className="inline-flex h-9 shrink-0 items-center rounded-full bg-white px-4 text-[13px] font-medium text-black">
      {cta}
    </span>
  );
  return (
    <div className="flex items-center justify-between gap-3 rounded-[15px] bg-[#1c1c1c] p-4 ring-1 ring-white/10">
      <p className="text-[13px] leading-relaxed text-[#ccc]">{copy}</p>
      {link ? <Link href={link}>{btn}</Link> : <button type="button" onClick={onCta}>{btn}</button>}
    </div>
  );
}

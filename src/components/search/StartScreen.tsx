"use client";

// 첫 화면에서 검색창 아래에 까는 것. 검색어를 떠올리기 전에 눌러 볼 거리를 먼저 보여 준다
// 스크롤 없이 한 화면에 들어가도록 두 덩어리로만 둔다
// 1. 처지 바로가기: 누르면 그 조건(+ 고른 지역)으로 바로 찾는다
// 2. 공고 목록 카드: 곧 마감 / 새로 접수 / 많이 찾는 혜택을 탭으로 바꿔 가며 4줄만.
//    화면 높이가 낮거나 좁으면 3줄, 아주 낮으면 2줄로 줄인다
//    곧 마감·새로 접수는 위 지역 탭줄에서 고른 지역과 전국 공고만 보여 준다. 비어 있는 탭은 그리지 않는다
import { useState, type ReactNode } from "react";
import type { PopularNotice } from "@/db/homeData";
import { daysBetween } from "@/domain/date/daysBetween";
import type { IsoDate, Notice } from "@/domain/notice/notice";
import { formatDDay } from "@/domain/notice/noticeStatus";
import { startPicksOf } from "@/domain/notice/startPicks";
import type { RegionCode } from "@/domain/search/conditionValues";
import { EMPTY_CONDITIONS, type SearchConditions } from "@/domain/search/conditions";

// 조회수를 모를 때(샘플 데이터) 대신 보여 주는 예시 검색어
const EXAMPLES = ["서울 카페 인테리어", "창업 지원금", "부산 대학생 월세", "40대 재취업 교육"];

const ROWS = 4;
// 줄 순서별로 숨길 화면 조건 (3번째: 아주 낮은 화면, 4번째: 낮거나 좁은 화면)
const ROW_HIDE = ["", "", "[@media(max-height:700px)]:hidden", "max-sm:hidden [@media(max-height:840px)]:hidden"];

// 선 아이콘 (24×24, 굵기 1.75)
const ICONS: Record<string, ReactNode> = {
  youth: (
    <>
      <circle cx="12" cy="7.5" r="3.5" />
      <path d="M5 20c.6-3.9 3.4-6.5 7-6.5s6.4 2.6 7 6.5" />
    </>
  ),
  senior: (
    <>
      <circle cx="10" cy="6.5" r="3" />
      <path d="M4.5 20c.5-3.6 2.6-6 5.5-6 1.6 0 3 .7 3.9 2" />
      <path d="M17 11.5c1.4 0 2 .8 2 2V21" />
    </>
  ),
  parent: (
    <>
      <path d="M4 10h11a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5Z" />
      <path d="M15 10V6.5A2.5 2.5 0 0 1 17.5 4H19" />
      <circle cx="7" cy="19" r="1.75" />
      <circle cx="13" cy="19" r="1.75" />
    </>
  ),
  disabled: (
    <>
      <circle cx="11" cy="4.5" r="2" />
      <path d="M11 8v6h5l2.5 5" />
      <path d="M8 10.5a5.5 5.5 0 1 0 7.2 7.2" />
    </>
  ),
  lowincome: (
    <>
      <rect x="3.5" y="6.5" width="17" height="12" rx="2.5" />
      <path d="M3.5 10.5h17" />
      <path d="M15.5 14.5h2" />
    </>
  ),
  startup: (
    <>
      <path d="M9 18h6" />
      <path d="M10 21h4" />
      <path d="M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />
    </>
  ),
  job: (
    <>
      <rect x="3.5" y="7.5" width="17" height="12" rx="2.5" />
      <path d="M9 7.5V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v1.5" />
      <path d="M3.5 12.5h17" />
    </>
  ),
  house: (
    <>
      <path d="M4 11 12 4l8 7" />
      <path d="M6 9.5V20h12V9.5" />
      <path d="M10 20v-5h4v5" />
    </>
  ),
};

// 처지 바로가기: 화면 이름과 그때 넣을 조건
const SHORTCUTS: { key: string; label: string; conditions: Partial<SearchConditions> }[] = [
  { key: "youth", label: "청년", conditions: { age: "youth" } },
  { key: "senior", label: "어르신", conditions: { age: "senior" } },
  { key: "parent", label: "출산·육아", conditions: { target: "parent" } },
  { key: "disabled", label: "장애인", conditions: { target: "disabled" } },
  { key: "lowincome", label: "저소득", conditions: { target: "lowincome" } },
  { key: "startup", label: "창업", conditions: { topics: ["startup"] } },
  { key: "job", label: "일자리", conditions: { topics: ["job"] } },
  { key: "house", label: "주거", conditions: { topics: ["house"] } },
];

type FeedKey = "closing" | "new" | "popular";

interface FeedRow {
  key: string;
  badge: ReactNode;
  title: string;
  sub?: string;
  onClick: () => void;
}

interface StartScreenProps {
  notices: Notice[];
  region: RegionCode | null;
  today: IsoDate | null;
  popular?: PopularNotice[];
  onSearch: (text: string) => void;
  onApply: (conditions: SearchConditions) => void;
  onOpenNotice: (id: string) => void;
  onShowAll: () => void;
}

const shortDate = (date: IsoDate) => `${Number(date.slice(5, 7))}.${Number(date.slice(8, 10))}`;

export default function StartScreen({
  notices,
  region,
  today,
  popular = [],
  onSearch,
  onApply,
  onOpenNotice,
  onShowAll,
}: StartScreenProps) {
  const [chosen, setChosen] = useState<FeedKey>("closing");
  const picks = today ? startPicksOf(notices, region, today) : null;

  // label은 탭 이름, listLabel은 화면 낭독기가 읽는 목록 이름
  const feeds: { key: FeedKey; label: string; listLabel: string; rows: FeedRow[] }[] = [
    {
      key: "closing" as const,
      label: "곧 마감",
      listLabel: "곧 마감",
      rows: (picks?.closingSoon ?? []).map((notice) => ({
        key: notice.id,
        badge: <span className="font-bold text-danger">{formatDDay(daysBetween(today!, notice.applyEnd!))}</span>,
        title: notice.title,
        sub: notice.org,
        onClick: () => onOpenNotice(notice.id),
      })),
    },
    {
      key: "new" as const,
      label: "새로 접수",
      listLabel: "새로 접수 시작",
      rows: (picks?.newlyOpened ?? []).map((notice) => ({
        key: notice.id,
        badge: <span className="text-primary">{shortDate(notice.applyStart!)} 시작</span>,
        title: notice.title,
        sub: notice.org,
        onClick: () => onOpenNotice(notice.id),
      })),
    },
    {
      key: "popular" as const,
      label: popular.length > 0 ? "많이 찾는" : "이렇게 찾기",
      listLabel: popular.length > 0 ? "많이 찾는 혜택" : "예시 검색어",
      rows:
        popular.length > 0
          ? popular.map((notice, i) => ({
              key: notice.id,
              badge: <span className="font-bold text-ink-2">{i + 1}</span>,
              title: notice.title,
              onClick: () => onOpenNotice(notice.id),
            }))
          : EXAMPLES.map((example) => ({
              key: example,
              badge: (
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" className="size-4 text-muted">
                  <circle cx="9" cy="9" r="5.75" stroke="currentColor" strokeWidth="1.75" />
                  <path d="m13.25 13.25 3.5 3.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
                </svg>
              ),
              title: example,
              onClick: () => onSearch(example),
            })),
    },
  ].filter((feed) => feed.rows.length > 0);
  const active = feeds.find((feed) => feed.key === chosen) ?? feeds[0];

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 pt-4 pb-6 motion-safe:animate-fade-in sm:gap-5 sm:pt-5">
      {/* 처지 바로가기 */}
      <ul aria-label="처지별 바로가기" className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {SHORTCUTS.map((shortcut, i) => (
          <li key={shortcut.key} className="motion-safe:animate-rise" style={{ animationDelay: `${120 + i * 40}ms` }}>
            <button
              type="button"
              onClick={() => onApply({ ...EMPTY_CONDITIONS, region, ...shortcut.conditions })}
              className="flex w-full flex-col items-center gap-1 rounded-lg bg-surface py-2 text-ink shadow-sm sm:gap-1.5 sm:py-2.5 transition-shadow hover:text-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="flex size-8 items-center justify-center rounded-full bg-primary-tint text-primary sm:size-9">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-5"
                >
                  {ICONS[shortcut.key]}
                </svg>
              </span>
              <span className="text-[13px] font-medium whitespace-nowrap sm:text-sm">{shortcut.label}</span>
            </button>
          </li>
        ))}
      </ul>

      {/* 공고 목록 카드: 탭으로 목록을 바꾼다 */}
      {active && (
        <section aria-label="지원사업 둘러보기" className="overflow-hidden rounded-lg bg-surface shadow-sm">
          <div role="group" aria-label="목록 고르기" className="flex items-center gap-1 border-b border-line px-2 pt-1">
            {feeds.map((feed) => {
              const selected = feed.key === active.key;
              return (
                <button
                  key={feed.key}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setChosen(feed.key)}
                  className={`relative h-11 px-3 text-[15px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-primary ${
                    selected
                      ? "font-bold text-ink after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  {feed.label}
                </button>
              );
            })}
          </div>
          <ul aria-label={active.listLabel} className="divide-y divide-line">
            {active.rows.slice(0, ROWS).map((row, i) => (
              <li key={row.key} className={ROW_HIDE[i] ?? ""}>
                <button
                  type="button"
                  onClick={row.onClick}
                  className="flex h-[52px] w-full items-center gap-3 px-4 text-left hover:bg-primary-tint/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="flex w-16 shrink-0 items-center text-xs tabular-nums">{row.badge}</span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 text-[15px] font-medium text-ink">{row.title}</span>
                    {row.sub && <span className="line-clamp-1 text-xs text-muted">{row.sub}</span>}
                  </span>
                  <span aria-hidden="true" className="text-muted">
                    ›
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={onShowAll}
            className="flex h-11 w-full items-center justify-center border-t border-line text-sm text-ink-2 hover:bg-primary-tint/40 hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
          >
            {picks ? `접수 중 ${picks.openCount.toLocaleString()}건 ` : ""}전체 지원사업 보기 ›
          </button>
        </section>
      )}
    </div>
  );
}

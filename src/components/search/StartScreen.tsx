"use client";

// 첫 화면에서 검색창 아래에 까는 것. 검색어를 떠올리기 전에 눌러 볼 거리를 먼저 보여 준다
// 1. 처지 바로가기: 누르면 그 조건(+ 고른 지역)으로 바로 찾는다
// 2. 곧 마감: 마감 7일 안의 접수 중 공고 (가로로 넘긴다)
// 3. 새로 접수 시작: 최근 7일 안에 접수를 시작한 공고
// 4. 많이 찾는 혜택: 출처 사이트 조회수 상위 (없으면 예시 검색어)
// 2·3은 위 지역 탭줄에서 고른 지역과 전국 공고만 보여 준다. 비어 있는 구역은 그리지 않는다
import type { ReactNode } from "react";
import type { PopularNotice } from "@/db/homeData";
import { daysBetween } from "@/domain/date/daysBetween";
import type { IsoDate, Notice } from "@/domain/notice/notice";
import { formatDDay } from "@/domain/notice/noticeStatus";
import { startPicksOf } from "@/domain/notice/startPicks";
import type { RegionCode } from "@/domain/search/conditionValues";
import { EMPTY_CONDITIONS, type SearchConditions } from "@/domain/search/conditions";

// 조회수를 모를 때(샘플 데이터) 대신 보여 주는 예시 검색어
const EXAMPLES = ["서울 카페 인테리어", "창업 지원금", "부산 대학생 월세", "40대 재취업 교육"];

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

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="w-full">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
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
  const picks = today ? startPicksOf(notices, region, today) : null;
  const popularItems =
    popular.length > 0
      ? popular.map((notice) => ({ key: notice.id, label: notice.title, onClick: () => onOpenNotice(notice.id) }))
      : EXAMPLES.map((example) => ({ key: example, label: example, onClick: () => onSearch(example) }));

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-10 pt-6 pb-16 motion-safe:animate-fade-in">
      {/* 처지 바로가기 */}
      <ul aria-label="처지별 바로가기" className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {SHORTCUTS.map((shortcut, i) => (
          <li key={shortcut.key} className="motion-safe:animate-rise" style={{ animationDelay: `${120 + i * 40}ms` }}>
            <button
              type="button"
              onClick={() => onApply({ ...EMPTY_CONDITIONS, region, ...shortcut.conditions })}
              className="flex w-full flex-col items-center gap-2 rounded-lg bg-surface py-3.5 text-ink shadow-sm transition-shadow hover:text-primary hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-primary-tint text-primary">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                  className="size-6"
                >
                  {ICONS[shortcut.key]}
                </svg>
              </span>
              <span className="text-sm font-medium whitespace-nowrap">{shortcut.label}</span>
            </button>
          </li>
        ))}
      </ul>

      {/* 곧 마감 */}
      {picks && picks.closingSoon.length > 0 && (
        <Section
          title="곧 마감"
          action={
            <button type="button" onClick={onShowAll} className="text-sm text-muted hover:text-ink">
              접수 중 {picks.openCount.toLocaleString()}건 전체 보기 ›
            </button>
          }
        >
          {/* 가로로 넘긴다 */}
          <ul className="flex snap-x gap-3 overflow-x-auto pb-2 [scrollbar-width:thin]">
            {picks.closingSoon.map((notice) => (
              <li key={notice.id} className="w-56 shrink-0 snap-start">
                <button
                  type="button"
                  onClick={() => onOpenNotice(notice.id)}
                  className="flex h-full w-full flex-col items-start gap-2 rounded-lg bg-surface p-4 text-left shadow-sm hover:shadow-md focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span className="rounded-sm bg-danger-tint px-1.5 py-0.5 text-xs font-bold text-danger">
                    {formatDDay(daysBetween(today!, notice.applyEnd!))}
                  </span>
                  <span className="line-clamp-2 text-[15px] leading-snug font-semibold text-ink">{notice.title}</span>
                  <span className="mt-auto line-clamp-1 text-xs text-muted">{notice.org}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 새로 접수 시작 */}
      {picks && picks.newlyOpened.length > 0 && (
        <Section title="새로 접수 시작">
          <ul className="divide-y divide-line overflow-hidden rounded-lg bg-surface shadow-sm">
            {picks.newlyOpened.map((notice) => (
              <li key={notice.id}>
                <button
                  type="button"
                  onClick={() => onOpenNotice(notice.id)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-primary-tint/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
                >
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-1 text-[15px] font-medium text-ink">{notice.title}</span>
                    <span className="line-clamp-1 text-xs text-muted">{notice.org}</span>
                  </span>
                  {notice.applyEnd && (
                    <span className="shrink-0 text-xs text-ink-2 tabular-nums">~{shortDate(notice.applyEnd)}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {/* 많이 찾는 혜택 */}
      <Section title={popular.length > 0 ? "많이 찾는 혜택" : "이렇게 찾아보세요"}>
        <ul aria-label={popular.length > 0 ? "많이 찾는 혜택" : "예시 검색어"} className="flex flex-wrap gap-2">
          {popularItems.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                onClick={item.onClick}
                className="min-h-10 rounded-md bg-surface px-4 text-sm text-ink-2 shadow-sm hover:bg-primary-tint hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <button
        type="button"
        onClick={onShowAll}
        className="self-center min-h-10 text-sm text-muted underline underline-offset-4 hover:text-ink"
      >
        전체 지원사업 보기
      </button>
    </div>
  );
}

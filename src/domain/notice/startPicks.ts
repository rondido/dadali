// 첫 화면에 깔아 두는 공고 고르기: 검색어를 떠올리기 전에 눌러 볼 거리를 준다
// - 곧 마감: 마감 7일 안에 드는 접수 중 공고, 마감이 빠른 순
// - 새로 접수 시작: 최근 7일 안에 접수를 시작한 공고, 최근 순
// 지역을 골랐으면 그 지역과 전국 공고만 본다 (지역 칩으로 찾을 때와 같은 규칙)
import { daysBetween } from "@/domain/date/daysBetween";
import type { RegionCode } from "@/domain/search/conditionValues";
import type { IsoDate, Notice } from "./notice";
import { noticeStatusOf } from "./noticeStatus";

export const CLOSING_PICKS = 10;
export const NEW_PICKS = 5;
const NEW_DAYS = 7;

export interface StartPicks {
  closingSoon: Notice[];
  newlyOpened: Notice[];
  openCount: number; // 지금 접수 중인 공고 수 (상시 제외)
}

const inRegion = (notice: Notice, region: RegionCode | null) =>
  region === null || notice.regionCodes.length === 0 || notice.regionCodes.includes(region);

export function startPicksOf(notices: Notice[], region: RegionCode | null, today: IsoDate): StartPicks {
  const open = notices.filter((n) => inRegion(n, region)).filter((n) => {
    const status = noticeStatusOf(n, today);
    return status === "open" || status === "closing";
  });

  const closingSoon = open
    .filter((n) => noticeStatusOf(n, today) === "closing")
    .sort((a, b) => a.applyEnd!.localeCompare(b.applyEnd!) || a.title.localeCompare(b.title))
    .slice(0, CLOSING_PICKS);

  const newlyOpened = open
    .filter((n) => n.applyStart !== null && daysBetween(n.applyStart, today) < NEW_DAYS)
    .sort((a, b) => b.applyStart!.localeCompare(a.applyStart!) || a.title.localeCompare(b.title))
    .slice(0, NEW_PICKS);

  return { closingSoon, newlyOpened, openCount: open.length };
}

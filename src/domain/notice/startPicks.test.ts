import { describe, expect, it } from "vitest";
import type { Notice } from "./notice";
import { startPicksOf } from "./startPicks";

const TODAY = "2026-11-10";

function noticeOf(overrides: Partial<Notice>): Notice {
  return {
    id: "n", title: "공고", categoryId: "C01", applyStart: "2026-11-01", applyEnd: "2026-11-30", isAlways: false,
    org: "기관", summary: "", ageGroups: [], regionCodes: [], industries: [], topics: [], detailUrl: "https://www.gov.kr",
    ...overrides,
  } as Notice;
}

describe("startPicksOf", () => {
  const notices = [
    noticeOf({ id: "late", applyEnd: "2026-11-30" }),
    noticeOf({ id: "d5", applyEnd: "2026-11-15" }),
    noticeOf({ id: "d1", applyEnd: "2026-11-11" }),
    noticeOf({ id: "busan-d2", applyEnd: "2026-11-12", regionCodes: ["26"] }),
    noticeOf({ id: "new", applyStart: "2026-11-09", applyEnd: "2026-12-20" }),
    noticeOf({ id: "upcoming", applyStart: "2026-11-20", applyEnd: "2026-11-25" }),
    noticeOf({ id: "always", isAlways: true, applyStart: null, applyEnd: null }),
    noticeOf({ id: "closed", applyEnd: "2026-11-09" }),
  ];

  it("곧 마감은 마감 7일 안의 접수 중 공고를 마감이 빠른 순으로 고릅니다", () => {
    expect(startPicksOf(notices, null, TODAY).closingSoon.map((n) => n.id)).toEqual(["d1", "busan-d2", "d5"]);
  });

  it("지역을 고르면 그 지역과 전국 공고만 봅니다", () => {
    expect(startPicksOf(notices, "11", TODAY).closingSoon.map((n) => n.id)).toEqual(["d1", "d5"]);
  });

  it("새로 접수 시작은 최근 7일 안에 시작한 접수 중 공고를 최근 순으로 고릅니다", () => {
    expect(startPicksOf(notices, null, TODAY).newlyOpened.map((n) => n.id)).toEqual(["new"]);
  });

  it("접수 중 공고 수에는 상시·접수 예정·마감을 넣지 않습니다", () => {
    expect(startPicksOf(notices, null, TODAY).openCount).toBe(5);
  });
});

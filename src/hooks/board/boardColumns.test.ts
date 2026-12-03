import { describe, expect, it } from "vitest";
import type { Notice } from "@/domain/notice/notice";
import { sectionOrderOf, toBoardColumns, type BoardColumnKey } from "./boardColumns";

// 테스트마다 달라지는 값만 넘기고, 나머지는 판단에 영향이 없는 기본값으로 채웁니다
function noticeOf(overrides: Partial<Notice>): Notice {
  return {
    id: "n1",
    title: "공고",
    categoryId: "C02",
    applyStart: null,
    applyEnd: null,
    isAlways: false,
    org: "기관",
    summary: "",
    ageGroups: [],
    regionCodes: [],
    industries: [],
    topics: [],
    detailUrl: null,
    sourceName: "출처",
    sourceUrl: "https://www.gov.kr",
    ...overrides,
  };
}

const TODAY = "2026-11-10";

function columnsOf(notices: Notice[]) {
  return toBoardColumns(
    notices.map((notice) => ({ notice, reasons: [] })),
    TODAY,
  );
}

function cardsIn(notices: Notice[], key: BoardColumnKey) {
  return columnsOf(notices).find((c) => c.key === key)!.cards;
}

function idsIn(notices: Notice[], key: BoardColumnKey): string[] {
  return cardsIn(notices, key).map((c) => c.match.notice.id);
}

describe("sectionOrderOf", () => {
  const keysOf = (notices: Notice[]) => sectionOrderOf(columnsOf(notices)).map((c) => c.key);

  it("조건에 맞는 상시 혜택이 있으면 상시를 맨 위에 둡니다 (많이 찾는 대표 혜택을 먼저 만나게)", () => {
    const notices = [
      noticeOf({ id: "open", applyStart: "2026-11-01", applyEnd: "2026-11-30" }),
      noticeOf({ id: "always", isAlways: true }),
    ];
    expect(keysOf(notices)).toEqual(["always", "ongoing", "upcoming"]);
  });

  it("상시 혜택이 없으면 접수 중 → 접수 예정 → 상시 순서입니다", () => {
    const notices = [noticeOf({ id: "open", applyStart: "2026-11-01", applyEnd: "2026-11-30" })];
    expect(keysOf(notices)).toEqual(["ongoing", "upcoming", "always"]);
  });
});

describe("toBoardColumns", () => {
  it("열 안에서는 조건과 분명히 맞은 공고가 먼저이고, 같으면 마감 빠른 순입니다", () => {
    const open = { applyStart: "2026-11-01" };
    const matches = [
      { notice: noticeOf({ ...open, id: "soon-open", applyEnd: "2026-11-12" }), reasons: [], strength: 0 },
      { notice: noticeOf({ ...open, id: "later-explicit", applyEnd: "2026-11-30" }), reasons: [], strength: 2 },
      { notice: noticeOf({ ...open, id: "soon-explicit", applyEnd: "2026-11-20" }), reasons: [], strength: 2 },
      { notice: noticeOf({ ...open, id: "one-hit", applyEnd: "2026-11-15" }), reasons: [], strength: 1 },
    ];

    const ids = toBoardColumns(matches, TODAY).find((c) => c.key === "ongoing")!.cards.map((c) => c.match.notice.id);
    expect(ids).toEqual(["soon-explicit", "later-explicit", "one-hit", "soon-open"]);
  });

  it("맞춤순에서는 남은 단어가 든 공고가 조건과 더 많이 맞은 공고보다도 먼저입니다", () => {
    const open = { applyStart: "2026-11-01" };
    const matches = [
      { notice: noticeOf({ ...open, id: "strong", applyEnd: "2026-11-12" }), reasons: [], strength: 3 },
      { notice: noticeOf({ ...open, id: "keyword", applyEnd: "2026-11-30" }), reasons: [], strength: 1, keywordHit: true },
    ];

    const ids = toBoardColumns(matches, TODAY).find((c) => c.key === "ongoing")!.cards.map((c) => c.match.notice.id);
    expect(ids).toEqual(["keyword", "strong"]);
  });

  it("마감순이면 맞은 정도와 상관없이 마감 빠른 순입니다 (시·군·구 공고도 뒤로 보내지 않습니다)", () => {
    const open = { applyStart: "2026-11-01" };
    const matches = [
      { notice: noticeOf({ ...open, id: "later-explicit", applyEnd: "2026-11-30" }), reasons: [], strength: 2 },
      { notice: noticeOf({ ...open, id: "soon-local", applyEnd: "2026-11-12" }), reasons: [], strength: 0, local: true },
      { notice: noticeOf({ ...open, id: "middle", applyEnd: "2026-11-20" }), reasons: [], strength: 1 },
    ];

    const ids = toBoardColumns(matches, TODAY, "deadline")
      .find((c) => c.key === "ongoing")!
      .cards.map((c) => c.match.notice.id);
    expect(ids).toEqual(["soon-local", "middle", "later-explicit"]);
  });

  it("접수 예정 → 접수 중 → 상시 순서로 세 열을 만듭니다", () => {
    expect(columnsOf([]).map((c) => c.title)).toEqual(["접수 예정", "접수 중", "상시"]);
  });

  describe("열 나누기", () => {
    it("접수 시작 전인 공고는 접수 예정 열에 넣습니다", () => {
      const notice = noticeOf({ id: "upcoming", applyStart: "2026-11-20", applyEnd: "2026-11-30" });

      expect(idsIn([notice], "upcoming")).toEqual(["upcoming"]);
    });

    it("마감 7일 안에 든 공고도 따로 나누지 않고 접수 중 열에 넣습니다", () => {
      const notices = [
        noticeOf({ id: "open", applyStart: "2026-11-01", applyEnd: "2026-11-30" }),
        noticeOf({ id: "closing", applyStart: "2026-11-01", applyEnd: "2026-11-14" }),
      ];

      expect(idsIn(notices, "ongoing")).toEqual(["closing", "open"]);
    });

    it("상시 접수 공고는 상시 열에 넣습니다", () => {
      const notice = noticeOf({ id: "always", isAlways: true });

      expect(idsIn([notice], "always")).toEqual(["always"]);
    });

    it("마감된 공고는 어느 열에도 넣지 않습니다", () => {
      const notice = noticeOf({ applyStart: "2026-11-01", applyEnd: "2026-11-05" });

      expect(columnsOf([notice]).flatMap((c) => c.cards)).toEqual([]);
    });
  });

  describe("열 안의 정렬", () => {
    it("접수 예정 열은 시작일이 빠른 순으로 정렬합니다", () => {
      const notices = [
        noticeOf({ id: "late", applyStart: "2026-11-25" }),
        noticeOf({ id: "soon", applyStart: "2026-11-12" }),
      ];

      expect(idsIn(notices, "upcoming")).toEqual(["soon", "late"]);
    });

    it("접수 중 열은 마감일이 빠른 순으로 정렬합니다", () => {
      const notices = [
        noticeOf({ id: "late", applyStart: "2026-11-01", applyEnd: "2026-12-20" }),
        noticeOf({ id: "soon", applyStart: "2026-11-01", applyEnd: "2026-11-30" }),
      ];

      expect(idsIn(notices, "ongoing")).toEqual(["soon", "late"]);
    });

    it("상시 열은 조회수가 같으면(없으면) 공고명 가나다순으로 정렬합니다", () => {
      const notices = [
        noticeOf({ id: "b", title: "나 공고", isAlways: true }),
        noticeOf({ id: "a", title: "가 공고", isAlways: true }),
      ];

      expect(idsIn(notices, "always")).toEqual(["a", "b"]);
    });

    it("상시 열은 많이 찾는 혜택(조회수가 높은 공고)부터 보여줍니다", () => {
      const notices = [
        noticeOf({ id: "local", title: "가 구청 청년 지원", isAlways: true, views: 1200 }),
        noticeOf({ id: "national", title: "국민취업지원제도", isAlways: true, views: 1316182 }),
        noticeOf({ id: "unknown", title: "나 공고", isAlways: true }),
      ];

      expect(idsIn(notices, "always")).toEqual(["national", "local", "unknown"]);
    });

    it("맞춤순에서는 조건과 분명히 맞은 상시 혜택이 조회수보다 먼저입니다", () => {
      const matches = [
        { notice: noticeOf({ id: "popular", isAlways: true, views: 5_000_000 }), reasons: [], strength: 0 },
        { notice: noticeOf({ id: "matched", isAlways: true, views: 10 }), reasons: [], strength: 1 },
      ];

      const ids = toBoardColumns(matches, TODAY).find((c) => c.key === "always")!.cards.map((c) => c.match.notice.id);
      expect(ids).toEqual(["matched", "popular"]);
    });

    it("맞춤순에서 강도가 같으면 대상이 적게 붙은(그 처지 전용) 상시 혜택이 조회수보다 먼저입니다", () => {
      const matches = [
        { notice: noticeOf({ id: "everyone", isAlways: true, views: 9_000_000 }), reasons: [], strength: 1 },
        { notice: noticeOf({ id: "many", isAlways: true, views: 5_000_000 }), reasons: [], strength: 1, targetBreadth: 4 },
        { notice: noticeOf({ id: "only", isAlways: true, views: 10 }), reasons: [], strength: 1, targetBreadth: 1 },
      ];

      const ids = toBoardColumns(matches, TODAY).find((c) => c.key === "always")!.cards.map((c) => c.match.notice.id);
      expect(ids).toEqual(["only", "many", "everyone"]);
    });
  });

  describe("카드 배지", () => {
    it("접수 중 카드에는 마감까지 남은 D-day를 붙입니다", () => {
      const [card] = cardsIn([noticeOf({ applyStart: "2026-11-01", applyEnd: "2026-11-30" })], "ongoing");

      expect(card).toMatchObject({ badge: "D-20", urgent: false });
    });

    it("마감 7일 안의 카드는 빨간색으로 표시하도록 urgent를 켭니다", () => {
      const [card] = cardsIn([noticeOf({ applyStart: "2026-11-01", applyEnd: "2026-11-14" })], "ongoing");

      expect(card).toMatchObject({ badge: "D-4", urgent: true });
    });

    it("접수 예정 카드에는 시작까지 남은 날을 붙입니다", () => {
      const [card] = cardsIn([noticeOf({ applyStart: "2026-11-13", applyEnd: "2026-11-30" })], "upcoming");

      expect(card.badge).toBe("3일 후 시작");
    });

    it("상시 카드에는 상시를 붙입니다", () => {
      const [card] = cardsIn([noticeOf({ isAlways: true })], "always");

      expect(card.badge).toBe("상시");
    });
  });
});

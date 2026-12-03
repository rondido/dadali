import { describe, expect, it } from "vitest";
import type { BoardCard } from "@/hooks/board/boardColumns";
import { groupsOf } from "./StatusBoard";

const cardOf = (id: string, extra: { keywordHit?: boolean; urgent?: boolean } = {}): BoardCard =>
  ({
    match: { notice: { id }, reasons: [], keywordHit: extra.keywordHit },
    status: "ongoing",
    badge: "",
    urgent: extra.urgent ?? false,
  }) as unknown as BoardCard;

const idsOf = (groups: ReturnType<typeof groupsOf>) =>
  groups.map((g) => [g.divider ? g.label : null, g.cards.map((c) => c.match.notice.id)]);

describe("groupsOf", () => {
  it("검색한 단어가 든 공고와 나머지 사이에 '그 밖에 조건에 맞는 공고'를 보여줍니다", () => {
    const cards = [cardOf("hit", { keywordHit: true }), cardOf("a"), cardOf("b", { urgent: true })];
    expect(idsOf(groupsOf("ongoing", cards, true))).toEqual([
      [null, ["hit"]],
      ["그 밖에 조건에 맞는 공고", ["a", "b"]],
    ]);
  });

  it("모두 단어가 든 공고이거나 마감순이면 나누지 않습니다", () => {
    const hits = [cardOf("x", { keywordHit: true }), cardOf("y", { keywordHit: true })];
    expect(idsOf(groupsOf("always", hits, true))).toEqual([[null, ["x", "y"]]]);
    expect(idsOf(groupsOf("always", [cardOf("x", { keywordHit: true }), cardOf("a")], false))).toEqual([[null, ["x", "a"]]]);
  });

  it("단어가 든 공고가 없으면 접수 중 구역을 마감 임박과 그 이후로 나눕니다 (이름은 보이지 않습니다)", () => {
    const groups = groupsOf("ongoing", [cardOf("soon", { urgent: true }), cardOf("later")], true);
    expect(groups.map((g) => [g.label, g.divider ?? false])).toEqual([
      ["7일 안에 마감", false],
      ["8일 이상 남음", false],
    ]);
  });
});

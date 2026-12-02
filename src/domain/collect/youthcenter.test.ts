import { describe, expect, it } from "vitest";
import { REGIONS } from "@/domain/search/conditionValues";
import { fromYouthcenter, periodOf, regionCodesOf, shouldCollectYouthcenter } from "./youthcenter";

// 온통청년 청년정책 API(getPlcy) 응답 항목 이름으로 만든 정책
const ITEM = {
  plcyNo: "20261201005400112345",
  plcyNm: "부산 청년 월세 지원",
  plcyKywdNm: "주거지원,월세",
  plcyExplnCn: "부산에 사는 무주택 청년의 월세를 지원합니다.",
  plcySprtCn: "월 최대 20만 원, 12개월",
  lclsfNm: "주거",
  mclsfNm: "대출, 이자, 전월세 등 금융지원",
  aplyYmd: "20261201 ~ 20261231",
  aplyPrdSeCd: "0057001",
  aplyUrlAddr: "https://www.busan.go.kr/youth/rent",
  refUrlAddr1: "",
  sprvsnInstCdNm: "부산광역시",
  sprtTrgtMinAge: "19",
  sprtTrgtMaxAge: "39",
  zipCd: "26110,26140,26170",
};

describe("fromYouthcenter", () => {
  it("정책 번호·이름·기관·기간·신청 주소를 옮깁니다", () => {
    expect(fromYouthcenter(ITEM)).toMatchObject({
      source: "youthcenter",
      sourceId: "20261201005400112345",
      title: "부산 청년 월세 지원",
      org: "부산광역시",
      categoryId: "C01",
      applyStart: "2026-12-01",
      applyEnd: "2026-12-31",
      isAlways: false,
      parseStatus: "ok",
      detailUrl: "https://www.busan.go.kr/youth/rent",
      ageGroups: ["youth"],
      regionCodes: ["26"],
    });
  });

  it("정책 설명과 지원 내용을 이어 요약으로 씁니다", () => {
    expect(fromYouthcenter(ITEM).summaryText).toBe("부산에 사는 무주택 청년의 월세를 지원합니다. 월 최대 20만 원, 12개월");
  });

  it("대분류와 중분류를 관심 주제로 바꿉니다", () => {
    expect(fromYouthcenter(ITEM).topics).toEqual(["house", "fund"]);
    expect(fromYouthcenter({ ...ITEM, lclsfNm: "일자리", mclsfNm: "창업" })).toMatchObject({
      topics: ["job", "startup"],
      categoryId: "C02",
    });
  });

  it("신청 주소가 없거나 주소가 아니면 참고 주소, 그것도 없으면 온통청년으로 보냅니다", () => {
    expect(fromYouthcenter({ ...ITEM, aplyUrlAddr: "-", refUrlAddr1: "http://ref.example.kr" }).detailUrl).toBe(
      "http://ref.example.kr",
    );
    expect(fromYouthcenter({ ...ITEM, aplyUrlAddr: "" }).detailUrl).toBe("https://www.youthcenter.go.kr");
  });

  it("주관기관이 없으면 운영기관을 씁니다", () => {
    expect(fromYouthcenter({ ...ITEM, sprvsnInstCdNm: "", operInstCdNm: "부산청년센터" }).org).toBe("부산청년센터");
  });
});

describe("shouldCollectYouthcenter", () => {
  const today = "2026-12-02";

  it("마감일이 오늘 이후인 정책과 상시 정책은 받습니다", () => {
    expect(shouldCollectYouthcenter({ aplyPrdSeCd: "0057001", aplyYmd: "20261116 ~ 20261207" }, today)).toBe(true);
    expect(shouldCollectYouthcenter({ aplyPrdSeCd: "0057001", aplyYmd: "20261116 ~ 20261202" }, today)).toBe(true);
    expect(shouldCollectYouthcenter({ aplyPrdSeCd: "0057002", aplyYmd: "" }, today)).toBe(true);
  });

  it("마감 코드이거나 마감일이 지난 정책은 뺍니다", () => {
    expect(shouldCollectYouthcenter({ aplyPrdSeCd: "0057003", aplyYmd: "" }, today)).toBe(false);
    expect(shouldCollectYouthcenter({ aplyPrdSeCd: "0057001", aplyYmd: "20260323 ~ 20260504" }, today)).toBe(false);
  });

  it("회차가 여러 번이면 마지막 회차의 마감일로 봅니다", () => {
    const item = { aplyPrdSeCd: "0057001", aplyYmd: "20260301 ~ 20260331\n20261201 ~ 20261231" };
    expect(shouldCollectYouthcenter(item, today)).toBe(true);
  });
});

describe("regionCodesOf", () => {
  it("시군구 코드 앞 2자리로 시·도를 찾고, 옛 강원·전북 코드는 지금 코드로 바꿉니다", () => {
    expect(regionCodesOf({ zipCd: "42110,45111,11110" })).toEqual(["51", "52", "11"]);
  });

  it("전남광주통합특별시 코드(12)는 광주·전남 둘 다로 둡니다", () => {
    expect(regionCodesOf({ zipCd: "12330,12760" })).toEqual(["29", "46"]);
  });

  it("시·도 17곳이 모두 있으면 전국입니다 (광주·전남이 통합 코드로 와도)", () => {
    expect(regionCodesOf({ zipCd: REGIONS.map((r) => `${r.value}110`).join(",") })).toEqual([]);
    const merged = REGIONS.filter((r) => r.value !== "29" && r.value !== "46").map((r) => `${r.value}110`);
    expect(regionCodesOf({ zipCd: [...merged, "12110"].join(",") })).toEqual([]);
  });

  it("코드가 없으면 주관기관 이름으로 찾고, 그것도 모르면 전국입니다", () => {
    expect(regionCodesOf({ zipCd: "", sprvsnInstCdNm: "경기도 수원시" })).toEqual(["41"]);
    expect(regionCodesOf({ zipCd: "", sprvsnInstCdNm: "고용노동부" })).toEqual([]);
  });
});

describe("periodOf", () => {
  it("회차가 여러 번이면 첫 기간을 씁니다", () => {
    expect(periodOf({ aplyYmd: "20261201 ~ 20261215\\N20270301 ~ 20270315" })).toMatchObject({
      applyStart: "2026-12-01",
      applyEnd: "2026-12-15",
    });
  });

  it("기간이 비어 있거나 상시 코드면 상시입니다", () => {
    expect(periodOf({ aplyYmd: "", aplyPrdSeCd: "0057002" })).toEqual({
      applyStart: null,
      applyEnd: null,
      isAlways: true,
      parseStatus: "no_date",
    });
  });

  it("날짜처럼 보이는데 읽지 못하면 확인 필요로 남깁니다", () => {
    expect(periodOf({ aplyYmd: "2026. 13. 40. 부터", aplyPrdSeCd: "0057001" }).parseStatus).toBe("check");
  });
});

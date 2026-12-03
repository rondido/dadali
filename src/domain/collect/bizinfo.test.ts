import { describe, expect, it } from "vitest";
import { fromBizinfo, periodOf } from "./bizinfo";

// 기업마당 API 명세(apiDetail.do?id=bizinfoApi)의 항목 이름으로 만든 공고
const ITEM = {
  pblancId: "PBLN_000000000112233",
  pblancNm: "2026년 부산 소상공인 경영안정자금 지원",
  jrsdInsttNm: "부산광역시",
  excInsttNm: "부산신용보증재단",
  pldirSportRealmLclasCodeNm: "금융",
  pldirSportRealmMlsfcCodeNm: "융자",
  reqstBeginEndDe: "2026-12-01 ~ 2026-12-31",
  pblancUrl: "/web/lay1/bbs/S1T122C128/AS/74/view.do?pblancId=PBLN_000000000112233",
  bsnsSumryCn: "<p>부산 소재 소상공인에게&nbsp;<strong>경영안정자금</strong>을 지원합니다.</p>",
  trgetNm: "소상공인",
  hashtags: "금융,부산,2026,부산광역시,소상공인",
};

describe("fromBizinfo", () => {
  it("공고 번호·이름·기관·기간·원문 주소를 옮깁니다", () => {
    expect(fromBizinfo(ITEM)).toMatchObject({
      source: "bizinfo",
      sourceId: "PBLN_000000000112233",
      title: "2026년 부산 소상공인 경영안정자금 지원",
      org: "부산광역시",
      categoryId: "C03",
      applyStart: "2026-12-01",
      applyEnd: "2026-12-31",
      isAlways: false,
      parseStatus: "ok",
      detailUrl: "https://www.bizinfo.go.kr/web/lay1/bbs/S1T122C128/AS/74/view.do?pblancId=PBLN_000000000112233",
    });
  });

  it("사업 개요의 HTML 태그를 걷어 요약으로 씁니다", () => {
    expect(fromBizinfo(ITEM).summaryText).toBe("부산 소재 소상공인에게 경영안정자금을 지원합니다.");
  });

  it("지원 분야를 관심 주제로, 해시태그의 지역을 시·도로 바꿉니다", () => {
    const record = fromBizinfo(ITEM);
    expect(record.topics).toEqual(["fund"]);
    expect(record.regionCodes).toEqual(["26"]);
  });

  it("해시태그에 시·도 17곳이 모두 있으면 전국으로 봅니다", () => {
    const all = "서울,부산,대구,인천,전남광주,대전,울산,세종,경기,강원,충북,충남,전북,경북,경남,제주";
    expect(fromBizinfo({ ...ITEM, hashtags: `금융,${all}` }).regionCodes).toEqual([]);
  });

  it("해시태그 전남광주는 광주와 전남 둘 다 붙입니다", () => {
    expect(fromBizinfo({ ...ITEM, hashtags: "전남광주,창업" }).regionCodes).toEqual(["29", "46"]);
  });

  it("해시태그에 지역이 없으면 기관명으로 찾고, 중앙부처면 전국입니다", () => {
    expect(fromBizinfo({ ...ITEM, hashtags: "금융", jrsdInsttNm: "경기도 수원시" }).regionCodes).toEqual(["41"]);
    expect(fromBizinfo({ ...ITEM, hashtags: "금융", jrsdInsttNm: "중소벤처기업부" }).regionCodes).toEqual([]);
  });

  it("창업 분야는 창업으로 분류합니다", () => {
    const record = fromBizinfo({ ...ITEM, pldirSportRealmLclasCodeNm: "창업", pldirSportRealmMlsfcCodeNm: "사업화지원" });
    expect(record.categoryId).toBe("C02");
    expect(record.topics).toEqual(["startup"]);
  });

  it("기술·기타 분야는 주제를 비워 AI 태깅에 맡깁니다", () => {
    expect(fromBizinfo({ ...ITEM, pldirSportRealmLclasCodeNm: "기술", pldirSportRealmMlsfcCodeNm: "기술사업화/이전/지도" }).topics).toEqual([]);
  });

  it("중분류로 주제를 더합니다 (경영 + 시설/입지지원)", () => {
    expect(fromBizinfo({ ...ITEM, pldirSportRealmLclasCodeNm: "경영", pldirSportRealmMlsfcCodeNm: "시설/입지지원" }).topics).toEqual(["edu", "facility"]);
  });

  it("명세의 hashTags 이름으로 와도 지역을 읽습니다", () => {
    expect(fromBizinfo({ ...ITEM, hashtags: undefined, hashTags: "제주", jrsdInsttNm: "중소벤처기업부" }).regionCodes).toEqual(["50"]);
  });

  it("제목 머리의 시·군·구를 기관명에 붙여 다른 시·군·구를 고르면 빠지게 합니다", () => {
    const org = (pblancNm: string, jrsdInsttNm = "경기도") => fromBizinfo({ ...ITEM, pblancNm, jrsdInsttNm }).org;
    expect(org("[경기] 부천시 2026년 특례보증 지원 계획 공고")).toBe("경기도 부천시");
    expect(org("[대전] 유성구 2026년 소상공인 특례보증 지원사업 공고", "대전광역시")).toBe("대전광역시 유성구");
    expect(org("[전남광주] 광산구 2026년 청년 창업 지원", "전남광주통합특별시")).toBe("전남광주통합특별시 광산구");
    expect(org("[경기] 용인특례시 반도체기업 기술보호 지원사업")).toBe("경기도 용인시");
  });

  it("그 시·도에 없는 이름이거나 머리말이 없으면 기관명을 그대로 둡니다", () => {
    const org = (pblancNm: string, jrsdInsttNm = "경기도") => fromBizinfo({ ...ITEM, pblancNm, jrsdInsttNm }).org;
    expect(org("[경기] 마포구 2026년 지원")).toBe("경기도");
    expect(org("[경기] 2026년 경기도 중소기업 육성자금")).toBe("경기도");
    expect(org("2026년 부천시 특례보증", "경기도")).toBe("경기도");
    expect(org("[경기] 부천시 2026년 지원", "중소벤처기업부")).toBe("중소벤처기업부");
  });

  it("http로 시작하는 원문 주소는 그대로 씁니다", () => {
    expect(fromBizinfo({ ...ITEM, pblancUrl: "https://www.bizinfo.go.kr/x" }).detailUrl).toBe("https://www.bizinfo.go.kr/x");
  });
});

describe("periodOf (기업마당 신청 기간)", () => {
  it("하이픈 날짜 기간도 읽습니다", () => {
    expect(periodOf("2026-12-01 ~ 2027-01-15")).toEqual({
      applyStart: "2026-12-01",
      applyEnd: "2027-01-15",
      isAlways: false,
      parseStatus: "ok",
    });
  });

  it("붙여 쓴 날짜 기간도 읽습니다", () => {
    expect(periodOf("20261201 ~ 20261231")).toMatchObject({ applyStart: "2026-12-01", applyEnd: "2026-12-31" });
  });

  it("날짜 없는 문구(예산 소진·상시·선착순·사업별 상이)는 지금 신청할 수 있는 상시로 둡니다", () => {
    for (const text of ["예산 소진시까지", "상시 접수", "선착순 접수", "모집 완료시", "세부사업별 상이", ""]) {
      expect(periodOf(text)).toMatchObject({ isAlways: true, parseStatus: "no_date" });
    }
  });

  it("날짜처럼 보이는데 읽지 못하면 확인 필요로 남깁니다", () => {
    expect(periodOf("2026.13.45 이후")).toMatchObject({ isAlways: false, parseStatus: "check" });
  });
});

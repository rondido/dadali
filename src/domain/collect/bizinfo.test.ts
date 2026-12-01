import { describe, expect, it } from "vitest";
import { fromBizinfo, periodOf } from "./bizinfo";

// 기업마당 API 명세(apiDetail.do?id=bizinfoApi)의 항목 이름으로 만든 공고
const ITEM = {
  pblancId: "PBLN_000000000112233",
  pblancNm: "2026년 부산 소상공인 경영안정자금 지원",
  jrsdInsttNm: "부산광역시",
  excInsttNm: "부산신용보증재단",
  pldirSportRealmLclasCodeNm: "금융",
  reqstBeginEndDe: "20261201 ~ 20261231",
  pblancUrl: "/web/lay1/bbs/S1T122C128/AS/74/view.do?pblancId=PBLN_000000000112233",
  bsnsSumryCn: "<p>부산 소재 소상공인에게&nbsp;<strong>경영안정자금</strong>을 지원합니다.</p>",
  trgetNm: "소상공인",
  hashTags: "금융,부산,소상공인,2026",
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

  it("해시태그 전남광주는 광주와 전남 둘 다 붙입니다", () => {
    expect(fromBizinfo({ ...ITEM, hashTags: "전남광주,창업" }).regionCodes).toEqual(["29", "46"]);
  });

  it("해시태그에 지역이 없으면 기관명으로 찾고, 중앙부처면 전국입니다", () => {
    expect(fromBizinfo({ ...ITEM, hashTags: "금융", jrsdInsttNm: "경기도 수원시" }).regionCodes).toEqual(["41"]);
    expect(fromBizinfo({ ...ITEM, hashTags: "금융", jrsdInsttNm: "중소벤처기업부" }).regionCodes).toEqual([]);
  });

  it("창업 분야는 창업으로 분류합니다", () => {
    const record = fromBizinfo({ ...ITEM, pldirSportRealmLclasCodeNm: "창업" });
    expect(record.categoryId).toBe("C02");
    expect(record.topics).toEqual(["startup"]);
  });

  it("기술·기타 분야는 주제를 비워 AI 태깅에 맡깁니다", () => {
    expect(fromBizinfo({ ...ITEM, pldirSportRealmLclasCodeNm: "기술" }).topics).toEqual([]);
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

  it("예산 소진 시까지·상시 접수는 상시로 둡니다", () => {
    expect(periodOf("예산 소진 시까지")).toMatchObject({ isAlways: true, parseStatus: "no_date" });
    expect(periodOf("상시 접수")).toMatchObject({ isAlways: true, parseStatus: "no_date" });
  });

  it("읽지 못한 문장은 확인 필요로 남깁니다", () => {
    expect(periodOf("공고문 참조")).toMatchObject({ isAlways: false, parseStatus: "check" });
  });
});

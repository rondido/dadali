import { describe, expect, it } from "vitest";
import { fromLh, lhDateOf, regionCodesOf, shouldCollectLh } from "./lh";

// 실제 응답(2026-12-01)의 항목 모양
const ITEM = {
  PAN_NT_ST_DT: "2026.12.01",
  PAN_ID: "2015122300021200",
  AIS_TP_CD_NM: "국민임대",
  CNP_CD_NM: "경기도",
  ALL_CNT: "1826",
  SPL_INF_TP_CD: "063",
  AIS_TP_CD: "07",
  PAN_DT: "20261201",
  RNUM: "4",
  CCR_CNNT_SYS_DS_CD: "03",
  DTL_URL: "https://apply.lh.or.kr/lhapply/apply/wt/wrtanc/selectWrtancInfo.do?panId=2015122300021200&mi=1026",
  CLSG_DT: "2026.12.15",
  UPP_AIS_TP_CD: "06",
  PAN_NM: "화성동탄2 국민임대주택 예비입주자 모집공고",
  UPP_AIS_TP_NM: "임대주택",
  PAN_SS: "접수중",
};

describe("fromLh", () => {
  it("공고 번호·이름·게시일·마감일·상세 주소를 옮기고 주거 공고는 개인 혜택으로 둡니다", () => {
    expect(fromLh(ITEM)).toMatchObject({
      source: "lh",
      sourceId: "2015122300021200",
      title: "화성동탄2 국민임대주택 예비입주자 모집공고",
      org: "한국토지주택공사",
      categoryId: "C01",
      applyStart: "2026-12-01",
      applyEnd: "2026-12-15",
      isAlways: false,
      parseStatus: "ok",
      detailUrl: ITEM.DTL_URL,
      summaryText: "LH 임대주택 · 국민임대 모집공고",
      topics: ["house"],
      regionCodes: ["41"],
    });
  });

  it("상가는 기업·소상공인, 가정어린이집도 기업·소상공인으로 둡니다", () => {
    expect(fromLh({ ...ITEM, UPP_AIS_TP_CD: "22", UPP_AIS_TP_NM: "상가", AIS_TP_CD_NM: "임대상가(추첨)" })).toMatchObject({
      categoryId: "C03",
      topics: ["facility"],
    });
    expect(fromLh({ ...ITEM, AIS_TP_CD_NM: "가정어린이집" })).toMatchObject({ categoryId: "C03", topics: [] });
  });

  it("상태·순번이 바뀌어도 태깅 지문은 그대로입니다", () => {
    expect(fromLh({ ...ITEM, PAN_SS: "공고중", RNUM: "9", ALL_CNT: "2000" }).contentHash).toBe(fromLh(ITEM).contentHash);
  });
});

describe("shouldCollectLh", () => {
  const today = "2026-12-01";

  it("마감 전인 주거·상가 공고만 받습니다", () => {
    expect(shouldCollectLh(ITEM, today)).toBe(true);
    expect(shouldCollectLh({ ...ITEM, CLSG_DT: "2026.12.01" }, today)).toBe(true);
    expect(shouldCollectLh({ ...ITEM, CLSG_DT: "2026.11.30" }, today)).toBe(false);
  });

  it("토지 공고와 접수가 끝난 공고는 뺍니다", () => {
    expect(shouldCollectLh({ ...ITEM, UPP_AIS_TP_CD: "01", UPP_AIS_TP_NM: "토지" }, today)).toBe(false);
    expect(shouldCollectLh({ ...ITEM, PAN_SS: "접수마감" }, today)).toBe(false);
  });
});

describe("regionCodesOf", () => {
  it("시·도 이름을 코드로 바꾸고 '외'를 떼며, 통합특별시는 두 지역으로 둡니다", () => {
    expect(regionCodesOf({ CNP_CD_NM: "서울특별시" })).toEqual(["11"]);
    expect(regionCodesOf({ CNP_CD_NM: "대구광역시 외" })).toEqual(["27"]);
    expect(regionCodesOf({ CNP_CD_NM: "전남광주통합특별시" })).toEqual(["29", "46"]);
    expect(regionCodesOf({ CNP_CD_NM: "강원특별자치도" })).toEqual(["51"]);
  });

  it("전국이면 빈 배열입니다", () => {
    expect(regionCodesOf({ CNP_CD_NM: "전국" })).toEqual([]);
  });
});

describe("lhDateOf", () => {
  it("점 표기와 붙여 쓴 표기를 읽고, 없는 날짜는 버립니다", () => {
    expect(lhDateOf("2026.12.15")).toBe("2026-12-15");
    expect(lhDateOf("20261215")).toBe("2026-12-15");
    expect(lhDateOf("2026.02.30")).toBeNull();
    expect(lhDateOf("")).toBeNull();
  });
});

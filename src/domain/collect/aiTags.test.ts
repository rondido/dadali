import { describe, expect, it } from "vitest";
import { contentHashOf, normalizeAiTags, regionsWithOrg, tagInputOf, tagModelOf, type AiTags } from "./aiTags";

const tags = (over: Partial<AiTags> = {}): AiTags => ({
  regions: [],
  ages: [],
  minors_only: false,
  targets: [],
  industries: [],
  topics: [],
  ...over,
});

describe("tagInputOf", () => {
  it("정해진 원문 필드만 이름과 함께 한 줄씩 넣고, 빈 값은 뺍니다", () => {
    const text = tagInputOf("gov24", { 서비스명: "청년 월세 지원", 지원대상: "  만 19~34세\n무주택 청년 ", 선정기준: "", 조회수: 99 });

    expect(text).toBe("서비스명: 청년 월세 지원\n지원대상: 만 19~34세 무주택 청년");
  });
});

describe("contentHashOf", () => {
  it("조회수처럼 태깅에 안 쓰는 값이 바뀌면 지문이 그대로입니다", () => {
    const raw = { 서비스명: "청년 월세 지원", 조회수: 1 };

    expect(contentHashOf("gov24", raw)).toBe(contentHashOf("gov24", { ...raw, 조회수: 2 }));
  });

  it("지원 대상 같은 내용이 바뀌면 지문이 달라집니다", () => {
    const raw = { 서비스명: "청년 월세 지원", 지원대상: "만 19~34세" };

    expect(contentHashOf("gov24", raw)).not.toBe(contentHashOf("gov24", { ...raw, 지원대상: "만 19~39세" }));
  });
});

describe("normalizeAiTags", () => {
  it("네 나이대를 모두 붙였으면 나이 제한 없음(빈 배열)으로 바꿉니다", () => {
    expect(normalizeAiTags(tags({ ages: ["child", "youth", "middle", "senior"] })).ages).toEqual([]);
  });

  it("어른 세 나이대만 붙였으면 그대로 둡니다 (아동·청소년은 대상이 아니다)", () => {
    expect(normalizeAiTags(tags({ ages: ["youth", "middle", "senior"] })).ages).toEqual(["middle", "senior", "youth"]);
  });

  it("미성년자 전용이면 나이대는 아동·청소년 하나입니다", () => {
    expect(normalizeAiTags(tags({ minors_only: true, ages: ["youth"] })).ages).toEqual(["child"]);
    expect(normalizeAiTags(tags({ minors_only: true, ages: [] })).ages).toEqual(["child"]);
  });

  it("아동·청소년과 청년에 걸친 공고는 두 나이대를 모두 둡니다 (고등학생·대학생 장학금)", () => {
    expect(normalizeAiTags(tags({ ages: ["youth", "child"] })).ages).toEqual(["child", "youth"]);
  });

  it("값의 중복을 없애고 정렬해 저장합니다", () => {
    expect(normalizeAiTags(tags({ topics: ["startup", "fund", "startup"], regions: ["46", "29"] }))).toMatchObject({
      topics: ["fund", "startup"],
      regions: ["29", "46"],
    });
  });
});

describe("tagModelOf", () => {
  it("기간 있는 공고는 정확한 모델, 상시 혜택은 저렴한 모델을 씁니다", () => {
    expect(tagModelOf(false)).toBe("claude-opus-5-5");
    expect(tagModelOf(true)).toBe("claude-haiku-5-5");
  });
});

describe("대상(가구 상황) 태그", () => {
  it("중복을 없애고 정렬해 저장합니다", () => {
    expect(normalizeAiTags(tags({ targets: ["lowincome", "disabled", "lowincome"] })).targets).toEqual(["disabled", "lowincome"]);
  });
});

describe("regionsWithOrg", () => {
  it("지자체 공고를 AI가 전국으로 보면 기관 시·도로 둡니다", () => {
    expect(regionsWithOrg([], "서울특별시 종로구")).toEqual(["11"]);
  });

  it("AI가 다른 시·도를 고르면 기관 시·도로 바로잡습니다", () => {
    expect(regionsWithOrg(["29"], "강원특별자치도 춘천시")).toEqual(["51"]);
  });

  it("AI 지역이 기관 시·도나 제목의 [지역]과 겹치면 그대로 둡니다", () => {
    expect(regionsWithOrg(["46"], "전남광주통합특별시 광산구")).toEqual(["46"]);
    expect(regionsWithOrg(["27", "47"], "대구광역시", "[대구ㆍ경북] 멘토링 지원")).toEqual(["27", "47"]);
    expect(regionsWithOrg(["47"], "전북특별자치도", "[경북] 김천시 운전자금")).toEqual(["47"]);
    expect(regionsWithOrg([], "전남광주통합특별시")).toEqual(["29", "46"]);
  });

  it("중앙부처·공공기관 공고는 AI 지역을 그대로 씁니다", () => {
    expect(regionsWithOrg([], "고용노동부")).toEqual([]);
    expect(regionsWithOrg(["41"], "한국토지주택공사")).toEqual(["41"]);
    expect(regionsWithOrg([], "서울 AI 허브")).toEqual([]);
  });
});

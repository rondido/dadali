// 기업마당(중소벤처기업부) 지원사업 공고 → 혜택모아 공고
// API: https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do (기업마당에서 따로 받는 인증키, 마감되지 않은 공고만 준다)
// 소상공인·중소기업 대상 공고가 대부분이라 분류는 "기업·소상공인", 창업 분야만 "창업"으로 둔다
import type { IsoDate } from "@/domain/notice/notice";
import { REGIONS, type RegionCode, type Topic } from "@/domain/search/conditionValues";
import { isDistrictOf, orgDistrictOf } from "@/domain/search/districts";
import { contentHashOf } from "./aiTags";
import { parseApplyPeriod, parseCompactDate } from "./dates";
import { cleanText, toSummary, unique, type NoticeRecord } from "./record";
import { sidoCodesOf, sidoCodesOfOrg } from "./regions";

const BIZINFO_HOME = "https://www.bizinfo.go.kr";

// 지원 분야 대분류 → 관심 주제. 기술(R&D)·기타는 맞는 주제가 없어 AI 태깅에 맡긴다
const TOPICS_BY_FIELD: Record<string, Topic[]> = {
  금융: ["fund"],
  인력: ["job"],
  수출: ["export"],
  내수: ["market"],
  창업: ["startup"],
  경영: ["edu"],
};

// 지원 분야 중분류 → 관심 주제 (대분류보다 뜻이 분명한 것만). 대분류 주제에 더한다
const TOPICS_BY_SUBFIELD: Record<string, Topic[]> = {
  융자: ["fund"],
  보증: ["fund"],
  "시설/입지지원": ["facility"],
  해외진출: ["export"],
  해외진출준비: ["export"],
  고용유지: ["job"],
  고용환경개선: ["job"],
  컨설팅: ["edu"],
  온라인: ["market"],
  오프라인: ["market"],
};

// 해시태그의 지역 이름. "전남광주"는 광주·전남을 함께 가리킨다
const REGION_TAGS: Record<string, RegionCode[]> = { 전남광주: ["29", "46"] };

function listOf(value: unknown): string[] {
  return cleanText(value)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// HTML 태그를 걷어 낸 글자 (사업 개요는 편집기 본문 HTML로 온다)
// 문단·줄바꿈 태그는 한 칸 띄우고, 굵게 같은 글자 꾸밈 태그는 그냥 지운다 ("<b>자금</b>을" → "자금을")
function plainText(value: unknown): string {
  return cleanText(
    String(value ?? "")
      .replace(/<\/?(p|br|div|li|ul|ol|tr|td|h\d)\b[^>]*>/gi, " ")
      .replace(/<[^>]*>/g, ""),
  );
}

// 해시태그에서 시·도를 찾고, 없으면 기관명 앞 단어로 찾는다. 둘 다 없으면 전국(빈 배열)
// 실제 응답의 필드 이름은 hashtags다 (명세에는 hashTags)
// 전국 공고는 해시태그에 시·도 17곳을 모두 나열하므로, 전부 있으면 전국으로 본다
function regionCodesOf(item: Record<string, unknown>): RegionCode[] {
  const fromTags = unique(listOf(item.hashtags ?? item.hashTags).flatMap((tag) => REGION_TAGS[tag] ?? sidoCodesOf(tag)));
  if (fromTags.length >= REGIONS.length) return [];
  if (fromTags.length > 0) return fromTags;
  return sidoCodesOfOrg(cleanText(item.jrsdInsttNm) || cleanText(item.author));
}

const COMPACT_RANGE = /(\d{8})\s*[~∼～\-–]\s*(\d{8})/;

type Period = Pick<NoticeRecord, "applyStart" | "applyEnd" | "isAlways" | "parseStatus">;

// 신청 기간: "2026-12-01 ~ 2026-12-31"처럼 날짜로 오는 건 4분의 1쯤이고,
// 나머지는 "예산 소진시까지", "상시 접수", "선착순 접수", "세부사업별 상이" 같은 문구다.
// 이 API는 마감되지 않은 공고만 주므로, 날짜가 없는 문구는 지금 신청할 수 있는 상시 공고로 둔다
// 날짜처럼 보이는데 읽지 못한 것만 확인 필요로 남긴다
export function periodOf(value: unknown): Period {
  const text = cleanText(value);
  const compact = COMPACT_RANGE.exec(text);
  if (compact) {
    const start: IsoDate | null = parseCompactDate(compact[1]);
    const end: IsoDate | null = parseCompactDate(compact[2]);
    if (start && end && start <= end) return { applyStart: start, applyEnd: end, isAlways: false, parseStatus: "ok" };
  }
  const period = parseApplyPeriod(text);
  if (period.kind === "range") return { applyStart: period.start, applyEnd: period.end, isAlways: false, parseStatus: "ok" };
  if (period.kind === "until") return { applyStart: null, applyEnd: period.end, isAlways: false, parseStatus: "ok" };
  if (period.kind === "none") return { applyStart: null, applyEnd: null, isAlways: true, parseStatus: "no_date" };
  return { applyStart: null, applyEnd: null, isAlways: false, parseStatus: "check" };
}

// 상세 주소는 "/web/lay1/..."처럼 사이트 안 경로로 오기도 한다
function detailUrlOf(item: Record<string, unknown>): string {
  const url = cleanText(item.pblancUrl) || cleanText(item.link);
  if (!url) return BIZINFO_HOME;
  if (url.startsWith("/")) return `${BIZINFO_HOME}${url}`;
  return url;
}

// 시·군·구 사업은 소관기관이 시·도로만 오고, 시·군·구는 제목 머리에 있다 ("[경기] 부천시 2026년 ...", 소관기관 "경기도")
// 기관명에 붙여("경기도 부천시") 화면에서 다른 시·군·구를 고르면 빠지게 한다 (orgDistrictOf와 같은 모양)
const TITLE_DISTRICT = /^\[[^\]]+\]\s*([가-힣]+[시군구])\s/;

export function orgOf(item: Record<string, unknown>, title: string): string {
  const org = cleanText(item.jrsdInsttNm) || cleanText(item.author);
  // 특례시는 시 이름으로 맞춘다 ("용인특례시" → "용인시")
  const name = TITLE_DISTRICT.exec(title)?.[1]?.replace(/특례시$/, "시");
  if (!org || !name || org.includes(" ")) return org;
  const district = orgDistrictOf(`${org} ${name}`);
  return district && district.regions.some((region) => isDistrictOf(region, name)) ? `${org} ${name}` : org;
}

export function fromBizinfo(item: Record<string, unknown>): NoticeRecord {
  const field = cleanText(item.pldirSportRealmLclasCodeNm) || cleanText(item.lcategory);
  const title = cleanText(item.pblancNm) || cleanText(item.title);
  const org = orgOf(item, title);

  return {
    source: "bizinfo",
    sourceId: cleanText(item.pblancId) || cleanText(item.seq),
    title,
    org: org || cleanText(item.excInsttNm) || "기업마당",
    categoryId: field === "창업" ? "C02" : "C03",
    ...periodOf(item.reqstBeginEndDe ?? item.reqstDt),
    detailUrl: detailUrlOf(item),
    summaryText: toSummary(plainText(item.bsnsSumryCn ?? item.description)),
    topics: unique([
      ...(TOPICS_BY_FIELD[field] ?? []),
      ...(TOPICS_BY_SUBFIELD[cleanText(item.pldirSportRealmMlsfcCodeNm)] ?? []),
    ]),
    ageGroups: [],
    regionCodes: regionCodesOf(item),
    targets: [],
    industries: [],
    rawPayload: item,
    contentHash: contentHashOf("bizinfo", item),
  };
}

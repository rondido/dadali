// 기업마당(중소벤처기업부) 지원사업 공고 → 혜택모아 공고
// API: https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do (기업마당에서 따로 받는 인증키, 마감되지 않은 공고만 준다)
// 소상공인·중소기업 대상 공고가 대부분이라 분류는 "기업·소상공인", 창업 분야만 "창업"으로 둔다
import type { IsoDate } from "@/domain/notice/notice";
import type { RegionCode, Topic } from "@/domain/search/conditionValues";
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
function regionCodesOf(item: Record<string, unknown>): RegionCode[] {
  const fromTags = listOf(item.hashTags).flatMap((tag) => REGION_TAGS[tag] ?? sidoCodesOf(tag));
  if (fromTags.length > 0) return unique(fromTags);
  return sidoCodesOfOrg(cleanText(item.jrsdInsttNm) || cleanText(item.author));
}

const COMPACT_RANGE = /(\d{8})\s*[~∼～\-–]\s*(\d{8})/;
// "예산 소진 시까지", "상시 접수", "수시 모집"처럼 끝 날짜가 없는 공고
const NO_END = /(상시|수시|소진|연중|별도\s*공지|추후\s*공지)/;

type Period = Pick<NoticeRecord, "applyStart" | "applyEnd" | "isAlways" | "parseStatus">;

// 신청 기간: "20261201 ~ 20261231"이 대부분이고, 가끔 "2026-12-01 ~ 2026-12-31"이나 문장으로 온다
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
  if (period.kind === "none" && (text === "" || NO_END.test(text))) {
    return { applyStart: null, applyEnd: null, isAlways: true, parseStatus: "no_date" };
  }
  return { applyStart: null, applyEnd: null, isAlways: false, parseStatus: "check" };
}

// 상세 주소는 "/web/lay1/..."처럼 사이트 안 경로로 오기도 한다
function detailUrlOf(item: Record<string, unknown>): string {
  const url = cleanText(item.pblancUrl) || cleanText(item.link);
  if (!url) return BIZINFO_HOME;
  if (url.startsWith("/")) return `${BIZINFO_HOME}${url}`;
  return url;
}

export function fromBizinfo(item: Record<string, unknown>): NoticeRecord {
  const field = cleanText(item.pldirSportRealmLclasCodeNm) || cleanText(item.lcategory);
  const org = cleanText(item.jrsdInsttNm) || cleanText(item.author);

  return {
    source: "bizinfo",
    sourceId: cleanText(item.pblancId) || cleanText(item.seq),
    title: cleanText(item.pblancNm) || cleanText(item.title),
    org: org || cleanText(item.excInsttNm) || "기업마당",
    categoryId: field === "창업" ? "C02" : "C03",
    ...periodOf(item.reqstBeginEndDe ?? item.reqstDt),
    detailUrl: detailUrlOf(item),
    summaryText: toSummary(plainText(item.bsnsSumryCn ?? item.description)),
    topics: unique(TOPICS_BY_FIELD[field] ?? []),
    ageGroups: [],
    regionCodes: regionCodesOf(item),
    targets: [],
    industries: [],
    rawPayload: item,
    contentHash: contentHashOf("bizinfo", item),
  };
}

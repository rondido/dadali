// 온통청년(한국고용정보원) 청년정책 → 혜택모아 공고
// API: https://www.youthcenter.go.kr/go/ythip/getPlcy (온통청년에서 따로 받는 인증키, 공공데이터포털 키와 별개)
// 응답: { resultCode: 200, result: { pagging: { totCount }, youthPolicyList: [...] } }
// 모두 청년 대상 정책이라 나이대는 청년으로 둔다
import type { IsoDate } from "@/domain/notice/notice";
import { REGIONS, isRegionCode, type RegionCode, type Topic } from "@/domain/search/conditionValues";
import { contentHashOf } from "./aiTags";
import { parseApplyPeriod, parseCompactDate } from "./dates";
import { cleanText, toSummary, unique, type NoticeRecord } from "./record";
import { sidoCodesOfOrg } from "./regions";

const YOUTHCENTER_HOME = "https://www.youthcenter.go.kr";

// 신청기간 구분 코드
export const APPLY_ALWAYS = "0057002"; // 상시
export const APPLY_CLOSED = "0057003"; // 마감

// 정책 대분류 → 관심 주제. 복지문화·참여권리는 맞는 주제가 없어 AI 태깅에 맡긴다
const TOPICS_BY_FIELD: Record<string, Topic[]> = {
  일자리: ["job"],
  주거: ["house"],
  교육: ["edu"],
};

// 정책 중분류 이름에 이 말이 있으면 주제를 더한다 ("대출, 이자, 전월세 등 금융지원" → 자금)
const TOPICS_BY_SUBFIELD_WORD: [string, Topic][] = [
  ["창업", "startup"],
  ["금융", "fund"],
  ["대출", "fund"],
  ["취업", "job"],
];

// 시군구 코드 앞 2자리 중 검색 지역 코드와 다른 것 → 지금 코드
// 강원 42→51, 전북 45→52, 전남광주통합특별시 12→광주·전남 둘 다 (검색은 아직 광주·전남을 따로 고른다)
const SIDO_ALIASES: Record<string, RegionCode[]> = { "42": ["51"], "45": ["52"], "12": ["29", "46"] };

function listOf(value: unknown): string[] {
  return cleanText(value)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

// 지역: zipCd는 시군구 5자리 코드를 쉼표로 나열한다 ("11110,11140,...")
// 전국 정책은 시·도 17곳의 시군구를 모두 나열하므로 전부 있으면 전국(빈 배열)으로 본다
// 코드가 없으면 주관기관 이름 앞 단어로 찾는다 ("부산광역시 해운대구" → 부산)
export function regionCodesOf(item: Record<string, unknown>): RegionCode[] {
  const fromZip = unique(
    listOf(item.zipCd)
      .map((zip) => zip.slice(0, 2))
      .flatMap((sido): string[] => SIDO_ALIASES[sido] ?? [sido])
      .filter(isRegionCode),
  );
  if (fromZip.length >= REGIONS.length) return [];
  if (fromZip.length > 0) return fromZip;
  return sidoCodesOfOrg(cleanText(item.sprvsnInstCdNm) || cleanText(item.rgtrUpInstCdNm));
}

const COMPACT_RANGE = /(\d{8})\s*[~∼～\-–]\s*(\d{8})/;

type Period = Pick<NoticeRecord, "applyStart" | "applyEnd" | "isAlways" | "parseStatus">;

// 신청 기간: aplyYmd는 "20261201 ~ 20261231"처럼 온다. 회차가 여러 번이면 줄바꿈으로 여러 기간이 이어지는데 첫 기간을 쓴다
// 상시 코드이거나 기간이 비어 있으면 상시 정책으로 둔다
export function periodOf(item: Record<string, unknown>): Period {
  const text = cleanText(item.aplyYmd);
  const compact = COMPACT_RANGE.exec(text);
  if (compact) {
    const start: IsoDate | null = parseCompactDate(compact[1]);
    const end: IsoDate | null = parseCompactDate(compact[2]);
    if (start && end && start <= end) return { applyStart: start, applyEnd: end, isAlways: false, parseStatus: "ok" };
  }
  const period = parseApplyPeriod(text);
  if (period.kind === "range") return { applyStart: period.start, applyEnd: period.end, isAlways: false, parseStatus: "ok" };
  if (period.kind === "until") return { applyStart: null, applyEnd: period.end, isAlways: false, parseStatus: "ok" };
  if (period.kind === "none" || cleanText(item.aplyPrdSeCd) === APPLY_ALWAYS) {
    return { applyStart: null, applyEnd: null, isAlways: true, parseStatus: "no_date" };
  }
  return { applyStart: null, applyEnd: null, isAlways: false, parseStatus: "check" };
}

// 받을 정책만: 마감 코드가 아니고, 신청 기간이 있으면 마감일이 오늘 이후
// 회차가 여러 번이면 마지막 회차의 마감일로 본다 (첫 회차가 끝나도 다음 회차가 남아 있을 수 있다)
export function shouldCollectYouthcenter(item: Record<string, unknown>, today: IsoDate): boolean {
  if (cleanText(item.aplyPrdSeCd) === APPLY_CLOSED) return false;
  const ends = [...cleanText(item.aplyYmd).matchAll(new RegExp(COMPACT_RANGE, "g"))]
    .map((m) => parseCompactDate(m[2]))
    .filter((end): end is IsoDate => end !== null);
  const lastEnd = ends.length > 0 ? ends.sort().at(-1)! : periodOf(item).applyEnd;
  return lastEnd === null || lastEnd >= today;
}

// 원문 주소: 신청 주소 → 참고 주소 → 온통청년 첫 화면. http(s)가 아닌 값("-", "없음")은 건너뛴다
function detailUrlOf(item: Record<string, unknown>): string {
  for (const key of ["aplyUrlAddr", "refUrlAddr1", "refUrlAddr2"]) {
    const url = cleanText(item[key]);
    if (/^https?:\/\//i.test(url)) return url;
  }
  return YOUTHCENTER_HOME;
}

export function fromYouthcenter(item: Record<string, unknown>): NoticeRecord {
  const field = cleanText(item.lclsfNm);
  const subfield = cleanText(item.mclsfNm);
  const summary = [cleanText(item.plcyExplnCn), cleanText(item.plcySprtCn)].filter(Boolean).join(" ");

  return {
    source: "youthcenter",
    sourceId: cleanText(item.plcyNo),
    title: cleanText(item.plcyNm),
    org: cleanText(item.sprvsnInstCdNm) || cleanText(item.operInstCdNm) || cleanText(item.rgtrInstCdNm) || "온통청년",
    categoryId: subfield.includes("창업") ? "C02" : "C01",
    ...periodOf(item),
    detailUrl: detailUrlOf(item),
    summaryText: toSummary(summary),
    topics: unique([
      ...(TOPICS_BY_FIELD[field] ?? []),
      ...TOPICS_BY_SUBFIELD_WORD.filter(([word]) => subfield.includes(word)).map(([, topic]) => topic),
    ]),
    ageGroups: ["youth"],
    regionCodes: regionCodesOf(item),
    targets: [],
    industries: [],
    rawPayload: item,
    contentHash: contentHashOf("youthcenter", item),
  };
}

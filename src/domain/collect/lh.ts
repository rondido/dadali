// LH(한국토지주택공사) 분양·임대 공고 → 혜택모아 공고
// API: https://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1 (공공데이터포털 키, 서비스별 활용신청 필요)
// 응답: [ { dsSch: [...] }, { dsList: [...], resHeader: [...] } ]
// 주거(임대·분양·신혼희망)는 개인 혜택, 상가·어린이집은 운영자를 뽑는 공고라 기업·소상공인으로 둔다
// 토지(택지·용지 매각)는 지원사업이 아니라 수집할 때 뺀다 (shouldCollectLh)
import type { IsoDate } from "@/domain/notice/notice";
import type { RegionCode, Topic } from "@/domain/search/conditionValues";
import { contentHashOf } from "./aiTags";
import { cleanText, type NoticeRecord } from "./record";
import { sidoCodesOf } from "./regions";

const LH_HOME = "https://apply.lh.or.kr";

// 공고 대분류 코드
const UPPER_LAND = "01"; // 토지
const UPPER_STORE = "22"; // 상가

// 이미 끝난 공고 상태
const CLOSED_STATES = new Set(["접수마감", "당첨자발표"]);

// "2026.12.15" 또는 "20261215" → "2026-12-15"
export function lhDateOf(value: unknown): IsoDate | null {
  const digits = cleanText(value).replace(/\D/g, "");
  if (!/^\d{8}$/.test(digits)) return null;
  const iso = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
}

// 받을 공고만: 토지가 아니고, 끝난 상태가 아니며, 마감일이 오늘 이후
export function shouldCollectLh(item: Record<string, unknown>, today: IsoDate): boolean {
  if (cleanText(item.UPP_AIS_TP_CD) === UPPER_LAND) return false;
  if (CLOSED_STATES.has(cleanText(item.PAN_SS))) return false;
  const end = lhDateOf(item.CLSG_DT);
  return end !== null && end >= today;
}

// 지역: "서울특별시", "전남광주통합특별시", "대구광역시 외"(대구 일대), "전국"
export function regionCodesOf(item: Record<string, unknown>): RegionCode[] {
  const name = cleanText(item.CNP_CD_NM).replace(/\s*외$/, "");
  if (!name || name === "전국") return [];
  return sidoCodesOf(name);
}

const isStoreOrDaycare = (item: Record<string, unknown>) =>
  cleanText(item.UPP_AIS_TP_CD) === UPPER_STORE || cleanText(item.AIS_TP_CD_NM).includes("어린이집");

function topicsOf(item: Record<string, unknown>): Topic[] {
  if (cleanText(item.UPP_AIS_TP_CD) === UPPER_STORE) return ["facility"];
  if (isStoreOrDaycare(item)) return [];
  return ["house"];
}

export function fromLh(item: Record<string, unknown>): NoticeRecord {
  const kind = cleanText(item.AIS_TP_CD_NM);
  const upper = cleanText(item.UPP_AIS_TP_NM);
  const url = cleanText(item.DTL_URL) || cleanText(item.DTL_URL_MOB);

  return {
    source: "lh",
    sourceId: cleanText(item.PAN_ID),
    title: cleanText(item.PAN_NM),
    org: "한국토지주택공사",
    categoryId: isStoreOrDaycare(item) ? "C03" : "C01",
    applyStart: lhDateOf(item.PAN_NT_ST_DT),
    applyEnd: lhDateOf(item.CLSG_DT),
    isAlways: false,
    parseStatus: lhDateOf(item.CLSG_DT) ? "ok" : "check",
    detailUrl: /^https?:\/\//i.test(url) ? url : LH_HOME,
    summaryText: kind && upper && kind !== upper ? `LH ${upper} · ${kind} 모집공고` : `LH ${kind || upper} 모집공고`,
    topics: topicsOf(item),
    ageGroups: [],
    regionCodes: regionCodesOf(item),
    targets: [],
    industries: [],
    rawPayload: item,
    contentHash: contentHashOf("lh", item),
  };
}

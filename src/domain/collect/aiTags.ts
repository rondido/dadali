// AI 태깅 (검색 정확도 개선): 공고 원문을 Claude에 주고 검색용 태그(지역·나이대·대상·업종·주제)를 받는다
// 수집 규칙(kstartup.ts, gov24.ts)이 비워 둔 태그가 "전체 대상"으로 통과해 검색 결과에 관련 없는 공고가 섞이는 문제를 줄인다
import { createHash } from "node:crypto";
import { z } from "zod";
import { AGE_GROUPS, INDUSTRIES, REGIONS, TARGETS, TOPICS, type RegionCode } from "@/domain/search/conditionValues";
import type { NoticeRecord } from "./record";
import { sidoCodesOfOrg } from "./regions";

const values = <T extends { value: string }>(options: readonly T[]) =>
  options.map((o) => o.value) as [T["value"], ...T["value"][]];

export const AiTagsSchema = z.object({
  regions: z.array(z.enum(values(REGIONS))),
  ages: z.array(z.enum(values(AGE_GROUPS))),
  minors_only: z.boolean(),
  targets: z.array(z.enum(values(TARGETS))),
  industries: z.array(z.enum(values(INDUSTRIES))),
  topics: z.array(z.enum(values(TOPICS))),
});
export type AiTags = z.infer<typeof AiTagsSchema>;

// 기간 있는 공고(접수 예정·접수 중 열, 사람들이 가장 먼저 보는 것)는 정확한 모델, 1만 건이 넘는 상시 혜택은 저렴한 모델
// 50건 비교 시험에서 정한 배분 (예산 $5 안에서 처음 전체 태깅 약 $1.2)
export const TAG_MODEL_DATED = "claude-opus-5-5";
export const TAG_MODEL_ALWAYS = "claude-haiku-5-5";

export function tagModelOf(isAlways: boolean): string {
  return isAlways ? TAG_MODEL_ALWAYS : TAG_MODEL_DATED;
}

export const TAG_SYSTEM_PROMPT = `너는 한국 정부·공공 지원사업을 검색용 태그로 분류한다. 공고 원문만 근거로 쓰고, 원문에 없는 조건을 짐작해 넣지 않는다.

regions: 신청할 수 있는 사람의 거주지·사업장이 특정 시·도로 제한될 때만 그 시·도 코드. 전국 대상이거나 제한이 없으면 빈 배열.
  시·군·구, 구청, 시청, 지역 센터가 운영해 그 지역 주민·사업자만 대상이면 해당 시·도 코드를 넣는다.
  코드: ${REGIONS.map((r) => `${r.value} ${r.label}`).join(", ")}.
  특별자치도는 셋이니 헷갈리지 않는다: 강원특별자치도 = 51 강원, 전북특별자치도 = 52 전북, 제주특별자치도 = 50 제주. 전북(전라북도)과 전남(전라남도)도 다른 곳이다.
ages: 신청 자격에 나이 제한이 있을 때만. child = 만 18세 이하(영유아·아동·청소년·초중고생), youth = 대략 만 19~39세(청년), middle = 40~64세(중장년·신중년), senior = 65세 이상(노인·어르신).
  혜택을 받는 사람의 나이로 정한다. 보호자가 대신 신청하더라도 혜택이 아이에게 가면 child.
  나이 범위가 여러 그룹에 걸치면 해당 그룹을 모두 넣는다 (예: 고등학생·대학생 장학금 = child, youth). 나이 제한이 없으면 빈 배열.
minors_only: 대상이 만 18세 이하뿐이면 true. 그 경우 ages는 child 하나.
targets: 신청 자격이 특정 처지의 사람·가구로 정해질 때만(여러 개 가능). parent 임산부·출산 가정·영유아 양육 가정, disabled 장애인과 그 가족,
  lowincome 기초생활수급자·차상위·저소득층처럼 소득 기준을 넘으면 받을 수 없는 혜택, singleparent 한부모·미혼모·조손 가정, multichild 다자녀 가정,
  veteran 국가유공자·보훈대상자·제대군인, multicultural 다문화가족·결혼이민자·외국인. 이런 제한 없이 누구나 받을 수 있으면 빈 배열.
  여러 대상 중 하나면 되는 혜택(예: 기초수급자·차상위·장애인 가구)은 해당하는 것을 모두 넣는다.
industries: 특정 업종 종사자·사업자만 대상일 때만. mfg 제조, it IT·지식서비스, retail 도소매·음식, agri 농림어업, culture 문화·콘텐츠, etc 그 밖의 특정 업종. 업종 제한이 없으면 빈 배열.
topics: 지원 내용의 성격(여러 개 가능). facility 시설·인테리어·장비, house 주거, fund 현금·보조금·대출·융자·보험료 지원, job 일자리·취업, startup 창업, export 수출·해외진출, edu 교육·훈련·멘토링·컨설팅, market 판로·마케팅·홍보, digital 디지털 전환·스마트화. 어느 것에도 맞지 않으면 빈 배열.`;

// 태깅에 쓰는 원문 필드. 조회수처럼 매번 바뀌는 값은 빼야 지문(contentHash)이 내용이 바뀔 때만 달라진다
const TAG_FIELDS: Record<NoticeRecord["source"], string[]> = {
  kstartup: [
    "biz_pbanc_nm", "pbanc_ntrp_nm", "supt_biz_clsfc", "supt_regin", "aply_trgt", "aply_trgt_ctnt",
    "aply_excl_trgt_ctnt", "biz_trgt_age", "biz_enyy", "pbanc_ctnt",
  ],
  gov24: [
    "서비스명", "소관기관명", "소관기관유형", "서비스분야", "사용자구분", "지원유형", "서비스목적요약",
    "지원대상", "선정기준", "지원내용",
  ],
  bizinfo: [
    "pblancNm", "jrsdInsttNm", "excInsttNm", "pldirSportRealmLclasCodeNm", "pldirSportRealmMlsfcCodeNm", "trgetNm",
    "hashtags", "bsnsSumryCn",
  ],
  // 상태(PAN_SS)·건수(ALL_CNT)·순번(RNUM)은 매번 바뀌어 넣지 않는다
  lh: ["PAN_NM", "UPP_AIS_TP_NM", "AIS_TP_CD_NM", "CNP_CD_NM"],
  youthcenter: [
    "plcyNm", "sprvsnInstCdNm", "lclsfNm", "mclsfNm", "plcyKywdNm", "plcyExplnCn", "plcySprtCn",
    "sprtTrgtMinAge", "sprtTrgtMaxAge", "earnEtcCn", "addAplyQlfcCndCn", "ptcpPrpTrgtCn", "zipCd",
  ],
};

const FIELD_MAX = 1500; // 한 필드가 아주 길어도 비용이 튀지 않게 자른다

export function tagInputOf(source: NoticeRecord["source"], raw: Record<string, unknown>): string {
  return TAG_FIELDS[source]
    .map((key) => [key, raw[key]] as const)
    .filter(([, value]) => value != null && String(value).trim() !== "")
    .map(([key, value]) => `${key}: ${String(value).replace(/\s+/g, " ").trim().slice(0, FIELD_MAX)}`)
    .join("\n");
}

// 태깅 입력의 지문. 이 값이 그대로면 다시 태깅하지 않고, 수집이 AI 태그를 덮어쓰지 않는다
export function contentHashOf(source: NoticeRecord["source"], raw: Record<string, unknown>): string {
  return createHash("sha1").update(tagInputOf(source, raw)).digest("hex");
}

const sorted = <T extends string>(list: T[]) => [...new Set(list)].sort();

// 지자체 기관(기관명 첫 단어가 시·도 정식 이름)의 공고는 그 시·도 주민·사업자 대상으로 본다.
// AI가 전국(빈 배열)으로 보거나 엉뚱한 시·도를 고르면 기관 시·도로 바로잡는다 (예: 강원 춘천시 공고를 광주로, 전북을 전남으로 붙인 경우)
// AI 지역이 기관 시·도나 제목 머리의 [지역]과 하나라도 겹치면 그대로 둔다 ("[대구ㆍ경북]"처럼 여러 시·도 대상, 기관이 잘못 적힌 원본)
// "서울 AI 허브"처럼 지역 이름으로 시작하는 공공기관은 지자체로 보지 않는다
const SIDO_FULL_NAME = /^[가-힣]+(특별시|광역시|특별자치시|특별자치도|도)$/;
const TITLE_REGIONS = /^\[([^\]]+)\]/;

export function regionsWithOrg(regions: RegionCode[], org: string, title = ""): RegionCode[] {
  const first = org.trim().split(/\s+/)[0] ?? "";
  const fromOrg = SIDO_FULL_NAME.test(first) ? sidoCodesOfOrg(first) : [];
  if (fromOrg.length === 0) return regions;
  const fromTitle = (TITLE_REGIONS.exec(title)?.[1] ?? "").split(/[ㆍ·,\s]+/).flatMap((name) => sidoCodesOfOrg(name));
  if (regions.some((code) => fromOrg.includes(code) || fromTitle.includes(code))) return regions;
  return sorted(fromOrg);
}

// 모델 답을 저장할 모양으로 다듬는다
// - 네 나이대를 모두 붙인 건 "나이 제한 없음"과 같다 (빈 배열 = 전체 대상 규칙에 맞춘다)
// - 미성년자 전용이면 나이대는 아동·청소년 하나다
export function normalizeAiTags(tags: AiTags): AiTags {
  const ages: AiTags["ages"] = tags.minors_only
    ? ["child"]
    : new Set(tags.ages).size === AGE_GROUPS.length
      ? []
      : sorted(tags.ages);
  return {
    regions: sorted(tags.regions),
    ages,
    minors_only: tags.minors_only,
    targets: sorted(tags.targets),
    industries: sorted(tags.industries),
    topics: sorted(tags.topics),
  };
}

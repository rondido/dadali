/**
 * 공고 수집 스크립트 (기획서 13장 데이터 수집 정책)
 *
 * 실행: npm run collect            모든 소스
 *       npm run collect -- gov24   한 소스만
 *
 * 인증키: K-Startup·정부24·LH는 공공데이터포털 키(DATA_GO_KR_KEY, LH는 포털에서 따로 활용신청), 기업마당은 기업마당에서 받은 키(BIZINFO_KEY),
 * 온통청년은 온통청년에서 받은 키(YOUTH_API_KEY).
 * 따로 받는 키(BIZINFO_KEY, YOUTH_API_KEY)가 없으면 그 소스만 건너뛴다 (키를 받기 전에도 수집이 실패로 표시되지 않게)
 *
 * 하는 일: 공공데이터 API에서 받아 변환(src/domain/collect) → notice에 저장 → sync_log에 기록
 * - source + source_id가 같으면 고치고, 없으면 추가한다. 운영자가 고정한(is_locked) 공고는 건너뛴다
 * - 소스별로 따로 실행해 하나가 실패해도 나머지는 반영한다. 실패하면 기존 데이터는 그대로 둔다
 */
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const DEFAULT_URLS = {
  kstartup: "https://apis.data.go.kr/B552735/kisedKstartupService01/getAnnouncementInformation01",
  gov24: "https://api.odcloud.kr/api/gov24/v3/serviceList",
  bizinfo: "https://www.bizinfo.go.kr/uss/rss/bizinfoApi.do",
  lh: "https://apis.data.go.kr/B552555/lhLeaseNoticeInfo1/lhLeaseNoticeInfo1",
  youthcenter: "https://www.youthcenter.go.kr/go/ythip/getPlcy",
};

// 따로 받는 인증키가 있어야 하는 소스. 키가 없으면 그 소스만 건너뛴다
const OWN_KEYS: Partial<Record<SourceName, string>> = { bizinfo: "BIZINFO_KEY", youthcenter: "YOUTH_API_KEY" };

type SourceName = keyof typeof DEFAULT_URLS;
type Item = Record<string, unknown>;

interface SourceSpec {
  url: string;
  perPage: number;
  // 모집 중인 공고만 받는다 (K-Startup 전체 3만 건 중 모집 중은 수백 건)
  cond: Record<string, string>;
}

const SOURCES: Record<SourceName, SourceSpec> = {
  kstartup: { url: process.env.KSTARTUP_URL || DEFAULT_URLS.kstartup, perPage: 500, cond: { "rcrt_prgs_yn::EQ": "Y" } },
  gov24: { url: process.env.GOV24_URL || DEFAULT_URLS.gov24, perPage: 1000, cond: {} },
  // 기업마당은 한 번에 전부 받는다 (fetchBizinfo, perPage·cond를 쓰지 않음)
  bizinfo: { url: process.env.BIZINFO_URL || DEFAULT_URLS.bizinfo, perPage: 0, cond: {} },
  // LH는 최근 1년 안에 게시된 공고를 1,000건씩 받아 아직 마감 전인 주거·상가 공고만 남긴다 (fetchLh)
  lh: { url: process.env.LH_URL || DEFAULT_URLS.lh, perPage: 1000, cond: {} },
  // 온통청년은 전체 약 4천 건을 100건씩 받는다 (fetchYouthcenter)
  youthcenter: { url: process.env.YOUTH_URL || DEFAULT_URLS.youthcenter, perPage: 100, cond: {} },
};

const LH_LOOKBACK_DAYS = 365; // 접수가 길게 열려 있는 공고(선착순 등)도 놓치지 않게

const MAX_PAGES = 50; // 응답이 이상해도 끝없이 돌지 않게
const BATCH = 500;

// GitHub Secrets에 붙여 넣을 때 섞이기 쉬운 앞뒤 공백·줄바꿈·따옴표를 걷어 낸다 (섞이면 "등록되지 않은 인증키"로 거절된다)
function cleanKey(value: string | undefined): string {
  return (value ?? "").trim().replace(/^(["'])(.*)\1$/, "$2").trim();
}

function serviceKey(): string {
  const key = cleanKey(process.env.DATA_GO_KR_KEY);
  if (!key) throw new Error("DATA_GO_KR_KEY가 없어요. .env.local 또는 GitHub Secrets를 확인하세요.");
  // Encoding 키(이미 %가 들어 있음)는 그대로, Decoding 키는 인코딩해서 붙인다
  return key.includes("%") ? key : encodeURIComponent(key);
}

// 오류 메시지에 인증키가 섞여 기록되지 않게 가린다
function maskKey(text: string): string {
  return text.replace(/(serviceKey|crtfcKey|apiKeyNm)=[^&\s"<]*/g, "$1=***");
}

// 기업마당: 마감되지 않은 공고를 한 번에 받는다 (searchCnt=0이면 전부). 응답은 { jsonArray: [...] }
// 키가 틀리면 200 응답에 { reqErr: "..." }가 온다
async function fetchBizinfo(spec: SourceSpec): Promise<Item[]> {
  const params = new URLSearchParams({ crtfcKey: cleanKey(process.env.BIZINFO_KEY), dataType: "json", searchCnt: "0" });
  const res = await fetch(`${spec.url}?${params}`);
  const body = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${maskKey(body.slice(0, 200))}`);
  const json = JSON.parse(body) as { jsonArray?: Item[] | { item?: Item[] }; reqErr?: string };
  if (json.reqErr) throw new Error(`기업마당 API 오류: ${json.reqErr}`);
  return Array.isArray(json.jsonArray) ? json.jsonArray : (json.jsonArray?.item ?? []);
}

// LH: 공고 게시일 구간(PAN_ST_DT~PAN_ED_DT)으로 받는다. 응답은 [ { dsSch }, { dsList, resHeader } ]
// 최신 게시순으로 오며 건수는 각 항목의 ALL_CNT에 있다
async function fetchLh(spec: SourceSpec): Promise<Item[]> {
  const { shouldCollectLh } = await import("../src/domain/collect/lh");
  const compact = (date: Date) => date.toISOString().slice(0, 10).replace(/-/g, "");
  const now = new Date(Date.now() + 9 * 60 * 60 * 1000); // 한국 시간 기준 날짜
  const from = new Date(now.getTime() - LH_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const today = now.toISOString().slice(0, 10);

  const items: Item[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const params = new URLSearchParams({
      PG_SZ: String(spec.perPage),
      PAGE: String(page),
      PAN_ST_DT: compact(from),
      PAN_ED_DT: compact(now),
    });
    const res = await fetch(`${spec.url}?serviceKey=${serviceKey()}&${params}`);
    const body = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${maskKey(body.slice(0, 200))}`);
    const json = JSON.parse(body) as { dsList?: Item[] }[];
    const list = json.find((part) => Array.isArray(part.dsList))?.dsList ?? [];
    items.push(...list);
    if (list.length < spec.perPage || items.length >= Number(list[0]?.ALL_CNT ?? Infinity)) break;
  }
  return items.filter((item) => shouldCollectLh(item, today));
}

// 온통청년: 페이지(pageNum)마다 100건. 응답은 { resultCode, resultMessage, result: { pagging: { totCount }, youthPolicyList } }
// 신청기간이 끝난 정책(마감 코드이거나 마감일이 지난 것)은 받지 않는다
async function fetchYouthcenter(spec: SourceSpec): Promise<Item[]> {
  const { shouldCollectYouthcenter } = await import("../src/domain/collect/youthcenter");
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10); // 한국 시간 기준 오늘
  const items: Item[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const params = new URLSearchParams({
      apiKeyNm: cleanKey(process.env.YOUTH_API_KEY),
      pageNum: String(page),
      pageSize: String(spec.perPage),
      rtnType: "json",
    });
    const res = await fetch(`${spec.url}?${params}`);
    const body = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${maskKey(body.slice(0, 200))}`);
    const json = JSON.parse(body) as {
      resultCode?: number;
      resultMessage?: string;
      result?: { pagging?: { totCount?: number }; youthPolicyList?: Item[] };
    };
    if (json.resultCode !== 200) throw new Error(`온통청년 API 오류: ${maskKey(String(json.resultMessage ?? json.resultCode))}`);
    const list = json.result?.youthPolicyList ?? [];
    items.push(...list);
    if (list.length < spec.perPage || items.length >= (json.result?.pagging?.totCount ?? Infinity)) break;
  }
  return items.filter((item) => shouldCollectYouthcenter(item, today));
}

async function fetchAll(spec: SourceSpec): Promise<Item[]> {
  const items: Item[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const params = new URLSearchParams({ page: String(page), perPage: String(spec.perPage), returnType: "json" });
    for (const [k, v] of Object.entries(spec.cond)) params.set(`cond[${k}]`, v);
    const res = await fetch(`${spec.url}?serviceKey=${serviceKey()}&${params}`);
    const body = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${maskKey(body.slice(0, 200))}`);

    const json = JSON.parse(body) as { data?: Item[]; matchCount?: number };
    const data = json.data ?? [];
    items.push(...data);
    if (data.length < spec.perPage || items.length >= (json.matchCount ?? Infinity)) break;
  }
  return items;
}

async function collect(source: SourceName) {
  // dotenv가 환경변수를 넣은 뒤에 DB 연결을 연다
  const { db } = await import("../src/db/client");
  const { notice, syncLog } = await import("../src/db/schema");
  const { fromKstartup } = await import("../src/domain/collect/kstartup");
  const { fromGov24 } = await import("../src/domain/collect/gov24");
  const { fromBizinfo } = await import("../src/domain/collect/bizinfo");
  const { fromLh } = await import("../src/domain/collect/lh");
  const { fromYouthcenter } = await import("../src/domain/collect/youthcenter");
  const { eq, sql } = await import("drizzle-orm");

  const [log] = await db.insert(syncLog).values({ source, startedAt: new Date() }).returning({ id: syncLog.id });
  const stats = { fetched: 0, inserted: 0, updated: 0, failed: 0 };

  try {
    const items =
      source === "bizinfo"
        ? await fetchBizinfo(SOURCES[source])
        : source === "lh"
          ? await fetchLh(SOURCES[source])
          : source === "youthcenter"
            ? await fetchYouthcenter(SOURCES[source])
            : await fetchAll(SOURCES[source]);
    stats.fetched = items.length;

    const transform = {
      kstartup: fromKstartup,
      gov24: fromGov24,
      bizinfo: fromBizinfo,
      youthcenter: fromYouthcenter,
      lh: fromLh,
    }[source];
    const records = items.flatMap((item) => {
      try {
        const record = transform(item);
        if (!record.sourceId || !record.title) throw new Error("번호나 이름이 없음");
        return [record];
      } catch {
        stats.failed += 1;
        return [];
      }
    });

    // 같은 번호가 한 응답에 두 번 오면 한 번에 저장할 수 없으므로 마지막 것만 남긴다
    const byId = new Map(records.map((r) => [r.sourceId, r]));
    const rows = [...byId.values()];

    // AI로 태깅한 뒤 원문 내용이 그대로면(tag_hash = 새 지문) 태그를 규칙 태그로 덮어쓰지 않는다
    // 내용이 바뀌었으면 규칙 태그로 바꿔 두고, 다음 태깅(npm run tag)이 다시 분류한다
    const keepAiTag = (column: string) =>
      sql.raw(`case when notice.tag_hash = excluded.content_hash then notice.${column} else excluded.${column} end`);

    for (let i = 0; i < rows.length; i += BATCH) {
      const result = await db
        .insert(notice)
        .values(rows.slice(i, i + BATCH))
        .onConflictDoUpdate({
          target: [notice.source, notice.sourceId],
          set: {
            title: sql`excluded.title`,
            org: sql`excluded.org`,
            categoryId: sql`excluded.category_id`,
            applyStart: sql`excluded.apply_start`,
            applyEnd: sql`excluded.apply_end`,
            isAlways: sql`excluded.is_always`,
            parseStatus: sql`excluded.parse_status`,
            detailUrl: sql`excluded.detail_url`,
            summaryText: sql`excluded.summary_text`,
            topics: keepAiTag("topics"),
            ageGroups: keepAiTag("age_groups"),
            regionCodes: keepAiTag("region_codes"),
            industries: keepAiTag("industries"),
            targets: keepAiTag("targets"),
            minorsOnly: keepAiTag("minors_only"),
            rawPayload: sql`excluded.raw_payload`,
            contentHash: sql`excluded.content_hash`,
            updatedAt: sql`now()`,
          },
          // 운영자가 손으로 고친 공고는 덮어쓰지 않는다
          setWhere: sql`${notice.isLocked} = false`,
        })
        // 새로 들어간 행은 xmax가 0이다 (고친 행과 구분)
        .returning({ inserted: sql<boolean>`(xmax = 0)` });
      for (const row of result) stats[row.inserted ? "inserted" : "updated"] += 1;
    }

    await db.update(syncLog).set({ ...stats, ok: true, finishedAt: new Date() }).where(eq(syncLog.id, log.id));
    console.log(`✓ ${source}: 받음 ${stats.fetched} · 추가 ${stats.inserted} · 수정 ${stats.updated} · 변환 실패 ${stats.failed}`);
  } catch (err) {
    const message = maskKey((err as Error).message);
    await db.update(syncLog).set({ ...stats, ok: false, error: message, finishedAt: new Date() }).where(eq(syncLog.id, log.id));
    console.error(`✗ ${source}: ${message}`);
    throw err;
  }
}

async function main() {
  const only = process.argv[2] as SourceName | undefined;
  if (only && !(only in SOURCES)) throw new Error(`알 수 없는 소스: ${only} (${Object.keys(SOURCES).join(", ")} 중 하나)`);

  let failed = false;
  for (const source of only ? [only] : (Object.keys(SOURCES) as SourceName[])) {
    const ownKey = OWN_KEYS[source];
    if (ownKey && !cleanKey(process.env[ownKey])) {
      console.log(`- ${source}: ${ownKey}가 없어 건너뜀`);
      continue;
    }
    try {
      await collect(source);
    } catch {
      failed = true; // 다음 소스는 계속 수집한다
    }
  }

  const { client } = await import("../src/db/client");
  await client.end({ timeout: 5 });
  // 하나라도 실패하면 GitHub Actions가 실패로 표시해 메일로 알린다
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(maskKey((err as Error).message));
  process.exit(1);
});

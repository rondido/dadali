// 링크를 공유할 때 뜨는 미리보기 그림 (카카오톡·슬랙·페이스북 등, 1200×630)
// 빌드할 때 한 번 그려 정적 파일로 둔다. 글꼴은 화면과 같은 Pretendard를 node_modules에서 읽는다
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

export const alt = "혜택모아 - 이번 달 정부지원, 한눈에";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const HEART_PATH =
  "M32 15.5C29 11 25 8 19.5 8C10.5 8 4 15 4 24C4 35 13 44 28 55.5C30.3 57.3 33.7 57.3 36 55.5C51 44 60 35 60 24C60 15 53.5 8 44.5 8C39 8 35 11 32 15.5Z";

const font = (weight: string) =>
  readFile(join(process.cwd(), `node_modules/pretendard/dist/public/static/Pretendard-${weight}.otf`));

export default async function OpengraphImage() {
  const [medium, extraBold] = await Promise.all([font("Medium"), font("ExtraBold")]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(180deg, #ffffff 0%, #eaf1fd 100%)",
          fontFamily: "Pretendard",
        }}
      >
        {/* 로고: 하트 + 서비스명 */}
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <svg width="150" height="140" viewBox="2 4 60 56" fill="none">
            <path d={HEART_PATH} fill="#0A55E0" />
            <rect x="36.5" y="22.5" width="15" height="5" rx="2.5" fill="#FFFFFF" />
            <rect x="41.5" y="17.5" width="5" height="15" rx="2.5" fill="#FFFFFF" />
          </svg>
          <div style={{ display: "flex", fontSize: 132, fontWeight: 800, letterSpacing: "-0.04em" }}>
            <span style={{ color: "#14254A" }}>혜택</span>
            <span style={{ color: "#0A55E0" }}>모아</span>
          </div>
        </div>

        <div style={{ marginTop: 28, fontSize: 52, fontWeight: 800, color: "#14254A", letterSpacing: "-0.03em" }}>
          이번 달 정부지원, 한눈에
        </div>

        {/* 검색창 모양: 무엇을 하는 서비스인지 한눈에 */}
        <div
          style={{
            marginTop: 48,
            display: "flex",
            alignItems: "center",
            width: 760,
            height: 88,
            padding: "0 12px 0 32px",
            borderRadius: 24,
            background: "#ffffff",
            border: "2px solid #d6e2f7",
            boxShadow: "0 12px 32px -12px rgba(20, 37, 74, 0.25)",
          }}
        >
          <svg width="34" height="34" viewBox="0 0 20 20" fill="none">
            <circle cx="9" cy="9" r="5.75" stroke="#5B616E" strokeWidth="1.9" />
            <path d="m13.25 13.25 3.5 3.5" stroke="#5B616E" strokeWidth="1.9" strokeLinecap="round" />
          </svg>
          <div style={{ marginLeft: 18, flex: 1, fontSize: 34, fontWeight: 500, color: "#3D434E" }}>
            서울 사는 청년, 월세 지원
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              height: 64,
              padding: "0 28px",
              borderRadius: 16,
              background: "#2563EB",
              color: "#ffffff",
              fontSize: 30,
              fontWeight: 800,
            }}
          >
            지원사업 찾기
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Pretendard", data: medium, weight: 500, style: "normal" },
        { name: "Pretendard", data: extraBold, weight: 800, style: "normal" },
      ],
    },
  );
}

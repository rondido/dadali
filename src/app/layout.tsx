import type { Metadata } from "next";
// Pretendard 가변 폰트. 글자 범위별로 나뉜 파일 중 화면에 쓰인 글자의 파일만 내려받는다
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./globals.css";

const TITLE = "혜택모아 - 내게 맞는 정부지원사업";
const DESCRIPTION =
  "이번 달 정부지원, 한눈에. 내 상황을 적으면 조건에 맞을 수 있는 정부·공공 지원사업을 접수 예정·접수 중·상시로 나눠 보여드려요.";

// 미리보기 그림 등 절대 주소의 앞부분. 도메인을 연결하면 NEXT_PUBLIC_SITE_URL만 바꾼다
// 없으면 Vercel 운영 주소, 그것도 없으면(로컬) localhost
// 미리보기 배포는 그 배포 자신의 주소를 쓴다 (운영에 아직 없는 그림을 가리키지 않게)
function siteUrl(): URL {
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL) {
    return new URL(`https://${process.env.VERCEL_BRANCH_URL}`);
  }
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return new URL(configured);
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return new URL(`https://${vercel}`);
  return new URL(`http://localhost:${process.env.PORT ?? 3000}`);
}

// 미리보기 그림은 app/opengraph-image.tsx가 만들고 Next가 og:image·twitter:image로 붙인다
export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: "혜택모아",
    url: "/",
    title: TITLE,
    description: DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}

import { expect, test } from "@playwright/test";

test.describe("첫 화면", () => {
  test("접속하면 검색 노출용 사이트 제목이 설정되어 있습니다", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle("혜택모아 - 내게 맞는 정부지원사업");
  });

  test("접속하면 서비스명과 검색창, 둘러볼 목록이 보이고 검색 결과 목록은 보이지 않습니다", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: "혜택모아" })).toBeVisible();
    await expect(page.getByRole("searchbox")).toBeVisible();
    // 샘플 데이터에는 조회수가 없어 많이 찾는 혜택 대신 예시 검색어 탭이 있다
    await page.getByRole("button", { name: "이렇게 찾기" }).click();
    await expect(page.getByRole("list", { name: "예시 검색어" }).getByRole("button", { name: "서울 카페 인테리어" })).toBeVisible();
    await expect(page.getByRole("article")).toHaveCount(0);
  });
});

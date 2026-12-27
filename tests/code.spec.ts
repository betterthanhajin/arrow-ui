import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

async function openCode(page: Page) {
  await page.goto("/?palette=ocean");
  await page.getByRole("button", { name: "Grid" }).tap();
  const button = page.getByRole("button", { name: "코드 보기" });
  await expect(button).toBeVisible();
  await button.tap();
  return page.getByRole("dialog", { name: "Arrow Menu 코드" });
}

test("the downloadable component is the React-only source used by the demo", async ({
  request,
}) => {
  const file = await request.get("/ArrowMenu.tsx");
  expect(file.status()).toBe(200);
  const source = await file.text();
  expect(source).toBe(readFileSync("components/ArrowMenu.tsx", "utf8"));
  expect(source).toContain("export default");
  expect(source).not.toMatch(/from ["'](?!react["'])/);
  expect(source).not.toContain("/arrow-ui.svg");
});

test("copy the component and a configured example without the uploaded file", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  // Keep the system clipboard untouched, including in a local headed run.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value: string) =>
          sessionStorage.setItem("copied", value),
      },
    });
  });
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("/?palette=ocean");
  await page.getByLabel("Custom").setInputFiles("public/arrow-ui.svg");
  await expect(page.getByRole("button", { name: "Reset" })).toBeVisible();
  await page.getByRole("button", { name: "Grid" }).tap();
  await page.getByRole("slider", { name: "크기" }).press("End");
  await page.getByRole("slider", { name: "밀도" }).press("ArrowLeft");
  const trigger = page.getByRole("button", { name: "코드 보기" });
  await trigger.tap();
  const dialog = page.getByRole("dialog", { name: "Arrow Menu 코드" });
  const text = dialog.getByRole("textbox");
  await expect(text).toHaveValue(/export default/);
  const copy = dialog.getByRole("button", { name: "코드 복사" });
  await expect(copy).toBeInViewport({ ratio: 1 });
  await copy.tap();
  const copied = () => page.evaluate(() => sessionStorage.getItem("copied"));
  await expect
    .poll(copied)
    .toBe(readFileSync("components/ArrowMenu.tsx", "utf8"));
  await dialog.getByRole("button", { name: "사용 예시" }).tap();
  await copy.tap();
  await expect.poll(copied).toBe(await text.inputValue());
  const example = await text.inputValue();
  expect(example).toContain('from "./ArrowMenu"');
  expect(example).toContain("columns={18}");
  expect(example).toContain("imageScale={1.4}");
  expect(example).toContain("#32ffeb");
  expect(example).not.toMatch(/blob:|arrow-ui\.svg|betterthanhajin/);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Grid" })).toBeFocused();
  await expect(page.locator("section img").first()).toHaveAttribute(
    "src",
    /^blob:/,
  );
  expect(errors).toEqual([]);
});

test("retry a failed source request and download both files in landscape", async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.route(
    "**/ArrowMenu.tsx",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  const dialog = await openCode(page);
  const retry = dialog.getByRole("button", { name: "다시 시도" });
  await expect(retry).toBeVisible();
  await expect(dialog.getByRole("link", { name: "파일 저장" })).toHaveCount(0);
  await retry.tap();
  const text = dialog.getByRole("textbox");
  await expect(text).toHaveValue(/export default/);
  await expect(
    dialog.getByRole("button", { name: "코드 복사" }),
  ).toBeInViewport({ ratio: 1 });
  for (const filename of ["ArrowMenu.tsx", "Example.tsx"]) {
    const download = page.waitForEvent("download", { timeout: 5000 });
    await dialog.getByRole("link", { name: "파일 저장" }).tap();
    const file = await download;
    expect(file.suggestedFilename()).toBe(filename);
    expect(readFileSync(await file.path(), "utf8")).toBe(
      await text.inputValue(),
    );
    await dialog.getByRole("button", { name: "사용 예시" }).tap();
  }
});

test("clipboard denial selects the code for manual copying", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async () => {
          throw new Error("denied");
        },
      },
    });
  });
  const dialog = await openCode(page);
  const text = dialog.getByRole("textbox");
  await expect(text).toHaveValue(/export default/);
  await dialog.getByRole("button", { name: "코드 복사" }).tap();
  await expect(dialog.getByRole("status")).toContainText("직접 복사");
  expect(
    await text.evaluate(
      (el: HTMLTextAreaElement) =>
        el.selectionStart === 0 && el.selectionEnd === el.value.length,
    ),
  ).toBe(true);
  await dialog.getByRole("button", { name: "닫기" }).tap();
  await expect(dialog).toBeHidden();
});

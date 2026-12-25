import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

test("landing, diagnostics and responsive widths", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await expect(page.getByText("Control API online")).toBeVisible();
  for (const width of [360, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 700 ? 844 : 960 });
    await page.waitForTimeout(400);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    if ([390, 1440].includes(width))
      await page.screenshot({ path: ".local/home-" + width + ".png" });
  }
  await page.getByText("Explore live demo").click();
  await expect(page.getByText("Query time")).toBeVisible();
  expect(errors).toEqual([]);
});
test("verify, sign in, create organization, persist project and sign out", async ({
  page,
}) => {
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  function mail(action: string) {
    const dir = process.env.MAIL_DIR!;
    const m = readdirSync(dir)
      .map((f) => readFileSync(resolve(dir, f), "utf8"))
      .find((s) => s.includes(email) && s.includes(action + "#"));
    if (!m) throw Error("Local mail missing");
    return m.split("\n").at(-1)!;
  }
  const submit = () => page.locator("form button").first().click();
  const credentials = async () => {
    await page.getByLabel("Email").fill(email);
    await page.locator("input[name=password]").fill(password);
    await submit();
  };
  await page.goto("/register");
  await credentials();
  await expect(page.getByText("Check your inbox")).toBeVisible();
  await page.goto(mail("verify-email"));
  await page.getByLabel("Confirm your registration password").fill(password);
  await submit();
  await expect(page.getByText(/all set/)).toBeVisible();
  await credentials();
  await page.getByLabel("Organization name").fill("North Campus");
  await submit();
  await page.getByText("New project").click();
  await page.getByLabel("Project name").fill("CampusFlow");
  await submit();
  await expect(page.locator(".desk").getByText("CampusFlow")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Development")).toBeVisible();
  await page.screenshot({ path: ".local/projects.png" });
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search", { exact: true }).fill("Campus");
  await page.getByRole("dialog").getByText("CampusFlow").click();
  await page.getByText("Add environment").click();
  await expect(page.getByText(/Environments · .*Staging/)).toBeVisible();
  await page.getByLabel("Project name").fill("CampusFlow API");
  await expect(page.getByLabel("Project name")).toHaveValue("CampusFlow API");
  await submit();
  await expect(page.locator(".desk").getByText("CampusFlow API")).toBeVisible();
  await page.setViewportSize({ width: 360, height: 820 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByText("Sign out", { exact: true }).click();
  await page.waitForURL("**/login");
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await submit();
  await expect(page.getByText("Check your inbox")).toBeVisible();
  await page.goto(mail("reset-password"));
  await page.getByLabel("New password").fill(randomUUID());
  await submit();
  await expect(page.getByText(/all set/)).toBeVisible();
});

import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { readMessage } from "../../scripts/test-mail.mjs";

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
  async function mail(action: string) {
    return "/" + action + "#" + (await readMessage(email, action));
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
  await page.goto(await mail("verify-email"));
  await page.getByLabel("Confirm your registration password").fill(password);
  await submit();
  await expect(page.getByText(/all set/)).toBeVisible();
  await credentials();
  await page.getByLabel("Organization name").fill("North Campus");
  await page.reload();
  await expect(page.getByLabel("Organization name")).toHaveValue(
    "North Campus",
  );
  await submit();
  await page.getByText("New project").click();
  await page.getByLabel("Project name").fill("CampusFlow");
  await page.reload();
  await expect(page.getByLabel("Project name")).toHaveValue("CampusFlow");
  await submit();
  await expect(page.locator(".desk").getByText("CampusFlow")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Development")).toBeVisible();
  await page.screenshot({ path: ".local/projects.png" });
  await expect(page.getByText("Live updates", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search", { exact: true }).fill("Campus");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByText("Add environment").click();
  await expect(page.getByText(/Environments · .*Staging/)).toBeVisible();
  await page.getByLabel("Project name").fill("CampusFlow API");
  await expect(page.getByLabel("Project name")).toHaveValue("CampusFlow API");
  await submit();
  await expect(page.locator(".desk").getByText("CampusFlow API")).toBeVisible();
  await page.getByRole("link", { name: "Team", exact: true }).click();
  await page
    .getByLabel("Email", { exact: true })
    .fill(randomUUID() + "@example.test");
  await page.getByRole("button", { name: "Send invitation" }).click();
  await page.getByRole("button", { name: "Revoke", exact: true }).click();
  await expect(page.getByText("Invitation revoked.")).toBeVisible();
  await page.getByRole("link", { name: "Audit log" }).click();
  await expect(page.getByText("invitation.revoked")).toBeVisible();
  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await expect(page.getByText("Live updates", { exact: true })).toBeVisible();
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
  await page.goto(await mail("reset-password"));
  await page.getByLabel("New password").fill(randomUUID());
  await submit();
  await expect(page.getByText(/all set/)).toBeVisible();
});
test("WCAG A/AA checks and reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of [
    "/",
    "/login",
    "/register",
    "/resend-verification",
    "/demo",
    "/docs",
  ]) {
    await page.goto(path);
    await page.locator("h1").waitFor();
    if (path === "/" || path === "/demo")
      await page.getByText("Control API online").waitFor();
    expect(
      await page
        .locator("h1")
        .evaluate((el) => getComputedStyle(el).animationName),
    ).toBe("none");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect
      .soft(
        violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        path,
      )
      .toEqual([]);
  }
});

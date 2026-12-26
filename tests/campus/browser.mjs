import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { link, base } from "./check.mjs";
export async function checkBrowser() {
  const browser = await chromium.launch({ channel: "chrome" });
  const errors = [];
  try {
    const student = await browser.newPage({
      viewport: { width: 1440, height: 970 },
    });
    const staff = await browser.newPage({
      viewport: { width: 1250, height: 860 },
    });
    const button = (page, name) =>
      page.getByRole("button", { name, exact: true });
    for (const p of [student, staff]) {
      p.setDefaultTimeout(9000);
      p.on("pageerror", (err) => errors.push(err.message));
      await p.goto(base);
      await p.getByText("The Commons", { exact: true }).first().waitFor();
    }
    await student.screenshot({ path: ".local/campus-home.png" });
    for (const width of [360, 768, 1024, 1440]) {
      await student.setViewportSize({ width, height: 900 });
      expect(
        await student.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width);
      if (width === 360)
        await student.screenshot({ path: ".local/campus-mobile.png" });
    }
    const email = randomUUID() + "@example.test",
      password = randomUUID();
    const account = async (page, email, password, action = "Sign in") => {
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Email", { exact: true }).fill(email);
      await dialog.getByLabel("Password", { exact: true }).fill(password);
      await button(dialog, action).click();
    };
    await button(student, "Sign in").click();
    await button(student, "Create student account").click();
    await account(student, email, password, "Create student account");
    await student.getByText("Check your inbox").waitFor();
    await student.goto(await link(email));
    await student.getByLabel("Password", { exact: true }).fill(password);
    await button(student, "Verify your email").click();
    await account(student, email, password);
    await button(student, "Sign out").waitFor();
    await student
      .getByLabel("Switch canteen")
      .selectOption({ label: "Library Café" });
    await button(student, "Drinks").click();
    await button(student, "Add Cold coffee").click();
    await button(student.locator("aside"), "Add one Cold coffee").click();
    await student.getByText("₹130", { exact: true }).first().waitFor();
    await button(staff, "Sign in").click();
    await account(staff, "library@campus.test", process.env.LIBRARY_PASSWORD);
    await staff.getByText("Live updates").waitFor();
    await button(student, "Place order").click();
    await student.getByText("Ticket #1").waitFor();
    for (const [action, status] of [
      ["Accept order", "Accepted"],
      ["Start preparation", "Preparing"],
      ["Mark ready", "Ready for pickup"],
      ["Confirm pickup", "Collected"],
    ]) {
      await button(staff, action).click();
      await student
        .locator(".state")
        .getByText(status, { exact: true })
        .or(student.locator(".state").filter({ hasText: status }))
        .first()
        .waitFor({ timeout: 5000 });
      if (status === "Ready for pickup")
        await staff.screenshot({ path: ".local/campus-staff.png" });
    }
    await student.reload();
    await button(student, "My orders").click();
    await student.getByText("Collected", { exact: true }).first().waitFor();
    await button(staff, "Manage menu").click();
    await button(staff, "Add dish").click();
    await staff.getByLabel("Dish name").fill("Fresh lime soda");
    await staff.getByLabel("Price (₹)").fill("42.50");
    await button(staff, "Save dish").click();
    const dish = staff
      .locator("article")
      .filter({ hasText: "Fresh lime soda" });
    await button(dish, "Mark sold out").click();
    await button(dish, "Make available").waitFor();
    await button(student, "Menu").click();
    await student
      .getByLabel("Switch canteen")
      .selectOption({ label: "Library Café" });
    await student
      .locator("article")
      .filter({ hasText: "Fresh lime soda" })
      .getByText("Sold out")
      .waitFor();
    await button(student, "Sign out").click();
    await button(student, "Sign in").waitFor();
    expect(errors).toEqual([]);
    console.log(
      "PASS: Chrome 360–1440px, registration and verification, two sessions, live checkout through pickup, persisted history, staff menu and availability",
    );
  } finally {
    await browser.close();
  }
}

import { test, expect } from "@playwright/test";
test("homepage, Kannada navigation and responsive layout", async ({
  page,
}, testInfo) => {
  await page.goto("/en");
  await expect(
    page.getByRole("heading", { name: "Report a campus issue." }),
  ).toBeVisible();
  await expect(page.getByText("No published reports yet.")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("home.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Switch to Kannada" }).click();
  await expect(
    page.getByRole("heading", { name: "ಉತ್ತಮ ಕ್ಯಾಂಪಸ್ ನಿಮ್ಮಿಂದ ಆರಂಭ." }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: testInfo.outputPath("kannada.png"),
    fullPage: true,
  });
});
test("anonymous no-photo report persists and private tracking works", async ({
  page,
}, testInfo) => {
  await page.goto("/en/report?category=water");
  await page.getByRole("button", { name: "Continue without a photo" }).click();
  await page
    .getByLabel("Issue title", { exact: true })
    .fill("E2E only: water leaking under basin");
  await page
    .getByLabel("What needs attention?", { exact: true })
    .fill("E2E test report. A visible leak is collecting below the basin.");
  await page
    .getByLabel("Describe the location", { exact: true })
    .fill("TEST ONLY location for browser workflow");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "A quick check before you send" }),
  ).toBeVisible();
  await page
    .getByLabel(
      "I have read the privacy notice and agree to submit this report.",
    )
    .check();
  await page
    .getByRole("button", { name: "Submit report", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Thank you for helping improve our campus.",
    }),
  ).toBeVisible();
  const privateLink = await page
    .getByRole("link", { name: "View your report" })
    .getAttribute("href");
  expect(privateLink).toContain("#token=");
  await page.getByRole("link", { name: "View your report" }).click();
  await page.getByRole("button", { name: "Find my report" }).click();
  await expect(
    page.getByRole("heading", { name: "E2E only: water leaking under basin" }),
  ).toBeVisible();
  await expect(
    page.getByText("Report received.", { exact: true }),
  ).toBeVisible();
  expect(page.url()).not.toContain("token=");
  await page.screenshot({
    path: testInfo.outputPath("tracking.png"),
    fullPage: true,
  });
  await page.locator("input[type=password]").fill("invalid");
  await expect(
    page.getByRole("heading", { name: "E2E only: water leaking under basin" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Find my report" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "private token",
  );
});
test("QR route preselects verified test location", async ({
  page,
  request,
}) => {
  const response = await request.get("http://localhost:5000/api/v1/locations");
  const data = await response.json();
  const location = data.items[0];
  await page.goto("/report?location=" + location._id);
  await page.getByRole("button", { name: "Continue without a photo" }).click();
  await expect(page.getByLabel("Choose a configured location")).toHaveValue(
    location._id,
  );
});
test("location QR opens immediately, downloads, prints, and restores focus", async ({
  page,
}) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email address").fill("e2e@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("E2E-only-password-12345");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/admin/dashboard");
  await page.getByRole("link", { name: "Locations & QR", exact: true }).click();
  const create = page
    .getByRole("button", { name: "Create QR", exact: true })
    .first();
  await create.click();
  const dialog = page.getByRole("dialog", { name: "Scan to report an issue" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img")).toHaveJSProperty("naturalWidth", 400);
  const download = page.waitForEvent("download");
  await dialog.getByRole("link", { name: "Download PNG" }).click();
  expect((await download).suggestedFilename()).toMatch(/^campusfix-.*\.png$/);
  const link = await dialog
    .getByRole("link", { name: "Open report form" })
    .getAttribute("href");
  const location = new URL(link!).searchParams.get("location");
  await page.emulateMedia({ media: "print" });
  await expect(dialog.getByRole("img")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Print QR" })).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(create).toBeFocused();
  await page.goto(link!);
  await page.getByRole("button", { name: "Continue without a photo" }).click();
  await expect(page.getByLabel("Choose a configured location")).toHaveValue(
    location!,
  );
});
test("staff login shows real database metrics and logout removes access", async ({
  page,
}, testInfo) => {
  await page.goto("/admin/login");
  await page.getByLabel("Email address").fill("e2e@example.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill("E2E-only-password-12345");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Campus overview" }),
  ).toBeVisible();
  await expect(page.getByText("Total reports", { exact: true })).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("admin.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Staff sign in" }),
  ).toBeVisible();
  await page.goto("/admin/issues");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
test("network failure keeps the reporting form and does not show success", async ({
  page,
}) => {
  await page.goto("/en/report");
  await page.getByRole("button", { name: "Continue without a photo" }).click();
  await page
    .getByLabel("Issue title", { exact: true })
    .fill("E2E test network recovery");
  await page
    .getByLabel("What needs attention?", { exact: true })
    .fill("The test issue should remain in the form on network failure.");
  await page
    .getByLabel("Describe the location", { exact: true })
    .fill("TEST ONLY manual location");
  await page.route("**/api/v1/reports/similar", (route) => route.abort());
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Unable to connect",
  );
  await expect(page.getByLabel("Issue title", { exact: true })).toHaveValue(
    "E2E test network recovery",
  );
  await expect(
    page.getByRole("heading", {
      name: "Thank you for helping improve our campus.",
    }),
  ).toHaveCount(0);
});

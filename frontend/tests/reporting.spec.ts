import { test, expect, type Page } from "@playwright/test";
import en from "../messages/en.json";
import kn from "../messages/kn.json";

async function mockSpeech(page: Page, available = true) {
  await page.addInitScript((enabled) => {
    class Speech {
      lang = "";
      onstart!: () => void;
      onresult!: (event: unknown) => void;
      onerror!: (event: unknown) => void;
      onend!: () => void;
      start() {
        document.body.dataset.language = this.lang;
        this.onstart();
        window.addEventListener(
          "recognition-error",
          (event) => this.onerror({ error: (event as CustomEvent).detail }),
          { once: true },
        );
      }
      stop() {
        this.onresult({
          resultIndex: 0,
          results: [
            {
              isFinal: true,
              0: {
                transcript:
                  this.lang === "kn-IN" ? "ನೀರು ಸೋರಿಕೆ" : "Water leaking",
              },
            },
          ],
        });
        this.onend();
      }
      abort() {
        document.body.dataset.aborted = "yes";
      }
    }
    Object.defineProperty(window, "SpeechRecognition", {
      value: enabled ? Speech : undefined,
    });
    Object.defineProperty(window, "webkitSpeechRecognition", {
      value: undefined,
    });
  }, available);
}
for (const [locale, t] of [
  ["en", en],
  ["kn", kn],
] as const) {
  test(
    locale +
      " dictation appends editable text, supports keyboard and releases mic",
    async ({ page }) => {
      await mockSpeech(page);
      await page.goto("/" + locale + "/report");
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      await button(t.noPhoto).click();
      const field = page.getByLabel(t.description, { exact: true });
      await field.fill("Typed");
      await expect(button(t.voiceStart)).toBeEnabled();
      expect(
        await page.locator("body").getAttribute("data-language"),
      ).toBeNull();
      await button(t.voiceStart).press("Enter");
      await expect(page.locator("body")).toHaveAttribute(
        "data-language",
        locale + "-IN",
      );
      await expect(page.getByText(t.voiceListening)).toBeVisible();
      await field.fill("Edited");
      await button(t.voiceStop).press("Space");
      await expect(field).toHaveValue(
        locale === "kn" ? "Edited ನೀರು ಸೋರಿಕೆ" : "Edited Water leaking",
      );
      await field.fill("Corrected description");
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await button(t.voiceStart).click();
      await button(t.back).click();
      await expect(page.locator("body")).toHaveAttribute("data-aborted", "yes");
    },
  );
}
test("permission, network and language failures allow retry and typing", async ({
  page,
}) => {
  await mockSpeech(page);
  await page.goto("/en/report");
  await page.getByText(en.noPhoto).click();
  await page.getByLabel(en.voiceLanguage).selectOption("kn-IN");
  for (const [error, message] of [
    ["not-allowed", en.voiceDenied],
    ["network", en.voiceNetwork],
    ["language-not-supported", en.voiceLanguageError],
    ["no-speech", en.voiceEmpty],
  ]) {
    await page
      .getByRole("button", { name: /Start speaking|Retry microphone/ })
      .click();
    await page.evaluate((detail) => {
      window.dispatchEvent(new CustomEvent("recognition-error", { detail }));
    }, error);
    await expect(page.getByText(message)).toBeVisible();
  }
  await page
    .getByLabel(en.description, { exact: true })
    .fill("Manual description");
});
test("unsupported speech keeps validation and typing available", async ({
  page,
}) => {
  await mockSpeech(page, false);
  await page.goto("/en/report");
  await page.getByText(en.noPhoto).click();
  await expect(page.getByText(en.voiceUnsupported)).toBeVisible();
  await page.getByRole("button", { name: en.next, exact: true }).click();
  await expect(page.getByText(en.descriptionLength)).toBeVisible();
  await page.locator("textarea").fill("Manual text");
});
test("photo consent, unavailable AI, manual submission and single upload", async ({
  page,
}) => {
  let uploads = 0,
    analyses = 0,
    submissions = 0;
  await page.route("**/api/v1/capabilities", (route) =>
    route.fulfill({ json: { ai: true, media: true } }),
  );
  await page.route("**/api/v1/reports/analyse", (route) => {
    analyses++;
    return route.fulfill({
      status: 503,
      json: { error: { code: "AI_UNAVAILABLE" } },
    });
  });
  await page.route("**/api/v1/media", (route) => {
    uploads++;
    return route.fulfill({
      json: { mediaId: "a".repeat(24), mediaToken: "b".repeat(43) },
    });
  });
  await page.route("**/api/v1/reports", (route) => {
    submissions++;
    expect(route.request().postDataJSON().mediaId).toBe("a".repeat(24));
    return route.fulfill({
      json: { publicId: "CF-ABCDEF123456", token: "c".repeat(43) },
    });
  });
  await page.goto("/en/report");
  await page.getByLabel(en.upload, { exact: true }).setInputFiles({
    name: "image.png",
    mimeType: "image/png",
    buffer: await page.screenshot({
      clip: { x: 0, y: 0, width: 64, height: 64 },
    }),
  });
  const analyse = page.getByRole("button", { name: en.analyse });
  await expect(analyse).toBeDisabled();
  expect(analyses).toBe(0);
  await page.getByLabel(en.aiConsent).check();
  await analyse.click();
  await expect(page.getByText(en.aiUnavailable)).toBeVisible();
  expect(analyses).toBe(1);
  const next = page.getByRole("button", { name: en.next, exact: true });
  await next.click();
  await page.getByLabel(en.title, { exact: true }).fill("Water leak");
  await page
    .getByLabel(en.description, { exact: true })
    .fill("Water dripping under the sink");
  await page
    .getByLabel(en.locationDetail, { exact: true })
    .fill("Test building");
  await next.click();
  await page.getByLabel(en.privacyAccept).check();
  await page.getByRole("button", { name: en.submit, exact: true }).dblclick();
  await expect(page.getByText("CF-ABCDEF123456")).toBeVisible();
  expect([uploads, submissions]).toEqual([1, 1]);
});

test("Campus Pulse resets search, sorting, filters and page", async ({
  page,
}) => {
  await page.route("**/api/v1/issues?*", (route) =>
    route.fulfill({ json: { items: [], pages: 2, total: 0 } }),
  );
  await page.goto("/en/explore");
  const search = page.getByRole("searchbox");
  await search.fill(" leak ");
  await search.press("Enter");
  await page
    .getByRole("combobox", { name: en.category, exact: true })
    .selectOption("water");
  await page
    .getByRole("combobox", { name: en.sort, exact: true })
    .selectOption("support");
  await page.getByRole("button", { name: en.nextPage, exact: true }).click();
  await expect(page.getByText("2 / 2")).toBeVisible();
  await page.getByRole("button", { name: en.resetFilters }).click();
  await expect(search).toHaveValue("");
  await expect(
    page.getByRole("combobox", { name: en.category, exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByRole("combobox", { name: en.sort, exact: true }),
  ).toHaveValue("latest");
  await expect(page.getByText("1 / 2")).toBeVisible();
});

test("directory room and manual location stay separate through review", async ({
  page,
}) => {
  await page.goto("/en/report");
  await page.getByText(en.noPhoto).click();
  await page.getByLabel(en.title, { exact: true }).fill("Ceiling repair");
  await page
    .getByLabel(en.description, { exact: true })
    .fill("A ceiling tile has come loose.");
  await page
    .getByLabel(en.locationDetail, { exact: true })
    .fill("Manual test area");
  const place = page.getByRole("combobox", { name: en.chooseLocation });
  await place.selectOption({ index: 1 });
  await page.getByLabel(en.optionalRoom).fill("Room 204");
  await page.getByRole("button", { name: en.next, exact: true }).click();
  await expect(page.locator(".review-summary")).toContainText(" / Room 204");
  await page.getByRole("button", { name: en.back, exact: true }).click();
  await place.selectOption("");
  await expect(page.getByLabel(en.locationDetail, { exact: true })).toHaveValue(
    "Manual test area",
  );
});
test("location directory retry keeps the form open", async ({ page }) => {
  await page.route("**/api/v1/locations", (route) => route.abort(), {
    times: 1,
  });
  await page.goto("/en/report");
  await page.getByText(en.noPhoto).click();
  await expect(page.getByText(en.directoryError)).toBeVisible();
  await page.getByRole("button", { name: en.retry }).click();
  await expect(
    page.getByRole("combobox", { name: en.chooseLocation }),
  ).toBeVisible();
  await expect(page.getByText(en.titleLength)).toHaveCount(0);
});

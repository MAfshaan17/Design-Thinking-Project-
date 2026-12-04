import { describe, it, expect } from "vitest";
import { canTransition, reportSchema } from "../src/validators/contracts.js";
import {
  encrypt,
  decrypt,
  hash,
  token,
  trackingToken,
} from "../src/utils/security.js";
import { similarity } from "../src/services/duplicate.service.js";
import { cleanImage } from "../src/services/media.service.js";
import { aiSchema } from "../src/services/ai.schemas.js";
import sharp from "sharp";
describe("domain and privacy controls", () => {
  it("accepts anonymous manual reports", () =>
    expect(
      reportSchema.safeParse({
        title: "Water leaking",
        description: "Water is leaking next to the washbasin.",
        category: "water",
        locationText: "User-described location",
        privacyAccepted: true,
      }).success,
    ).toBe(true));
  it("requires a real description and location", () =>
    expect(
      reportSchema.safeParse({
        title: "Hi",
        category: "water",
        privacyAccepted: true,
      }).success,
    ).toBe(false));
  it("validates the lifecycle rather than arbitrary jumps", () => {
    expect(canTransition("Submitted", "Confirmed")).toBe(false);
    expect(canTransition("Assigned", "In Progress")).toBe(true);
    expect(canTransition("Resolution Submitted", "Reopened")).toBe(true);
  });
  it("encrypts contact information with authenticated encryption", () => {
    const key = "ab".repeat(32),
      value = encrypt({ email: "private@example.test" }, key);
    expect(value).not.toContain("private");
    expect(decrypt(value, key)).toEqual({ email: "private@example.test" });
    expect(() => decrypt(value, "cd".repeat(32))).toThrow();
  });
  it("generates strong tokens and stable retry tokens", () => {
    expect(token()).not.toBe(token());
    expect(hash(token())).toHaveLength(64);
    expect(trackingToken("key", "secret")).toBe(trackingToken("key", "secret"));
    expect(trackingToken("other", "secret")).not.toBe(
      trackingToken("key", "secret"),
    );
  });
  it("matches words including Kannada without fabricating semantic certainty", () => {
    expect(similarity("water leak basin", "basin water leak")).toBe(1);
    expect(similarity("wifi unavailable", "water leak")).toBe(0);
    expect(similarity("ನೀರು ಸೋರಿಕೆ", "ನೀರು ಸೋರಿಕೆ")).toBe(1);
  });
  it("rejects executable content disguised as images", async () => {
    await expect(
      cleanImage(Buffer.from('<svg onload="alert(1)"></svg>')),
    ).rejects.toThrow();
  });
  it("re-encodes image data without metadata", async () => {
    const image = await sharp({
      create: { width: 20, height: 20, channels: 3, background: "#176b50" },
    })
      .jpeg()
      .withMetadata()
      .toBuffer();
    const clean = await cleanImage(image);
    const metadata = await sharp(clean).metadata();
    expect(metadata.exif).toBeUndefined();
    expect(metadata.format).toBe("jpeg");
  });
  it("rejects invalid AI output instead of inventing fallback suggestions", () =>
    expect(
      aiSchema.safeParse({ suggestedTitle: "A made-up issue" }).success,
    ).toBe(false));
});

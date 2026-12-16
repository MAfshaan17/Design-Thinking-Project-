import { beforeAll, afterAll, describe, it, expect } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";
import argon2 from "argon2";
import { createApp } from "../src/app.js";
import {
  Admin,
  Department,
  Issue,
  Location,
  Media,
  ReporterPrivate,
  History,
  Feedback,
} from "../src/models/index.js";
import { hash } from "../src/utils/security.js";
import type { Config } from "../src/config/env.js";
let mongo: MongoMemoryReplSet,
  app: ReturnType<typeof createApp>,
  manager: ReturnType<typeof request.agent>,
  maintenance: ReturnType<typeof request.agent>,
  other: ReturnType<typeof request.agent>,
  csrf = "",
  workerCsrf = "",
  otherCsrf = "",
  workerId = "",
  departmentId = "";
let report: { publicId: string; token: string },
  issueId = "";
const origin = "http://localhost:3000";
const base = "/api/v1";
const body = {
  title: "Water leaking by the washbasin",
  description:
    "Visible water is collecting below the washbasin in this test location.",
  category: "water",
  locationText: "TEST ONLY location, not a university building",
  privacyAccepted: true,
};
async function login(agent: ReturnType<typeof request.agent>, email: string) {
  const initial = await agent.get(base + "/admin/auth/csrf");
  const response = await agent
    .post(base + "/admin/auth/login")
    .set("Origin", origin)
    .set("X-CSRF-Token", initial.body.csrfToken)
    .send({ email, password: "Test-only!LongPassword123" });
  expect(response.status).toBe(200);
  return response.body.csrfToken;
}
async function current() {
  return (await manager.get(base + "/admin/issues/" + issueId)).body.issue;
}
async function transition(status: string) {
  const issue = await current();
  return manager
    .patch(base + "/admin/issues/" + issueId + "/status")
    .set("Origin", origin)
    .set("X-CSRF-Token", csrf)
    .send({
      status,
      note: "Test update visible to reporter.",
      version: issue.version,
    });
}
beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const config: Config = {
    NODE_ENV: "test",
    PORT: 5000,
    MONGODB_URI: mongo.getUri(),
    FRONTEND_URL: origin,
    SESSION_SECRET: "test-session-secret-not-for-production-123",
    TRACKING_SECRET: "test-tracking-secret-not-for-production-123",
    CONTACT_ENCRYPTION_KEY: "ab".repeat(32),
    GEMINI_MODEL: "gemini-2.5-flash",
    SESSION_HOURS: 8,
    RATE_LIMIT_MAX: 10000,
    AI_DAILY_LIMIT: 10,
    RETENTION_DAYS: 365,
    TRUST_PROXY: 0,
  };
  await mongoose.connect(config.MONGODB_URI);
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
  const department = await Department.create({ name: "TEST Maintenance" });
  departmentId = String(department._id);
  const passwordHash = await argon2.hash("Test-only!LongPassword123", {
    type: argon2.argon2id,
  });
  await Admin.create({
    name: "Test Manager",
    email: "manager@example.test",
    passwordHash,
    role: "super_admin",
  });
  const worker = await Admin.create({
    name: "Test Worker",
    email: "worker@example.test",
    passwordHash,
    role: "maintenance",
    department: department._id,
  });
  workerId = String(worker._id);
  await Admin.create({
    name: "Other Worker",
    email: "other@example.test",
    passwordHash,
    role: "maintenance",
    department: department._id,
  });
  app = createApp(config);
  manager = request.agent(app);
  maintenance = request.agent(app);
  other = request.agent(app);
  csrf = await login(manager, "manager@example.test");
  workerCsrf = await login(maintenance, "worker@example.test");
  otherCsrf = await login(other, "other@example.test");
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
describe("database-backed API workflow (isolated MongoDB replica set)", () => {
  it("restricts cross-origin access outside the configured test origin", async () => {
    const response = await request(app)
      .options(base + "/reports/similar")
      .set("Origin", "http://localhost:3001")
      .set("Access-Control-Request-Method", "POST");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });
  it("rejects invalid public filters and fractional pages", async () => {
    for (const query of ["page=1.2", "status=unknown", "sort=unknown"])
      await request(app)
        .get(base + "/issues?" + query)
        .expect(400);
  });
  it("blocks unauthenticated management access", async () =>
    expect((await request(app).get(base + "/admin/issues")).status).toBe(401));
  it("requires CSRF and correct origin for staff mutations", async () => {
    expect(
      (
        await manager
          .post(base + "/admin/departments")
          .send({ name: "Blocked" })
      ).status,
    ).toBe(403);
    expect(
      (
        await manager
          .post(base + "/admin/departments")
          .set("Origin", "https://untrusted.example")
          .set("X-CSRF-Token", csrf)
          .send({ name: "Blocked" })
      ).status,
    ).toBe(403);
  });
  it("rejects invalid report input and malformed JSON", async () => {
    expect(
      (
        await request(app)
          .post(base + "/reports")
          .send({})
      ).status,
    ).toBe(400);
    expect(
      (
        await request(app)
          .post(base + "/reports")
          .set("Content-Type", "application/json")
          .send("{broken")
      ).status,
    ).toBe(400);
  });
  it("persists an anonymous report without a photo and returns a private token", async () => {
    const response = await request(app)
      .post(base + "/reports")
      .set("Idempotency-Key", "a".repeat(64))
      .send(body);
    expect(response.status).toBe(201);
    report = response.body;
    expect(report.token).toHaveLength(43);
    const issue = await Issue.findOne({ publicId: report.publicId }).select(
      "+tokenHash",
    );
    expect(issue?.tokenHash).toBe(hash(report.token));
    issueId = String(issue!._id);
    expect(await ReporterPrivate.countDocuments({ issue: issueId })).toBe(0);
  });
  it("handles retries idempotently and rejects a reused key with changed details", async () => {
    const response = await request(app)
      .post(base + "/reports")
      .set("Idempotency-Key", "a".repeat(64))
      .send(body);
    expect(response.status).toBe(200);
    expect(response.body).toEqual(report);
    expect(await Issue.countDocuments()).toBe(1);
    expect(
      (
        await request(app)
          .post(base + "/reports")
          .set("Idempotency-Key", "a".repeat(64))
          .send({ ...body, title: "Different issue details" })
      ).status,
    ).toBe(409);
  });
  it("encrypts optional contact separately from report documents", async () => {
    const response = await request(app)
      .post(base + "/reports")
      .set("Idempotency-Key", "b".repeat(64))
      .send({
        ...body,
        title: "Second report with contact",
        contact: {
          name: "Test Reporter",
          email: "private@example.test",
          phone: "+91 9999999999",
        },
      });
    expect(response.status).toBe(201);
    const contact = await ReporterPrivate.findOne();
    expect(contact?.encryptedContact).not.toContain("private@example.test");
    expect(JSON.stringify(await Issue.find().lean())).not.toContain(
      "private@example.test",
    );
  });
  it("keeps unmoderated reports and media out of public APIs", async () => {
    expect((await request(app).get(base + "/issues")).body.total).toBe(0);
    expect(
      (await request(app).get(base + "/issues/" + report.publicId)).status,
    ).toBe(404);
    expect(
      (await request(app).get(base + "/issues/" + report.publicId + "/photo"))
        .status,
    ).toBe(404);
  });
  it("accepts valid private tracking and rejects wrong tokens", async () => {
    const response = await request(app)
      .post(base + "/tracking/lookup")
      .send(report);
    expect(response.status).toBe(200);
    expect(response.body.history).toHaveLength(1);
    expect(JSON.stringify(response.body)).not.toContain("tokenHash");
    expect(
      (
        await request(app)
          .post(base + "/tracking/lookup")
          .send({ ...report, token: "x".repeat(43) })
      ).status,
    ).toBe(404);
  });
  it("offers truthful optional-service failures", async () => {
    expect((await request(app).get(base + "/capabilities")).body).toEqual({
      media: false,
      ai: false,
    });
    const response = await request(app)
      .post(base + "/reports/analyse")
      .field("consent", "true")
      .attach("photo", Buffer.from("not a photograph"), "test.jpg");
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe("AI_UNAVAILABLE");
    expect(
      (
        await request(app)
          .post(base + "/media")
          .attach("photo", Buffer.from("test"), "test.jpg")
      ).status,
    ).toBe(503);
  });
  it("requires consent before photo analysis", async () =>
    expect(
      (
        await request(app)
          .post(base + "/reports/analyse")
          .attach("photo", Buffer.from("test"), "test.jpg")
      ).status,
    ).toBe(400));
  it("prevents lifecycle shortcuts and premature publication", async () => {
    expect((await transition("Confirmed")).status).toBe(409);
    expect((await transition("Under Review")).status).toBe(200);
    const issue = await current();
    expect(
      (
        await manager
          .patch(base + "/admin/issues/" + issueId + "/moderation")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrf)
          .send({
            publicVisible: true,
            publicTitle: body.title,
            publicDescription: body.description,
            publicLocation: body.locationText,
            reviewedForPrivacy: true,
            version: issue.version,
          })
      ).status,
    ).toBe(409);
    expect((await transition("Verified")).status).toBe(200);
  });
  it("publishes reviewed DTOs without private fields", async () => {
    const issue = await current();
    const response = await manager
      .patch(base + "/admin/issues/" + issueId + "/moderation")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf)
      .send({
        publicVisible: true,
        publicTitle: body.title,
        publicDescription: body.description,
        publicLocation: body.locationText,
        reviewedForPrivacy: true,
        version: issue.version,
      });
    expect(response.status).toBe(200);
    const published = (
      await request(app).get(base + "/issues/" + report.publicId)
    ).body.issue;
    expect(published.title).toBe(body.title);
    for (const field of [
      "_id",
      "token",
      "tokenHash",
      "idempotencyHash",
      "contact",
      "assignedStaff",
      "media",
      "requestHash",
    ])
      expect(published).not.toHaveProperty(field);
  });
  it("suggests only published similar active reports", async () => {
    const response = await request(app)
      .post(base + "/reports/similar")
      .send({ ...body });
    expect(response.status).toBe(200);
    expect(response.body.items[0].publicId).toBe(report.publicId);
  });
  it("rejects stale moderation instead of overwriting a newer decision", async () => {
    const issue = await current();
    const response = await manager
      .patch(base + "/admin/issues/" + issueId + "/moderation")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf)
      .send({
        publicVisible: false,
        publicTitle: body.title,
        publicDescription: body.description,
        publicLocation: body.locationText,
        reviewedForPrivacy: true,
        version: issue.version - 1,
      });
    expect(response.status).toBe(409);
    expect((await Issue.findById(issueId))?.publicVisible).toBe(true);
  });
  it("deduplicates community support atomically", async () => {
    const first = await request(app)
      .post(base + "/issues/" + report.publicId + "/support")
      .set("X-Browser-Token", "s".repeat(64))
      .send({});
    const second = await request(app)
      .post(base + "/issues/" + report.publicId + "/support")
      .set("X-Browser-Token", "s".repeat(64))
      .send({});
    expect(first.body.supportCount).toBe(1);
    expect(second.body.supportCount).toBe(1);
  });
  it("queues persistence flags without changing the issue status", async () => {
    expect(
      (
        await request(app)
          .post(base + "/issues/" + report.publicId + "/persists")
          .set("X-Browser-Token", "s".repeat(64))
          .send({ comment: "Test observation" })
      ).status,
    ).toBe(202);
    expect((await Issue.findById(issueId))?.status).toBe("Verified");
  });
  it("assigns an active department and maintenance staff", async () => {
    const issue = await current();
    expect(
      (
        await manager
          .patch(base + "/admin/issues/" + issueId + "/assignment")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrf)
          .send({ departmentId, staffId: workerId, version: issue.version })
      ).status,
    ).toBe(200);
  });
  it("restricts maintenance to its assignments and denies management actions", async () => {
    expect((await other.get(base + "/admin/issues/" + issueId)).status).toBe(
      403,
    );
    expect(
      (await maintenance.get(base + "/admin/issues/" + issueId)).status,
    ).toBe(200);
    expect((await maintenance.get(base + "/admin/analytics")).status).toBe(403);
    expect(
      (await maintenance.get(base + "/admin/issues/" + issueId + "/contact"))
        .status,
    ).toBe(403);
    expect(
      (
        await other
          .patch(base + "/admin/issues/" + issueId + "/status")
          .set("Origin", origin)
          .set("X-CSRF-Token", otherCsrf)
          .send({ status: "In Progress", note: "Not authorised", version: 0 })
      ).status,
    ).toBe(403);
  });
  it("lets assigned staff start work and submit actual repair text", async () => {
    let issue = await current();
    expect(
      (
        await maintenance
          .patch(base + "/admin/issues/" + issueId + "/status")
          .set("Origin", origin)
          .set("X-CSRF-Token", workerCsrf)
          .send({
            status: "In Progress",
            note: "Test worker started repair.",
            version: issue.version,
          })
      ).status,
    ).toBe(200);
    issue = await current();
    expect(
      (
        await maintenance
          .post(base + "/admin/issues/" + issueId + "/resolution")
          .set("Origin", origin)
          .set("X-CSRF-Token", workerCsrf)
          .send({
            description: "Test-only repair description: replaced the seal.",
            version: issue.version,
          })
      ).status,
    ).toBe(200);
  });
  it("keeps repair submission distinct from reporter confirmation", async () => {
    expect((await Issue.findById(issueId))?.status).toBe(
      "Resolution Submitted",
    );
    expect((await Issue.findById(issueId))?.closureType).toBeUndefined();
    expect(
      (
        await request(app)
          .post(base + "/tracking/feedback")
          .send({
            ...report,
            result: "partial",
            rating: 2,
            comment: "Test: still leaking",
          })
      ).status,
    ).toBe(200);
    expect((await Issue.findById(issueId))?.status).toBe("Reopened");
  });
  it("supports a second repair and reporter confirmation", async () => {
    let issue = await current();
    await manager
      .patch(base + "/admin/issues/" + issueId + "/assignment")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf)
      .send({ departmentId, staffId: workerId, version: issue.version });
    await transition("In Progress");
    issue = await current();
    await maintenance
      .post(base + "/admin/issues/" + issueId + "/resolution")
      .set("Origin", origin)
      .set("X-CSRF-Token", workerCsrf)
      .send({
        description: "Test-only final repair performed and checked.",
        version: issue.version,
      });
    expect(
      (
        await request(app)
          .post(base + "/tracking/feedback")
          .send({ ...report, result: "fixed", rating: 5 })
      ).status,
    ).toBe(200);
    const confirmed = await Issue.findById(issueId);
    expect(confirmed?.status).toBe("Confirmed");
    expect(confirmed?.closureType).toBe("reporter_confirmed");
    expect(
      (
        await request(app)
          .post(base + "/tracking/feedback")
          .send({ ...report, result: "fixed" })
      ).status,
    ).toBe(409);
  });
  it("calculates statistics from database records", async () => {
    const response = await manager.get(base + "/admin/analytics");
    expect(response.body.total).toBe(await Issue.countDocuments());
    expect(response.body.satisfaction.average).toBe(3.5);
    expect(response.body.reopenedEvents).toBe(
      await History.countDocuments({ to: "Reopened" }),
    );
    expect(
      (await request(app).get(base + "/stats/public")).body.confirmed,
    ).toBe(1);
  });
  it("validates a hierarchical location and generates a QR for its ID", async () => {
    const area = await Location.create({
      name: "TEST ONLY Campus area",
      kind: "area",
    });
    const located = await request(app)
      .post(base + "/reports")
      .set("Idempotency-Key", "room".repeat(12))
      .send({
        ...body,
        locationText: undefined,
        locationId: String(area._id),
        room: "  Room 204  ",
      })
      .expect(201);
    const tracked = await request(app)
      .post(base + "/tracking/lookup")
      .send(located.body)
      .expect(200);
    expect(tracked.body.issue.locationText).toBe(
      "TEST ONLY Campus area / Room 204",
    );
    await request(app)
      .post(base + "/reports")
      .set("Idempotency-Key", "badroom".repeat(8))
      .send({ ...body, room: "204" })
      .expect(400);
    const response = await manager.get(
      base + "/admin/locations/" + area._id + "/qr",
    );
    expect(response.status).toBe(200);
    expect(response.body.url).toBe(origin + "/report?location=" + area._id);
    expect(response.body.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(
      (await manager.get(base + "/admin/locations/invalid/qr")).status,
    ).toBe(400);
  });
  it("does not attach media without a valid ownership token", async () => {
    const media = await Media.create({
      cloudId: "test-only-no-cloud-asset",
      ownerHash: hash("known-owner"),
      purpose: "report",
    });
    expect(
      (
        await request(app)
          .post(base + "/reports")
          .set("Idempotency-Key", "m".repeat(64))
          .send({
            ...body,
            mediaId: String(media._id),
            mediaToken: "wrong".repeat(10),
          })
      ).status,
    ).toBe(400);
  });
  it("imports the official directory idempotently and preserves local edits", async () => {
    const run = () =>
      manager
        .post(base + "/admin/directory/import")
        .set("Origin", origin)
        .set("X-CSRF-Token", csrf)
        .send({});
    const first = await run();
    expect(first.status).toBe(200);
    expect(first.body.departments).toBe(17);
    expect(first.body.locations).toBe(11);
    const dept = await Department.findOne({ sourceKey: "jssstu-dept-cse" });
    await Department.updateOne({ _id: dept!._id }, { $set: { active: false } });
    const second = await run();
    expect(second.body.departmentsAdded).toBe(0);
    expect(second.body.locationsAdded).toBe(0);
    expect((await Department.findById(dept!._id))!.active).toBe(false);
    const locations = await request(app).get(base + "/locations");
    expect(JSON.stringify(locations.body)).not.toMatch(
      /mapQuery|mapPoint|sourceKey/,
    );
  });
  it("restricts maps to administrators and keeps incident pins out of public and tracking responses", async () => {
    expect((await request(app).get(base + "/admin/map")).status).toBe(401);
    expect((await maintenance.get(base + "/admin/map")).status).toBe(403);
    const path = base + "/admin/issues/" + issueId + "/map";
    expect((await maintenance.get(path)).status).toBe(403);
    const before = await manager.get(path);
    expect(before.body.map.precision).toBe("campus");
    const save = (point: any, version: number) =>
      manager
        .patch(path)
        .set("Origin", origin)
        .set("X-CSRF-Token", csrf)
        .send({ point, version });
    const point = {
      latitude: 12.3141056,
      longitude: 76.6130556,
      note: "Test-only incident pin",
    };
    expect(
      (await save({ ...point, latitude: 0 }, before.body.version)).status,
    ).toBe(400);
    const saved = await save(point, before.body.version);
    expect(saved.status).toBe(200);
    expect(saved.body.map.precision).toBe("incident");
    expect(saved.body.map.mapsUrl).toContain("12.3141056");
    expect((await save(point, before.body.version)).status).toBe(409);
    const map = await manager.get(base + "/admin/map");
    expect(
      map.body.items.find((item: any) => item.id === issueId).map.point
        .latitude,
    ).toBe(point.latitude);
    const publicResponse = await request(app).get(
      base + "/issues/" + report.publicId,
    );
    const tracking = await request(app)
      .post(base + "/tracking/lookup")
      .send(report);
    expect(publicResponse.status).toBe(200);
    expect(tracking.status).toBe(200);
    for (const response of [publicResponse, tracking])
      expect(JSON.stringify(response.body)).not.toMatch(
        /incidentPoint|latitude|longitude|Test-only incident pin/,
      );
    const removed = await save(null, saved.body.version);
    expect(removed.status).toBe(200);
    expect(removed.body.map.precision).toBe("campus");
    const library = await Location.findOne({
      sourceKey: "jssstu-place-library",
    });
    await Issue.updateOne(
      { _id: issueId },
      { $set: { location: library!._id } },
    );
    expect((await manager.get(path)).body.map.precision).toBe("search");
  });
  it("persists general feedback and logs out securely", async () => {
    const worker = await Admin.findOne({ email: "other@example.test" });
    await Admin.updateOne(
      { _id: worker!._id },
      { $inc: { sessionVersion: 1 } },
    );
    expect((await other.get(base + "/admin/auth/me")).status).toBe(401);
    expect(
      (
        await request(app)
          .post(base + "/feedback")
          .send({ comment: "Test feedback for usability improvement." })
      ).status,
    ).toBe(201);
    expect(await Feedback.countDocuments({ kind: "general" })).toBe(1);
    expect(
      (
        await manager
          .post(base + "/admin/auth/logout")
          .set("Origin", origin)
          .set("X-CSRF-Token", csrf)
          .send({})
      ).status,
    ).toBe(200);
    expect((await manager.get(base + "/admin/issues")).status).toBe(401);
  });
});

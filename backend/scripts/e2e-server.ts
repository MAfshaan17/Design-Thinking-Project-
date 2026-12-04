// TEST-ONLY harness: ephemeral replica set; never imports a production URI or seeds production.
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import argon2 from "argon2";
import { createApp } from "../src/app.js";
import { Admin, Location } from "../src/models/index.js";
if (process.env.NODE_ENV !== "test")
  throw new Error("E2E harness requires NODE_ENV=test.");
const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
await mongoose.connect(mongo.getUri());
await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
await Admin.create({
  name: "E2E Test Administrator",
  email: "e2e@example.test",
  passwordHash: await argon2.hash("E2E-only-password-12345", {
    type: argon2.argon2id,
  }),
  role: "super_admin",
});
await Location.create({
  name: "TEST ONLY area — not a real university location",
  kind: "area",
});
const server = createApp({
  NODE_ENV: "test",
  PORT: 5000,
  MONGODB_URI: mongo.getUri(),
  FRONTEND_URL: "http://localhost:3000",
  SESSION_SECRET: "e2e-only-session-secret-never-for-production",
  TRACKING_SECRET: "e2e-only-tracking-secret-never-for-production",
  CONTACT_ENCRYPTION_KEY: "ab".repeat(32),
  GEMINI_MODEL: "gemini-2.5-flash",
  SESSION_HOURS: 8,
  RATE_LIMIT_MAX: 10000,
  AI_DAILY_LIMIT: 10,
  RETENTION_DAYS: 365,
  TRUST_PROXY: 0,
}).listen(5000, () =>
  console.log("E2E-only API ready on port 5000; database is ephemeral."),
);
async function stop() {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
  process.exit(0);
}
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());

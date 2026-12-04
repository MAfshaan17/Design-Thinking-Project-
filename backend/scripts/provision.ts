import "dotenv/config";
import mongoose from "mongoose";
import argon2 from "argon2";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { Admin } from "../src/models/index.js";
import { z } from "zod";
const ui = createInterface({ input: stdin, output: stdout });
try {
  const name = z
    .string()
    .trim()
    .min(2)
    .max(100)
    .parse(await ui.question("Administrator name: "));
  const email = z.email().parse(await ui.question("Administrator email: "));
  const password = z
    .string()
    .min(14)
    .max(128)
    .parse(process.env.PROVISION_PASSWORD);
  if (!process.env.MONGODB_URI)
    throw new Error(
      "Set MONGODB_URI and a temporary PROVISION_PASSWORD in this shell.",
    );
  await mongoose.connect(process.env.MONGODB_URI);
  if (await Admin.exists({ email: email.toLowerCase() }))
    throw new Error("This staff email already exists. No changes were made.");
  await Admin.create({
    name,
    email: email.toLowerCase(),
    passwordHash: await argon2.hash(password, { type: argon2.argon2id }),
    role: "super_admin",
  });
  console.log(
    "Super administrator created. Clear PROVISION_PASSWORD from the shell now.",
  );
} finally {
  ui.close();
  delete process.env.PROVISION_PASSWORD;
  await mongoose.disconnect();
}

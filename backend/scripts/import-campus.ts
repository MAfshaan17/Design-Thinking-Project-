import "dotenv/config";
import mongoose from "mongoose";
import { importCampusDirectory } from "../src/services/campus-directory.service.js";
if (!process.env.MONGODB_URI)
  throw new Error("Set MONGODB_URI before importing the official directory.");
try {
  await mongoose.connect(process.env.MONGODB_URI);
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.init()),
  );
  console.log(JSON.stringify(await importCampusDirectory()));
} finally {
  await mongoose.disconnect();
}

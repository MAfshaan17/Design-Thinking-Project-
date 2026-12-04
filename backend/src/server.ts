import mongoose from "mongoose";
import { readConfig } from "./config/env.js";
import { createApp } from "./app.js";
const config = readConfig();
await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
const server = createApp(config).listen(config.PORT, () =>
  console.log(`CampusFix API listening on port ${config.PORT}`),
);
const shutdown = () =>
  server.close(() => {
    void mongoose.disconnect().then(() => process.exit(0));
  });
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);

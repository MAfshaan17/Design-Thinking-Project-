import mongoose from "mongoose";
import { readConfig } from "../src/config/env.js";
import { Issue, ReporterPrivate, Setting, Media } from "../src/models/index.js";
const config = readConfig();
await mongoose.connect(config.MONGODB_URI);
try {
  const days =
    (await Setting.findOne({ key: "retentionDays" }))?.value ??
    config.RETENTION_DAYS;
  const cutoff = new Date(Date.now() - days * 86400000);
  const ids = await Issue.find({
    status: { $in: ["Confirmed", "Closed", "Rejected", "Duplicate"] },
    updatedAt: { $lt: cutoff },
  }).distinct("_id");
  console.log(
    JSON.stringify({
      mode: "dry-run",
      retentionDays: days,
      eligibleContactRecords: await ReporterPrivate.countDocuments({
        issue: { $in: ids },
      }),
      orphanMedia: await Media.countDocuments({
        issue: { $exists: false },
        createdAt: { $lt: new Date(Date.now() - 86400000) },
      }),
      notice:
        "No data deleted. Obtain approval and use an audited operational cleanup for these records.",
    }),
  );
} finally {
  await mongoose.disconnect();
}

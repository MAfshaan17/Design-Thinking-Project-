import mongoose, { Schema } from "mongoose";
import { categories, statuses, roles } from "../validators/contracts.js";
const ref = (model: string, required = false) => ({
  type: Schema.Types.ObjectId,
  ref: model,
  required,
});
const options = { timestamps: true, strict: "throw" as const };
const mapPointSchema = new Schema(
  {
    latitude: { type: Number, min: 12.3, max: 12.33, required: true },
    longitude: { type: Number, min: 76.6, max: 76.63, required: true },
    note: { type: String, maxlength: 300 },
    confirmedAt: Date,
    confirmedBy: ref("Admin"),
  },
  { _id: false },
);
const issueSchema = new Schema(
  {
    publicId: { type: String, unique: true, required: true },
    tokenHash: { type: String, required: true, select: false },
    idempotencyHash: {
      type: String,
      unique: true,
      required: true,
      select: false,
    },
    requestHash: { type: String, required: true, select: false },
    title: { type: String, required: true, maxlength: 120 },
    description: { type: String, required: true, maxlength: 3000 },
    category: { type: String, enum: categories, required: true },
    location: ref("Location"),
    locationText: { type: String, maxlength: 200 },
    incidentPoint: { type: mapPointSchema, select: false },
    media: ref("Media"),
    status: { type: String, enum: statuses, default: "Submitted" },
    priority: {
      type: String,
      enum: ["low", "normal", "high", "urgent"],
      default: "normal",
    },
    suggestedPriority: {
      type: String,
      enum: ["low", "normal", "high", "urgent"],
    },
    department: ref("Department"),
    assignedStaff: ref("Admin"),
    moderation: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    publicVisible: { type: Boolean, default: false },
    publicTitle: String,
    publicDescription: String,
    publicLocation: String,
    approvedMedia: ref("Media"),
    supportCount: { type: Number, default: 0, min: 0 },
    duplicateOf: ref("Issue"),
    resolution: {
      description: String,
      media: ref("Media"),
      completedAt: Date,
      staff: ref("Admin"),
    },
    resolutionAt: Date,
    closedAt: Date,
    closureType: {
      type: String,
      enum: ["reporter_confirmed", "administrative"],
    },
    version: { type: Number, default: 0 },
  },
  options,
);
issueSchema.index({ publicVisible: 1, moderation: 1, updatedAt: -1 });
issueSchema.index({ status: 1, category: 1, location: 1 });
issueSchema.index({ assignedStaff: 1, status: 1 });
export const Issue = mongoose.model("Issue", issueSchema, "issues");
const locationSchema = new Schema(
  {
    name: { type: String, required: true, maxlength: 100 },
    kind: {
      type: String,
      enum: ["area", "building", "floor", "room", "landmark"],
      required: true,
    },
    parent: ref("Location"),
    active: { type: Boolean, default: true },
    sourceKey: { type: String, unique: true, sparse: true },
    sourceUrl: String,
    sourceCheckedAt: Date,
    group: String,
    mapQuery: String,
    mapPoint: { type: mapPointSchema, select: false },
  },
  options,
);
locationSchema.index({ parent: 1, name: 1 }, { unique: true });
export const Location = mongoose.model("Location", locationSchema, "locations");
export const Department = mongoose.model(
  "Department",
  new Schema(
    {
      name: { type: String, unique: true, required: true, maxlength: 120 },
      active: { type: Boolean, default: true },
      sourceKey: { type: String, unique: true, sparse: true },
      shortCode: String,
      group: String,
      sourceUrl: String,
      sourceCheckedAt: Date,
    },
    options,
  ),
  "departments",
);
export const Admin = mongoose.model(
  "Admin",
  new Schema(
    {
      name: { type: String, required: true, maxlength: 100 },
      email: { type: String, unique: true, required: true, lowercase: true },
      passwordHash: { type: String, required: true, select: false },
      role: { type: String, enum: roles, required: true },
      department: ref("Department"),
      active: { type: Boolean, default: true },
      sessionVersion: { type: Number, default: 0 },
    },
    options,
  ),
  "admins",
);
export const ReporterPrivate = mongoose.model(
  "ReporterPrivate",
  new Schema(
    {
      issue: { ...ref("Issue", true), unique: true },
      encryptedContact: { type: String, required: true },
    },
    options,
  ),
  "reporter_private",
);
const supportSchema = new Schema(
  { issue: ref("Issue", true), browserHash: { type: String, required: true } },
  options,
);
supportSchema.index({ issue: 1, browserHash: 1 }, { unique: true });
export const Support = mongoose.model(
  "Support",
  supportSchema,
  "issue_supports",
);
export const History = mongoose.model(
  "History",
  new Schema(
    {
      issue: ref("Issue", true),
      from: String,
      to: { type: String, enum: statuses, required: true },
      staff: ref("Admin"),
      actor: {
        type: String,
        enum: ["reporter", "staff", "system"],
        required: true,
      },
      note: { type: String, maxlength: 1500 },
      at: { type: Date, default: Date.now },
    },
    options,
  ),
  "status_history",
);
const feedbackSchema = new Schema(
  {
    issue: ref("Issue"),
    kind: {
      type: String,
      enum: ["resolution", "persists", "general"],
      required: true,
    },
    result: { type: String, enum: ["fixed", "partial", "persists"] },
    comment: { type: String, maxlength: 1000 },
    rating: { type: Number, min: 1, max: 5 },
    reviewed: { type: Boolean, default: false },
    browserHash: String,
  },
  options,
);
feedbackSchema.index(
  { issue: 1, kind: 1, browserHash: 1 },
  {
    unique: true,
    partialFilterExpression: {
      kind: "persists",
      browserHash: { $type: "string" },
    },
  },
);
export const Feedback = mongoose.model("Feedback", feedbackSchema, "feedback");
export const Media = mongoose.model(
  "Media",
  new Schema(
    {
      cloudId: { type: String, required: true },
      ownerHash: { type: String, required: true, select: false },
      issue: ref("Issue"),
      approved: { type: Boolean, default: false },
      purpose: {
        type: String,
        enum: ["report", "resolution"],
        default: "report",
      },
      bytes: Number,
    },
    options,
  ),
  "media",
);
export const Audit = mongoose.model(
  "Audit",
  new Schema(
    {
      staff: ref("Admin"),
      action: { type: String, required: true },
      entity: String,
      at: { type: Date, default: Date.now },
    },
    options,
  ),
  "audit_logs",
);
export const Setting = mongoose.model(
  "Setting",
  new Schema(
    {
      key: { type: String, unique: true, required: true },
      value: { type: Number, required: true },
    },
    options,
  ),
  "settings",
);
export const AiBudget = mongoose.model(
  "AiBudget",
  new Schema(
    {
      day: { type: String, unique: true },
      count: { type: Number, default: 0 },
      expiresAt: { type: Date, expires: 0 },
    },
    options,
  ),
  "ai_budget",
);

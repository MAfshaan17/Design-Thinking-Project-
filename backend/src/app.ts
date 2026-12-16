import express, {
  type Request,
  type Response,
  type NextFunction,
  type RequestHandler,
} from "express";
import mongoose from "mongoose";
import cors from "cors";
import helmet from "helmet";
import session from "express-session";
import MongoStore from "connect-mongo";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import argon2 from "argon2";
import QRCode from "qrcode";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Config } from "./config/env.js";
import {
  Admin,
  Issue,
  Location,
  Department,
  ReporterPrivate,
  History,
  Media,
  Audit,
  Feedback,
  Support,
  Setting,
} from "./models/index.js";
import {
  categories,
  statuses,
  reportSchema,
  trackingSchema,
  feedbackSchema,
  id,
  text,
  roles,
  canTransition,
} from "./validators/contracts.js";
import {
  hash,
  token,
  trackingToken,
  encrypt,
  decrypt,
} from "./utils/security.js";
import { fail, errors, notFound } from "./utils/http.js";
import { publicIssue, privateIssue, staffDto } from "./services/dto.js";
import {
  configureMedia,
  uploadImage,
  mediaUrl,
} from "./services/media.service.js";
import { analyse } from "./services/ai.service.js";
import { similarReports } from "./services/duplicate.service.js";
import { suggestPriority } from "./services/priority.service.js";
import {
  campusContext,
  googleMapLinks,
  incidentMap,
  pointSchema,
} from "./services/campus-map.service.js";
import { importCampusDirectory } from "./services/campus-directory.service.js";

const throttle = (limit: number, windowMs: number) =>
  rateLimit({
    limit,
    windowMs,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: {
        code: "RATE_LIMIT",
        message: "Too many requests. Please wait before trying again.",
      },
    },
  });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 5 },
});
const objectId = (value: unknown) =>
  new mongoose.Types.ObjectId(id.parse(value));
const page = (req: Request) =>
  z.coerce.number().int().min(1).max(10000).default(1).parse(req.query.page);
const published = { publicVisible: true, moderation: "approved" } as const;
const allow =
  (...allowed: string[]): RequestHandler =>
  (_req, res, next) => {
    if (!allowed.includes(res.locals.staff.role))
      return next(
        Object.assign(
          new Error("You do not have permission for this action."),
          { status: 403, code: "FORBIDDEN" },
        ),
      );
    next();
  };
const managerRoles = ["super_admin", "management_admin"];
async function transaction<T>(
  fn: (session: mongoose.ClientSession) => Promise<T>,
) {
  return mongoose.connection.transaction(fn);
}
async function audit(
  staff: string,
  action: string,
  entity: string,
  dbSession?: mongoose.ClientSession,
) {
  await Audit.create([{ staff, action, entity }], { session: dbSession });
}
async function locationLabel(locationId: string) {
  const parts: string[] = [];
  let current: string | null = locationId;
  const seen = new Set<string>();
  while (current && parts.length < 5) {
    if (seen.has(current))
      return fail(400, "LOCATION_INVALID", "Location hierarchy is invalid.");
    seen.add(current);
    const location: any = await Location.findOne({
      _id: objectId(current),
      active: true,
    }).lean();
    if (!location)
      return fail(400, "LOCATION_INVALID", "Choose an active campus location.");
    parts.unshift(location.name);
    current = location.parent ? String(location.parent) : null;
  }
  return parts.join(" / ");
}
async function ownedMedia(
  mediaId: string,
  owner: string,
  purpose: "report" | "resolution",
) {
  const media = await Media.findOne({
    _id: objectId(mediaId),
    ownerHash: hash(owner),
    purpose,
    issue: { $exists: false },
  });
  if (!media)
    return fail(
      400,
      "MEDIA_INVALID",
      "This photo is unavailable. Please upload it again.",
    );
  return media;
}
async function tracked(body: unknown) {
  const input = trackingSchema.parse(body);
  const issue = await Issue.findOne({
    publicId: input.publicId,
    tokenHash: hash(input.token),
  });
  if (!issue)
    return fail(
      404,
      "TRACKING_NOT_FOUND",
      "The report and private tracking token do not match.",
    );
  return issue;
}
async function sendMedia(res: Response, media: any) {
  const response = await fetch(mediaUrl(media.cloudId), {
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok)
    return fail(502, "MEDIA_UNAVAILABLE", "The photo could not be loaded.");
  res
    .set({
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    })
    .send(Buffer.from(await response.arrayBuffer()));
}

export function createApp(config: Config) {
  configureMedia(config);
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", config.TRUST_PROXY);
  app.use(
    helmet({
      referrerPolicy: { policy: "no-referrer" },
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  const publicOrigins = [config.FRONTEND_URL];
  if (
    config.NODE_ENV === "development" &&
    config.FRONTEND_URL === "http://localhost:3000"
  ) {
    publicOrigins.push(
      "http://localhost:3001",
      "http://127.0.0.1:3000",
      "http://127.0.0.1:3001",
    );
  }
  app.use(
    cors<Request>((req, callback) =>
      callback(null, {
        origin:
          /^\/api\/v1\/(locations|reports|media|capabilities|issues|tracking|stats|feedback|categories)(\/|$)/.test(
            req.path,
          )
            ? publicOrigins
            : config.FRONTEND_URL,
        credentials: true,
        allowedHeaders: [
          "Content-Type",
          "X-CSRF-Token",
          "Idempotency-Key",
          "X-Browser-Token",
        ],
      }),
    ),
  );
  app.use(express.json({ limit: "32kb" }));
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: config.RATE_LIMIT_MAX,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: {
        error: {
          code: "RATE_LIMIT",
          message: "Too many requests. Please wait a minute and try again.",
        },
      },
    }),
  );
  app.use(
    session({
      name: "campusfix.sid",
      secret: config.SESSION_SECRET,
      resave: false,
      saveUninitialized: false,
      store:
        config.NODE_ENV === "test"
          ? undefined
          : MongoStore.create({
              mongoUrl: config.MONGODB_URI,
              collectionName: "sessions",
              ttl: config.SESSION_HOURS * 3600,
            }),
      cookie: {
        httpOnly: true,
        secure: config.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: config.SESSION_HOURS * 3600000,
      },
    }),
  );
  app.get("/health", (_req, res) =>
    res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({
      status:
        mongoose.connection.readyState === 1 ? "ok" : "database-unavailable",
    }),
  );
  const api = express.Router();
  app.use("/api/v1", api);
  api.get("/categories", (_req, res) => res.json({ items: categories }));
  api.get("/locations", async (_req, res) =>
    res.json({
      items: await Location.find({ active: true })
        .select("name kind parent")
        .sort({ name: 1 })
        .lean(),
    }),
  );
  api.get("/capabilities", (_req, res) =>
    res.json({
      media: !!(
        config.CLOUDINARY_API_KEY &&
        config.CLOUDINARY_API_SECRET &&
        config.CLOUDINARY_CLOUD_NAME
      ),
      ai: !!config.GEMINI_API_KEY,
    }),
  );
  api.post(
    "/media",
    throttle(20, 3600000),
    upload.single("photo"),
    async (req, res) => {
      if (!req.file) return fail(400, "PHOTO_REQUIRED", "Choose a photograph.");
      res.status(201).json(await uploadImage(req.file.buffer, config));
    },
  );
  api.post(
    "/reports/analyse",
    throttle(10, 3600000),
    upload.single("photo"),
    async (req, res) => {
      if (req.body.consent !== "true")
        return fail(
          400,
          "CONSENT_REQUIRED",
          "Photo analysis requires your consent.",
        );
      if (!req.file) return fail(400, "PHOTO_REQUIRED", "Choose a photograph.");
      res.json({
        suggestions: await analyse(req.file.buffer, req.body.locale, config),
      });
    },
  );
  api.post("/reports/similar", async (req, res) => {
    const input = z
      .object({
        title: text(1, 120),
        description: text(0, 3000).optional(),
        category: z.enum(categories),
        locationId: id.optional(),
        locationText: text(1, 200).optional(),
      })
      .parse(req.body);
    res.json({ items: await similarReports(input) });
  });
  api.post("/reports", throttle(20, 3600000), async (req, res) => {
    const input = reportSchema.parse(req.body);
    const key = z
      .string()
      .regex(/^[A-Za-z0-9_-]{32,128}$/)
      .parse(req.get("Idempotency-Key"));
    const keyHash = hash(key),
      bodyHash = hash(JSON.stringify(input)),
      privateToken = trackingToken(key, config.TRACKING_SECRET);
    const existing = await Issue.findOne({ idempotencyHash: keyHash }).select(
      "+requestHash",
    );
    if (existing) {
      if (existing.requestHash !== bodyHash)
        return fail(
          409,
          "IDEMPOTENCY_CONFLICT",
          "This submission key was already used for different details.",
        );
      res.json({ publicId: existing.publicId, token: privateToken });
      return;
    }
    const locationText = input.locationId
      ? text(1, 200).parse(
          [await locationLabel(input.locationId), input.room]
            .filter(Boolean)
            .join(" / "),
        )
      : input.locationText;
    const media = input.mediaId
      ? await ownedMedia(input.mediaId, input.mediaToken!, "report")
      : null;
    let created: any;
    try {
      created = await transaction(async (db) => {
        const [issue] = await Issue.create(
          [
            {
              publicId: "CF-" + randomBytes(6).toString("hex").toUpperCase(),
              tokenHash: hash(privateToken),
              idempotencyHash: keyHash,
              requestHash: bodyHash,
              title: input.title,
              description: input.description,
              category: input.category,
              location: input.locationId,
              locationText,
              media: media?._id,
              suggestedPriority: input.suggestedPriority,
            },
          ],
          { session: db },
        );
        if (media) {
          const updated = await Media.updateOne(
            { _id: media._id, issue: { $exists: false } },
            { $set: { issue: issue._id } },
            { session: db },
          );
          if (!updated.modifiedCount)
            return fail(
              409,
              "MEDIA_USED",
              "The photo already belongs to another report.",
            );
        }
        if (input.contact && Object.values(input.contact).some(Boolean))
          await ReporterPrivate.create(
            [
              {
                issue: issue._id,
                encryptedContact: encrypt(
                  input.contact,
                  config.CONTACT_ENCRYPTION_KEY,
                ),
              },
            ],
            { session: db },
          );
        await History.create(
          [
            {
              issue: issue._id,
              to: "Submitted",
              actor: "reporter",
              note: "Report received.",
            },
          ],
          { session: db },
        );
        return issue;
      });
    } catch (error: any) {
      if (error.code !== 11000) throw error;
      created = await Issue.findOne({ idempotencyHash: keyHash }).select(
        "+requestHash",
      );
      if (!created || created.requestHash !== bodyHash) throw error;
    }
    res.status(201).json({ publicId: created.publicId, token: privateToken });
  });
  api.get("/issues", async (req, res) => {
    const filter: any = { ...published };
    if (req.query.category)
      filter.category = z.enum(categories).parse(req.query.category);
    if (req.query.status)
      filter.status = z.enum(statuses).parse(req.query.status);
    if (req.query.sort) z.enum(["latest", "support"]).parse(req.query.sort);
    if (req.query.location) filter.location = objectId(req.query.location);
    if (req.query.q) {
      const q = text(1, 100)
        .parse(req.query.q)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { publicTitle: { $regex: q, $options: "i" } },
        { publicDescription: { $regex: q, $options: "i" } },
      ];
    }
    const [items, total] = await Promise.all([
      Issue.find(filter)
        .sort(
          req.query.sort === "support"
            ? { supportCount: -1, updatedAt: -1, _id: -1 }
            : { updatedAt: -1, _id: -1 },
        )
        .skip((page(req) - 1) * 12)
        .limit(12)
        .lean(),
      Issue.countDocuments(filter),
    ]);
    res.json({
      items: items.map(publicIssue),
      page: page(req),
      total,
      pages: Math.ceil(total / 12),
    });
  });
  api.get("/issues/:publicId", async (req, res) => {
    const issue = await Issue.findOne({
      ...published,
      publicId: req.params.publicId,
    }).lean();
    if (!issue)
      return fail(404, "NOT_FOUND", "This published issue was not found.");
    res.json({ issue: publicIssue(issue) });
  });
  api.get("/issues/:publicId/photo", async (req, res) => {
    const issue = await Issue.findOne({
      ...published,
      publicId: req.params.publicId,
    });
    const media = issue?.approvedMedia
      ? await Media.findOne({ _id: issue.approvedMedia, approved: true })
      : null;
    if (!media)
      return fail(404, "NOT_FOUND", "No approved photograph is available.");
    await sendMedia(res, media);
  });
  api.post("/issues/:publicId/support", async (req, res) => {
    const browser = z
      .string()
      .regex(/^[A-Za-z0-9_-]{32,128}$/)
      .parse(req.get("X-Browser-Token"));
    let count = 0;
    await transaction(async (db) => {
      const issue = await Issue.findOne({
        ...published,
        publicId: req.params.publicId,
      }).session(db);
      if (!issue)
        return fail(404, "NOT_FOUND", "This published issue was not found.");
      if (
        await Support.exists({
          issue: issue._id,
          browserHash: hash(browser),
        }).session(db)
      ) {
        count = issue.supportCount;
        return;
      }
      await Support.create([{ issue: issue._id, browserHash: hash(browser) }], {
        session: db,
      });
      issue.supportCount++;
      await issue.save({ session: db });
      count = issue.supportCount;
    });
    res.json({ supportCount: count });
  });
  api.post(
    "/issues/:publicId/persists",
    throttle(10, 3600000),
    async (req, res) => {
      const browser = z
        .string()
        .regex(/^[A-Za-z0-9_-]{32,128}$/)
        .parse(req.get("X-Browser-Token"));
      const issue = await Issue.findOne({
        ...published,
        publicId: req.params.publicId,
      });
      if (!issue)
        return fail(404, "NOT_FOUND", "This published issue was not found.");
      const input = z
        .object({ comment: text(0, 1000).optional() })
        .parse(req.body);
      await Feedback.updateOne(
        { issue: issue._id, kind: "persists", browserHash: hash(browser) },
        { $setOnInsert: { comment: input.comment, reviewed: false } },
        { upsert: true },
      );
      res
        .status(202)
        .json({ message: "Your observation has been sent for staff review." });
    },
  );
  api.post("/tracking/lookup", async (req, res) => {
    const issue = await tracked(req.body);
    const history = await History.find({ issue: issue._id })
      .sort({ at: 1, _id: 1 })
      .select("from to note at actor")
      .lean();
    const department = issue.department
      ? await Department.findById(issue.department).select("name").lean()
      : null;
    res.json({
      issue: { ...privateIssue(issue), assignedStaff: undefined, department },
      history,
    });
  });
  api.post("/tracking/photo", async (req, res) => {
    const issue = await tracked(req.body);
    const mediaId = id.parse(req.body.mediaId);
    if (
      ![String(issue.media), String(issue.resolution?.media)].includes(mediaId)
    )
      return fail(404, "NOT_FOUND", "Photo not found.");
    const media = await Media.findById(mediaId);
    if (!media) return fail(404, "NOT_FOUND", "Photo not found.");
    await sendMedia(res, media);
  });
  api.post("/tracking/feedback", async (req, res) => {
    const input = feedbackSchema.parse(req.body);
    const issue = await tracked(input);
    if (issue.status !== "Resolution Submitted")
      return fail(
        409,
        "STATUS_CONFLICT",
        "Feedback is available after a repair is submitted.",
      );
    await transaction(async (db) => {
      const result = await Issue.updateOne(
        {
          _id: issue._id,
          status: "Resolution Submitted",
          version: issue.version,
        },
        {
          $set:
            input.result === "fixed"
              ? {
                  status: "Confirmed",
                  closureType: "reporter_confirmed",
                  closedAt: new Date(),
                }
              : { status: "Reopened" },
          $inc: { version: 1 },
        },
        { session: db },
      );
      if (!result.modifiedCount)
        return fail(
          409,
          "STATUS_CONFLICT",
          "This report has changed. Refresh and try again.",
        );
      await Feedback.create(
        [
          {
            issue: issue._id,
            kind: "resolution",
            result: input.result,
            comment: input.comment,
            rating: input.rating,
          },
        ],
        { session: db },
      );
      await History.create(
        [
          {
            issue: issue._id,
            from: "Resolution Submitted",
            to: input.result === "fixed" ? "Confirmed" : "Reopened",
            actor: "reporter",
            note:
              input.result === "fixed"
                ? "Reporter confirmed the repair."
                : "Reporter requested further review: " + input.result,
          },
        ],
        { session: db },
      );
    });
    res.json({ ok: true });
  });
  api.post("/feedback", throttle(5, 3600000), async (req, res) => {
    const input = z
      .object({
        comment: text(10, 1000),
        rating: z.number().int().min(1).max(5).optional(),
      })
      .parse(req.body);
    await Feedback.create({ ...input, kind: "general" });
    res.status(201).json({ ok: true });
  });
  api.get("/stats/public", async (_req, res) => {
    const [total, active, confirmed] = await Promise.all([
      Issue.countDocuments(published),
      Issue.countDocuments({
        ...published,
        status: { $nin: ["Confirmed", "Closed", "Rejected", "Duplicate"] },
      }),
      Issue.countDocuments({
        ...published,
        status: "Confirmed",
        closureType: "reporter_confirmed",
      }),
    ]);
    res.json({ total, active, confirmed });
  });

  const staff = express.Router();
  api.use("/admin", staff);
  staff.get("/auth/csrf", (req, res) => {
    req.session.csrf ??= token();
    res.json({ csrfToken: req.session.csrf });
  });
  staff.use((req, _res, next) => {
    if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
    if (
      req.get("Origin") !== config.FRONTEND_URL ||
      !req.session.csrf ||
      req.get("X-CSRF-Token") !== req.session.csrf
    )
      return next(
        new (class extends Error {
          status = 403;
          code = "CSRF";
        })("Refresh this page before trying again."),
      );
    next();
  });
  staff.post("/auth/login", throttle(10, 900000), async (req, res) => {
    const input = z
      .object({
        email: z.email().max(254),
        password: z.string().min(1).max(128),
      })
      .parse(req.body);
    const admin = await Admin.findOne({
      email: input.email.toLowerCase(),
      active: true,
    }).select("+passwordHash");
    if (!admin || !(await argon2.verify(admin.passwordHash, input.password)))
      return fail(401, "LOGIN_FAILED", "Email or password is incorrect.");
    await new Promise<void>((resolve, reject) =>
      req.session.regenerate((e) => (e ? reject(e) : resolve())),
    );
    req.session.adminId = String(admin._id);
    req.session.sessionVersion = admin.sessionVersion;
    req.session.csrf = token();
    await new Promise<void>((resolve, reject) =>
      req.session.save((e) => (e ? reject(e) : resolve())),
    );
    await audit(String(admin._id), "login", String(admin._id));
    res.json({ staff: staffDto(admin), csrfToken: req.session.csrf });
  });
  staff.use(async (req, res, next) => {
    if (!req.session.adminId)
      return fail(401, "UNAUTHENTICATED", "Please sign in to staff access.");
    const admin = await Admin.findOne({
      _id: req.session.adminId,
      active: true,
    });
    if (!admin || admin.sessionVersion !== req.session.sessionVersion)
      return fail(
        401,
        "SESSION_EXPIRED",
        "Your staff session has expired. Please sign in again.",
      );
    res.locals.staff = admin;
    next();
  });
  staff.get("/auth/me", (req, res) =>
    res.json({
      staff: staffDto(res.locals.staff),
      csrfToken: req.session.csrf,
    }),
  );
  staff.post("/auth/logout", async (req, res) => {
    await new Promise<void>((resolve, reject) =>
      req.session.destroy((e) => (e ? reject(e) : resolve())),
    );
    res
      .clearCookie("campusfix.sid", {
        httpOnly: true,
        secure: config.NODE_ENV === "production",
        sameSite: "lax",
      })
      .json({ ok: true });
  });
  staff.get("/issues", async (req, res) => {
    const filter: any = {};
    if (res.locals.staff.role === "maintenance")
      filter.assignedStaff = res.locals.staff._id;
    if (req.query.status) filter.status = text(1, 50).parse(req.query.status);
    if (req.query.category)
      filter.category = z.enum(categories).parse(req.query.category);
    if (req.query.q) {
      const q = text(1, 100)
        .parse(req.query.q)
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { title: { $regex: q, $options: "i" } },
        { publicId: { $regex: q, $options: "i" } },
      ];
    }
    const [items, total] = await Promise.all([
      Issue.find(filter)
        .sort({ updatedAt: -1 })
        .skip((page(req) - 1) * 20)
        .limit(20)
        .lean(),
      Issue.countDocuments(filter),
    ]);
    res.json({
      items: items.map(privateIssue),
      page: page(req),
      total,
      pages: Math.ceil(total / 20),
    });
  });
  staff.post("/directory/import", allow("super_admin"), async (_req, res) => {
    const result = await importCampusDirectory();
    await audit(
      String(res.locals.staff._id),
      "import_campus_directory",
      "jssstu",
    );
    res.json(result);
  });
  staff.get("/map", allow(...managerRoles), async (req, res) => {
    const filter: any = {};
    if (req.query.status) filter.status = text(1, 50).parse(req.query.status);
    const [issues, total] = await Promise.all([
      Issue.find(filter)
        .select("+incidentPoint")
        .sort({ updatedAt: -1 })
        .skip((page(req) - 1) * 20)
        .limit(20)
        .lean(),
      Issue.countDocuments(filter),
    ]);
    res.json({
      items: await Promise.all(
        issues.map(async (issue) => ({
          id: String(issue._id),
          publicId: issue.publicId,
          title: issue.title,
          status: issue.status,
          locationText: issue.locationText,
          version: issue.version,
          map: await incidentMap(issue),
        })),
      ),
      total,
      page: page(req),
      pages: Math.ceil(total / 20),
      campus: {
        ...campusContext,
        ...googleMapLinks(
          `${campusContext.latitude},${campusContext.longitude}`,
        ),
      },
    });
  });
  staff.use("/issues/:id", async (req, res, next) => {
    const issue = await Issue.findById(objectId(req.params.id));
    if (!issue) return fail(404, "NOT_FOUND", "Report not found.");
    if (
      res.locals.staff.role === "maintenance" &&
      String(issue.assignedStaff) !== String(res.locals.staff._id)
    )
      return fail(403, "FORBIDDEN", "This report is not assigned to you.");
    res.locals.issue = issue;
    next();
  });
  staff.get("/issues/:id/map", allow(...managerRoles), async (_req, res) => {
    const issue = await Issue.findById(res.locals.issue._id)
      .select("+incidentPoint")
      .lean();
    res.json({ map: await incidentMap(issue), version: issue!.version });
  });
  staff.patch("/issues/:id/map", allow(...managerRoles), async (req, res) => {
    const input = z
      .object({
        point: pointSchema.nullable(),
        version: z.number().int().min(0),
      })
      .parse(req.body);
    const issue = await transaction(async (session) => {
      const updated = await Issue.findOneAndUpdate(
        { _id: res.locals.issue._id, version: input.version },
        {
          ...(input.point
            ? {
                $set: {
                  incidentPoint: {
                    ...input.point,
                    confirmedAt: new Date(),
                    confirmedBy: res.locals.staff._id,
                  },
                },
              }
            : { $unset: { incidentPoint: 1 } }),
          $inc: { version: 1 },
        },
        { returnDocument: "after", runValidators: true, session },
      ).select("+incidentPoint");
      if (!updated)
        return fail(
          409,
          "CONFLICT",
          "This report changed. Refresh before saving the pin.",
        );
      await audit(
        String(res.locals.staff._id),
        input.point ? "confirm_incident_pin" : "remove_incident_pin",
        String(updated._id),
        session,
      );
      return updated;
    });
    res.json({ map: await incidentMap(issue), version: issue.version });
  });
  staff.get("/issues/:id", async (_req, res) => {
    const issue = res.locals.issue;
    res.json({
      issue: privateIssue(issue),
      history: await History.find({ issue: issue._id })
        .sort({ at: 1 })
        .select("from to actor at note staff")
        .lean(),
      prioritySuggestion: suggestPriority(
        issue.category,
        (Date.now() - issue.createdAt.getTime()) / 86400000,
        issue.supportCount,
      ),
    });
  });
  staff.get(
    "/issues/:id/contact",
    allow(...managerRoles),
    async (_req, res) => {
      const issue = res.locals.issue;
      await audit(
        String(res.locals.staff._id),
        "view_contact",
        String(issue._id),
      );
      const privateData = await ReporterPrivate.findOne({ issue: issue._id });
      res.json({
        contact: privateData
          ? decrypt(privateData.encryptedContact, config.CONTACT_ENCRYPTION_KEY)
          : null,
      });
    },
  );
  staff.get("/issues/:id/media/:mediaId", async (req, res) => {
    const issue = res.locals.issue;
    const mediaId = id.parse(req.params.mediaId);
    if (
      ![String(issue.media), String(issue.resolution?.media)].includes(mediaId)
    )
      return fail(404, "NOT_FOUND", "Photo not found.");
    const media = await Media.findById(mediaId);
    if (!media) return fail(404, "NOT_FOUND", "Photo not found.");
    await sendMedia(res, media);
  });
  staff.patch(
    "/issues/:id/moderation",
    allow(...managerRoles),
    async (req, res) => {
      const input = z
        .object({
          publicVisible: z.boolean(),
          publicTitle: text(5, 120),
          publicDescription: text(10, 3000),
          publicLocation: text(3, 200),
          approvePhoto: z.boolean().default(false),
          reviewedForPrivacy: z.literal(true),
          version: z.number().int(),
        })
        .parse(req.body);
      const issue = res.locals.issue;
      if (
        input.publicVisible &&
        ["Submitted", "Under Review", "Rejected", "Duplicate"].includes(
          issue.status,
        )
      )
        return fail(
          409,
          "REVIEW_REQUIRED",
          "Verify this report before publishing it.",
        );
      await transaction(async (db) => {
        issue.publicVisible = input.publicVisible;
        issue.moderation = input.publicVisible ? "approved" : "rejected";
        issue.publicTitle = input.publicTitle;
        issue.publicDescription = input.publicDescription;
        issue.publicLocation = input.publicLocation;
        issue.approvedMedia = input.approvePhoto ? issue.media : undefined;
        if (issue.media)
          await Media.updateOne(
            { _id: issue.media },
            { $set: { approved: input.approvePhoto } },
            { session: db },
          );
        const updated = await Issue.updateOne(
          { _id: issue._id, version: input.version, status: issue.status },
          {
            $set: {
              publicVisible: issue.publicVisible,
              moderation: issue.moderation,
              publicTitle: issue.publicTitle,
              publicDescription: issue.publicDescription,
              publicLocation: issue.publicLocation,
              approvedMedia: issue.approvedMedia ?? null,
            },
            $inc: { version: 1 },
          },
          { session: db },
        );
        if (!updated.modifiedCount)
          return fail(
            409,
            "STALE_VERSION",
            "The report changed. Refresh before publishing.",
          );
        await audit(
          String(res.locals.staff._id),
          "moderate",
          String(issue._id),
          db,
        );
      });
      res.json({ issue: privateIssue(issue) });
    },
  );
  staff.patch("/issues/:id/status", async (req, res) => {
    const input = z
      .object({
        status: z.enum(statuses),
        note: text(3, 1500),
        version: z.number().int(),
        duplicateOf: id.optional(),
      })
      .parse(req.body);
    const issue = res.locals.issue;
    if (!canTransition(issue.status, input.status))
      return fail(
        409,
        "INVALID_TRANSITION",
        "This status change is not allowed.",
      );
    if (
      res.locals.staff.role === "maintenance" &&
      !(issue.status === "Assigned" && input.status === "In Progress")
    )
      return fail(
        403,
        "FORBIDDEN",
        "Maintenance staff may start assigned work or submit repair evidence.",
      );
    if (
      ["Confirmed", "Resolution Submitted", "Assigned"].includes(input.status)
    )
      return fail(
        409,
        "USE_WORKFLOW",
        "Use the assignment, repair evidence, or reporter confirmation workflow.",
      );
    if (input.status === "Duplicate") {
      if (
        !input.duplicateOf ||
        input.duplicateOf === String(issue._id) ||
        !(await Issue.exists({ _id: input.duplicateOf }))
      )
        return fail(
          400,
          "DUPLICATE_INVALID",
          "Choose a different existing report.",
        );
    }
    const changes: any = { status: input.status };
    if (input.status === "Closed") {
      changes.closureType = "administrative";
      changes.closedAt = new Date();
    }
    if (input.status === "Reopened") {
      changes.closureType = null;
      changes.closedAt = null;
    }
    if (["Rejected", "Duplicate"].includes(input.status)) {
      changes.publicVisible = false;
      changes.moderation = "rejected";
    }
    if (input.duplicateOf) changes.duplicateOf = input.duplicateOf;
    await transaction(async (db) => {
      const updated = await Issue.updateOne(
        { _id: issue._id, version: input.version, status: issue.status },
        { $set: changes, $inc: { version: 1 } },
        { session: db },
      );
      if (!updated.modifiedCount)
        return fail(
          409,
          "STALE_VERSION",
          "The report changed. Refresh before updating.",
        );
      await History.create(
        [
          {
            issue: issue._id,
            from: issue.status,
            to: input.status,
            actor: "staff",
            staff: res.locals.staff._id,
            note: input.note,
          },
        ],
        { session: db },
      );
      await audit(
        String(res.locals.staff._id),
        "status:" + input.status,
        String(issue._id),
        db,
      );
    });
    res.json({ ok: true });
  });
  staff.patch(
    "/issues/:id/assignment",
    allow(...managerRoles),
    async (req, res) => {
      const input = z
        .object({ departmentId: id, staffId: id, version: z.number().int() })
        .parse(req.body);
      const issue = res.locals.issue;
      if (!["Verified", "Assigned", "Reopened"].includes(issue.status))
        return fail(
          409,
          "INVALID_TRANSITION",
          "Verify the report before assignment.",
        );
      const [department, assigned] = await Promise.all([
        Department.findOne({ _id: input.departmentId, active: true }),
        Admin.findOne({
          _id: input.staffId,
          role: "maintenance",
          active: true,
          department: input.departmentId,
        }),
      ]);
      if (!department || !assigned)
        return fail(
          400,
          "ASSIGNMENT_INVALID",
          "Choose active maintenance staff in the selected department.",
        );
      await transaction(async (db) => {
        const result = await Issue.updateOne(
          { _id: issue._id, version: input.version, status: issue.status },
          {
            $set: {
              department: department._id,
              assignedStaff: assigned._id,
              status: "Assigned",
            },
            $inc: { version: 1 },
          },
          { session: db },
        );
        if (!result.modifiedCount)
          return fail(
            409,
            "STALE_VERSION",
            "Refresh this report and try again.",
          );
        await History.create(
          [
            {
              issue: issue._id,
              from: issue.status,
              to: "Assigned",
              actor: "staff",
              staff: res.locals.staff._id,
              note: "Assigned to " + department.name,
            },
          ],
          { session: db },
        );
        await audit(
          String(res.locals.staff._id),
          "assign",
          String(issue._id),
          db,
        );
      });
      res.json({ ok: true });
    },
  );
  staff.patch(
    "/issues/:id/priority",
    allow(...managerRoles),
    async (req, res) => {
      const input = z
        .object({ priority: z.enum(["low", "normal", "high", "urgent"]) })
        .parse(req.body);
      await Issue.updateOne(
        { _id: res.locals.issue._id },
        { $set: { priority: input.priority }, $inc: { version: 1 } },
      );
      await audit(
        String(res.locals.staff._id),
        "priority:" + input.priority,
        String(res.locals.issue._id),
      );
      res.json({ ok: true });
    },
  );
  staff.post("/issues/:id/media", upload.single("photo"), async (req, res) => {
    if (!req.file) return fail(400, "PHOTO_REQUIRED", "Choose a photograph.");
    res
      .status(201)
      .json(await uploadImage(req.file.buffer, config, "resolution"));
  });
  staff.post("/issues/:id/resolution", async (req, res) => {
    const input = z
      .object({
        description: text(10, 1500),
        mediaId: id.optional(),
        mediaToken: z.string().min(32).max(128).optional(),
        version: z.number().int(),
      })
      .parse(req.body);
    const issue = res.locals.issue;
    if (issue.status !== "In Progress")
      return fail(
        409,
        "INVALID_TRANSITION",
        "Start work before submitting repair evidence.",
      );
    const media = input.mediaId
      ? await ownedMedia(input.mediaId, input.mediaToken ?? "", "resolution")
      : null;
    await transaction(async (db) => {
      const now = new Date();
      const result = await Issue.updateOne(
        { _id: issue._id, version: input.version, status: "In Progress" },
        {
          $set: {
            status: "Resolution Submitted",
            resolution: {
              description: input.description,
              completedAt: now,
              staff: res.locals.staff._id,
              media: media?._id,
            },
            resolutionAt: now,
          },
          $inc: { version: 1 },
        },
        { session: db },
      );
      if (!result.modifiedCount)
        return fail(409, "STALE_VERSION", "Refresh this report and try again.");
      if (media) {
        const attached = await Media.updateOne(
          { _id: media._id, issue: { $exists: false } },
          { $set: { issue: issue._id } },
          { session: db },
        );
        if (!attached.modifiedCount)
          return fail(
            409,
            "MEDIA_USED",
            "The photo already belongs to another report.",
          );
      }
      await History.create(
        [
          {
            issue: issue._id,
            from: issue.status,
            to: "Resolution Submitted",
            actor: "staff",
            staff: res.locals.staff._id,
            note: input.description,
          },
        ],
        { session: db },
      );
      await audit(
        String(res.locals.staff._id),
        "submit_resolution",
        String(issue._id),
        db,
      );
    });
    res.json({ ok: true });
  });
  staff.get("/departments", async (_req, res) =>
    res.json({ items: await Department.find().sort({ name: 1 }).lean() }),
  );
  staff.post("/departments", allow("super_admin"), async (req, res) => {
    const input = z.object({ name: text(2, 120) }).parse(req.body);
    const item = await Department.create(input);
    await audit(
      String(res.locals.staff._id),
      "create_department",
      String(item._id),
    );
    res.status(201).json({ item });
  });
  staff.patch("/departments/:id", allow("super_admin"), async (req, res) => {
    const input = z
      .object({ name: text(2, 120).optional(), active: z.boolean().optional() })
      .parse(req.body);
    const item = await Department.findByIdAndUpdate(
      objectId(req.params.id),
      { $set: input },
      { returnDocument: "after", runValidators: true },
    );
    if (!item) return fail(404, "NOT_FOUND", "Department not found.");
    await audit(
      String(res.locals.staff._id),
      "update_department",
      String(item._id),
    );
    res.json({ item });
  });
  staff.get("/locations", async (_req, res) =>
    res.json({ items: await Location.find().sort({ name: 1 }).lean() }),
  );
  staff.post("/locations", allow("super_admin"), async (req, res) => {
    const input = z
      .object({
        name: text(1, 100),
        kind: z.enum(["area", "building", "floor", "room", "landmark"]),
        parent: id.optional(),
      })
      .parse(req.body);
    const expected: Record<string, string> = {
      landmark: "area",
      building: "area",
      floor: "building",
      room: "floor",
    };
    if (input.kind === "area" && input.parent)
      return fail(
        400,
        "LOCATION_INVALID",
        "Campus areas cannot have a parent.",
      );
    if (input.kind !== "area") {
      const parent = input.parent
        ? await Location.findOne({ _id: input.parent, active: true })
        : null;
      if (!parent || parent.kind !== expected[input.kind])
        return fail(
          400,
          "LOCATION_INVALID",
          "Choose the correct parent level.",
        );
    }
    const item = await Location.create(input);
    await audit(
      String(res.locals.staff._id),
      "create_location",
      String(item._id),
    );
    res.status(201).json({ item });
  });
  staff.patch("/locations/:id", allow("super_admin"), async (req, res) => {
    const input = z
      .object({ name: text(1, 100).optional(), active: z.boolean().optional() })
      .parse(req.body);
    const locationId = objectId(req.params.id);
    if (
      input.active === false &&
      (await Location.exists({ parent: locationId, active: true }))
    )
      return fail(
        409,
        "LOCATION_CHILDREN",
        "Deactivate child locations first.",
      );
    const item = await Location.findByIdAndUpdate(
      locationId,
      { $set: input },
      { returnDocument: "after", runValidators: true },
    );
    if (!item) return fail(404, "NOT_FOUND", "Location not found.");
    await audit(
      String(res.locals.staff._id),
      "update_location",
      String(item._id),
    );
    res.json({ item });
  });
  staff.get("/locations/:id/qr", async (req, res) => {
    const locationId = id.parse(req.params.id);
    const label = await locationLabel(locationId);
    const url = config.FRONTEND_URL + "/report?location=" + locationId;
    res.json({
      label,
      url,
      dataUrl: await QRCode.toDataURL(url, {
        errorCorrectionLevel: "M",
        width: 400,
        margin: 2,
      }),
    });
  });
  staff.get("/staff", allow(...managerRoles), async (_req, res) =>
    res.json({
      items: (await Admin.find().sort({ name: 1 }).lean()).map(staffDto),
    }),
  );
  staff.post("/staff", allow("super_admin"), async (req, res) => {
    const input = z
      .object({
        name: text(2, 100),
        email: z.email().max(254),
        password: z.string().min(14).max(128),
        role: z.enum(roles),
        departmentId: id.optional(),
      })
      .parse(req.body);
    if (
      input.departmentId &&
      !(await Department.exists({ _id: input.departmentId, active: true }))
    )
      return fail(400, "DEPARTMENT_INVALID", "Select an active department.");
    const item = await Admin.create({
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash: await argon2.hash(input.password, {
        type: argon2.argon2id,
      }),
      role: input.role,
      department: input.departmentId,
    });
    await audit(String(res.locals.staff._id), "create_staff", String(item._id));
    res.status(201).json({ staff: staffDto(item) });
  });
  staff.patch("/staff/:id", allow("super_admin"), async (req, res) => {
    const input = z
      .object({
        active: z.boolean().optional(),
        role: z.enum(roles).optional(),
        departmentId: id.optional(),
        password: z.string().min(14).max(128).optional(),
      })
      .parse(req.body);
    const staffId = id.parse(req.params.id);
    if (staffId === String(res.locals.staff._id))
      return fail(
        400,
        "SELF_CHANGE",
        "Use another super administrator to change your access.",
      );
    if (
      input.departmentId &&
      !(await Department.exists({ _id: input.departmentId, active: true }))
    )
      return fail(400, "DEPARTMENT_INVALID", "Select an active department.");
    const changes: any = {};
    if (input.active !== undefined) changes.active = input.active;
    if (input.role) changes.role = input.role;
    if (input.departmentId) changes.department = input.departmentId;
    if (input.password)
      changes.passwordHash = await argon2.hash(input.password, {
        type: argon2.argon2id,
      });
    const item = await Admin.findByIdAndUpdate(
      staffId,
      { $set: changes, $inc: { sessionVersion: 1 } },
      { returnDocument: "after", runValidators: true },
    );
    if (!item) return fail(404, "NOT_FOUND", "Staff member not found.");
    await audit(String(res.locals.staff._id), "update_staff", staffId);
    res.json({ staff: staffDto(item) });
  });
  staff.get("/feedback", allow(...managerRoles), async (req, res) =>
    res.json({
      items: await Feedback.find()
        .sort({ createdAt: -1 })
        .skip((page(req) - 1) * 30)
        .limit(30)
        .select("-browserHash")
        .lean(),
      page: page(req),
      total: await Feedback.countDocuments(),
    }),
  );
  staff.patch("/feedback/:id", allow(...managerRoles), async (req, res) => {
    const input = z.object({ reviewed: z.boolean() }).parse(req.body);
    await Feedback.updateOne({ _id: objectId(req.params.id) }, { $set: input });
    await audit(
      String(res.locals.staff._id),
      "review_feedback",
      String(req.params.id),
    );
    res.json({ ok: true });
  });
  staff.get("/settings", allow("super_admin"), async (_req, res) =>
    res.json({
      retentionDays:
        (await Setting.findOne({ key: "retentionDays" }))?.value ??
        config.RETENTION_DAYS,
    }),
  );
  staff.patch("/settings", allow("super_admin"), async (req, res) => {
    const input = z
      .object({ retentionDays: z.number().int().min(30).max(3650) })
      .parse(req.body);
    await Setting.updateOne(
      { key: "retentionDays" },
      { $set: { value: input.retentionDays } },
      { upsert: true },
    );
    await audit(String(res.locals.staff._id), "set_retention", "settings");
    res.json(input);
  });
  staff.get("/analytics", allow(...managerRoles), async (_req, res) => {
    const [
      byStatus,
      byCategory,
      byLocation,
      byDepartment,
      resolution,
      satisfaction,
      trends,
      recurring,
      reopened,
      delayed,
      reopenedIssues,
      satisfactionTrends,
    ] = await Promise.all([
      Issue.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      Issue.aggregate([{ $group: { _id: "$category", count: { $sum: 1 } } }]),
      Issue.aggregate([
        { $group: { _id: "$locationText", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 20 },
      ]),
      Issue.aggregate([
        {
          $match: {
            status: { $nin: ["Confirmed", "Closed", "Rejected", "Duplicate"] },
          },
        },
        { $group: { _id: "$department", count: { $sum: 1 } } },
        {
          $lookup: {
            from: "departments",
            localField: "_id",
            foreignField: "_id",
            as: "department",
          },
        },
      ]),
      Issue.aggregate([
        { $match: { resolutionAt: { $exists: true } } },
        {
          $group: {
            _id: null,
            averageHours: {
              $avg: {
                $divide: [
                  { $subtract: ["$resolutionAt", "$createdAt"] },
                  3600000,
                ],
              },
            },
          },
        },
      ]),
      Feedback.aggregate([
        { $match: { kind: "resolution", rating: { $exists: true } } },
        {
          $group: {
            _id: null,
            average: { $avg: "$rating" },
            count: { $sum: 1 },
          },
        },
      ]),
      Issue.aggregate([
        { $match: { resolutionAt: { $exists: true } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$resolutionAt" } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: -1 } },
        { $limit: 24 },
        { $sort: { _id: 1 } },
      ]),
      Issue.aggregate([
        {
          $group: {
            _id: { location: "$locationText", category: "$category" },
            count: { $sum: 1 },
          },
        },
        { $match: { count: { $gt: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 20 },
      ]),
      History.countDocuments({ to: "Reopened" }),
      Issue.countDocuments({
        status: { $nin: ["Confirmed", "Closed", "Rejected", "Duplicate"] },
        createdAt: { $lt: new Date(Date.now() - 14 * 86400000) },
      }),
      History.distinct("issue", { to: "Reopened" }),
      Feedback.aggregate([
        { $match: { kind: "resolution", rating: { $exists: true } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
            average: { $avg: "$rating" },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: -1 } },
        { $limit: 24 },
        { $sort: { _id: 1 } },
      ]),
    ]);
    const total = byStatus.reduce((sum, item) => sum + item.count, 0);
    res.json({
      total,
      byStatus,
      byCategory,
      byLocation,
      byDepartment,
      averageResolutionHours: resolution[0]?.averageHours ?? null,
      satisfaction: satisfaction[0] ?? null,
      trends,
      recurring,
      reopenedEvents: reopened,
      reopenedIssueRate: total ? reopenedIssues.length / total : null,
      satisfactionTrends,
      delayed,
    });
  });
  app.use(notFound);
  app.use((error: any, req: Request, res: Response, next: NextFunction) => {
    if (error.status && error.code && !(error.name === "ZodError")) {
      res
        .status(error.status)
        .json({ error: { code: error.code, message: error.message } });
      return;
    }
    errors(error, req, res, next);
  });
  return app;
}

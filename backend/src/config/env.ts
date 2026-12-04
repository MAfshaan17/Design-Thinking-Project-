import "dotenv/config";
import { z } from "zod";
const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGODB_URI: z.string().min(1),
  FRONTEND_URL: z.url().default("http://localhost:3000"),
  SESSION_SECRET: z.string().min(32),
  TRACKING_SECRET: z.string().min(32),
  CONTACT_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_MODEL: z
    .string()
    .regex(/^[a-zA-Z0-9.-]+$/)
    .default("gemini-2.5-flash"),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  SESSION_HOURS: z.coerce.number().min(1).max(24).default(8),
  RATE_LIMIT_MAX: z.coerce.number().min(10).default(120),
  AI_DAILY_LIMIT: z.coerce.number().int().positive().default(100),
  RETENTION_DAYS: z.coerce.number().int().min(30).default(365),
  TRUST_PROXY: z.coerce.number().int().min(0).max(2).default(0),
});
export type Config = z.infer<typeof schema>;
export function readConfig(): Config {
  const result = schema.safeParse(process.env);
  if (!result.success)
    throw new Error(
      "Invalid environment: " +
        result.error.issues
          .map((i) => i.path.join(".") + ": " + i.message)
          .join("; "),
    );
  if (
    result.data.NODE_ENV === "production" &&
    !result.data.FRONTEND_URL.startsWith("https://")
  )
    throw new Error("Production FRONTEND_URL must use HTTPS");
  return result.data;
}

import { z } from "zod";
export const categories = [
  "electrical",
  "water",
  "internet",
  "classroom",
  "cleanliness",
  "washrooms",
  "infrastructure",
  "library",
  "accessibility",
  "other",
] as const;
export const statuses = [
  "Submitted",
  "Under Review",
  "Verified",
  "Assigned",
  "In Progress",
  "Resolution Submitted",
  "Confirmed",
  "Closed",
  "Duplicate",
  "Rejected",
  "Reopened",
] as const;
export const roles = [
  "super_admin",
  "management_admin",
  "maintenance",
] as const;
export const id = z.string().regex(/^[a-f\d]{24}$/i);
export const text = (min = 1, max = 500) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine(
      (v) =>
        ![...v].some(
          (c) => c.charCodeAt(0) < 32 && ![9, 10, 13].includes(c.charCodeAt(0)),
        ),
      "Invalid control characters",
    );
export const locationInput = z
  .object({ locationId: id.optional(), locationText: text(3, 200).optional() })
  .refine(
    (v) => v.locationId || v.locationText,
    "Choose or describe a location",
  );
export const reportSchema = z
  .object({
    title: text(5, 120),
    description: text(10, 3000),
    category: z.enum(categories),
    locationId: id.optional(),
    locationText: text(3, 200).optional(),
    room: text(1, 100).optional(),
    mediaId: id.optional(),
    mediaToken: z.string().min(32).max(128).optional(),
    suggestedPriority: z.enum(["low", "normal", "high", "urgent"]).optional(),
    contact: z
      .object({
        name: text(1, 100).optional(),
        email: z.email().max(254).optional(),
        phone: z
          .string()
          .regex(/^[+\d ()-]{7,25}$/)
          .optional(),
      })
      .optional(),
    privacyAccepted: z.literal(true),
  })
  .refine(
    (v) => v.locationId || v.locationText,
    "Choose or describe a location",
  )
  .refine(
    (v) => !v.room || v.locationId,
    "A room requires a directory location",
  )
  .refine((v) => !v.mediaId || v.mediaToken, "Upload ownership token required");
export const trackingSchema = z.object({
  publicId: z.string().regex(/^CF-[A-F0-9]{12}$/),
  token: z.string().min(40).max(128),
});
export const feedbackSchema = trackingSchema.extend({
  result: z.enum(["fixed", "partial", "persists"]),
  comment: text(0, 1000).optional(),
  rating: z.number().int().min(1).max(5).optional(),
});
export const transitions: Record<string, string[]> = {
  Submitted: ["Under Review", "Rejected", "Duplicate"],
  "Under Review": ["Verified", "Rejected", "Duplicate"],
  Verified: ["Assigned", "Rejected", "Duplicate"],
  Assigned: ["In Progress", "Under Review"],
  "In Progress": ["Resolution Submitted", "Under Review"],
  "Resolution Submitted": ["Confirmed", "Closed", "Reopened"],
  Reopened: ["Under Review", "Assigned"],
  Confirmed: ["Reopened"],
  Closed: ["Reopened"],
  Duplicate: ["Under Review"],
  Rejected: ["Under Review"],
};
export function canTransition(from: string, to: string) {
  return transitions[from]?.includes(to) ?? false;
}

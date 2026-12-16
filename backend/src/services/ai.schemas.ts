import { z } from "zod";
import { categories } from "../validators/contracts.js";
export const aiSchema = z.object({
  suggestedTitle: z.string().trim().min(5).max(120),
  suggestedCategory: z.enum(categories),
  suggestedDescription: z.string().trim().min(10).max(3000),
  visibleObservations: z.array(z.string().max(300)).max(8),
  suggestedPriority: z.enum(["low", "normal", "high", "urgent"]),
  suggestedDepartment: z.string().max(120),
  needsClarification: z.boolean(),
  clarificationQuestion: z.string().max(300),
});

import { Issue } from "../models/index.js";
import { publicIssue } from "./dto.js";
export function similarity(a: string, b: string) {
  const words = (v: string) =>
    new Set(
      v
        .toLowerCase()
        .split(/[^\p{L}\p{M}\p{N}]+/u)
        .filter((w) => w.length > 2),
    );
  const x = words(a),
    y = words(b);
  const intersection = [...x].filter((w) => y.has(w)).length;
  return intersection / Math.max(1, new Set([...x, ...y]).size);
}
export async function similarReports(input: {
  category: string;
  locationId?: string;
  locationText?: string;
  title: string;
  description?: string;
}) {
  const filter: any = {
    publicVisible: true,
    moderation: "approved",
    category: input.category,
    status: { $nin: ["Confirmed", "Closed", "Rejected", "Duplicate"] },
  };
  if (input.locationId) filter.location = input.locationId;
  else if (input.locationText) filter.publicLocation = input.locationText;
  const candidates = await Issue.find(filter)
    .sort({ updatedAt: -1 })
    .limit(50)
    .lean();
  return candidates
    .map((issue) => ({
      issue,
      score: similarity(
        input.title + " " + (input.description ?? ""),
        issue.publicTitle + " " + issue.publicDescription,
      ),
    }))
    .filter((item) => item.score > 0.12)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => publicIssue(item.issue));
}

import { z } from "zod";
import type { Config } from "../config/env.js";
import { AiBudget } from "../models/index.js";
import { fail } from "../utils/http.js";
import { aiSchema } from "./ai.schemas.js";
import { systemPrompt } from "./ai.prompts.js";
import { cleanImage } from "./media.service.js";
export async function analyse(
  buffer: Buffer,
  language: string,
  config: Config,
) {
  if (!config.GEMINI_API_KEY)
    return fail(
      503,
      "AI_UNAVAILABLE",
      "Photo suggestions are unavailable. Please describe the issue yourself.",
    );
  const day = new Date().toISOString().slice(0, 10);
  await AiBudget.updateOne(
    { day },
    { $setOnInsert: { count: 0, expiresAt: new Date(Date.now() + 172800000) } },
    { upsert: true },
  );
  const budget = await AiBudget.findOneAndUpdate(
    { day, count: { $lt: config.AI_DAILY_LIMIT } },
    { $inc: { count: 1 } },
  );
  if (!budget)
    return fail(
      429,
      "AI_LIMIT",
      "Photo suggestions have reached today’s limit. Continue manually.",
    );
  const image = await cleanImage(buffer);
  const schema = z.toJSONSchema(aiSchema);
  delete schema.$schema;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${config.GEMINI_MODEL}:generateContent`,
        {
          method: "POST",
          signal: AbortSignal.timeout(8000),
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [
              {
                parts: [
                  {
                    text: `Language: ${language === "kn" ? "Kannada" : "English"}`,
                  },
                  {
                    inlineData: {
                      mimeType: "image/jpeg",
                      data: image.toString("base64"),
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              responseMimeType: "application/json",
              responseJsonSchema: schema,
              temperature: 0.1,
              maxOutputTokens: 1400,
            },
          }),
        },
      );
      if (!response.ok) {
        if (response.status >= 500 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
        break;
      }
      const data: any = await response.json();
      const raw = data.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text ?? "")
        .join("");
      return {
        ...aiSchema.parse(JSON.parse(raw)),
        suggestedDepartment: "",
        suggestedPriority: "normal" as const,
      };
    } catch {
      break;
    }
  }
  return fail(
    503,
    "AI_UNAVAILABLE",
    "Photo suggestions could not be generated. Continue manually; your report can still be submitted.",
  );
}

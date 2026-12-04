"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { post } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { localizedError } from "@/components/issues/shared";
export function Info({ kind }: { kind: string }) {
  const t = useTranslations(),
    [comment, setComment] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const keys: Record<string, string[]> = {
    privacy: ["privacyTitle", "privacyBody"],
    accessibility: ["accessTitle", "accessBody"],
    guidelines: ["guidelinesTitle", "guidelinesBody"],
    about: ["about", "aboutBody"],
    feedback: ["feedbackTitle", "feedbackHelp"],
  };
  return (
    <div className="page narrow info-page">
      {kind === "how-it-works" ? (
        <>
          <p className="eyebrow">CAMPUSFIX</p>
          <h1>{t("howTitle")}</h1>
          {[1, 2, 3].map((n) => (
            <section className="panel" key={n}>
              <span className="step-number">0{n}</span>
              <h2>{t("how" + n)}</h2>
              <p>{t("how" + n + "Body")}</p>
            </section>
          ))}
        </>
      ) : (
        <>
          <h1>{t(keys[kind][0])}</h1>
          <p>{t(keys[kind][1])}</p>
          {kind === "feedback" && (
            <form
              className="panel"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                try {
                  await post("/feedback", { comment });
                  setMessage(t("feedbackSaved"));
                  setComment("");
                } catch (error) {
                  setMessage(localizedError(error, t));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                {t("feedbackLabel")}
                <textarea
                  required
                  minLength={10}
                  maxLength={1000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={5}
                />
              </label>
              <Button disabled={busy}>{t("sendFeedback")}</Button>
              <p role="status">{message}</p>
            </form>
          )}
        </>
      )}
    </div>
  );
}

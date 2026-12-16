"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { LockKeyhole, CheckCircle2, Clock } from "lucide-react";
import { ApiError, post, API } from "@/lib/api";
import {
  Status,
  ErrorNotice,
  localizedError,
} from "@/components/issues/shared";
import { Button } from "@/components/ui/button";
export function Tracking() {
  const t = useTranslations(),
    locale = useLocale(),
    query = useSearchParams();
  const [reference, setReference] = useState(query.get("ref") ?? ""),
    [token, setToken] = useState(""),
    [data, setData] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [result, setResult] = useState("fixed"),
    [rating, setRating] = useState(""),
    [comment, setComment] = useState("");
  useEffect(() => {
    const privateToken = new URLSearchParams(window.location.hash.slice(1)).get(
      "token",
    );
    if (privateToken) {
      setToken(privateToken);
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }, []);
  function clearReport() {
    setData(null);
    setMessage("");
    setError("");
    setComment("");
    setRating("");
    setResult("fixed");
  }
  async function lookup() {
    const publicId = reference.trim().toUpperCase();
    const secret = token.trim();
    setReference(publicId);
    setToken(secret);
    setBusy(true);
    setError("");
    try {
      setData(
        await post("/tracking/lookup", {
          publicId,
          token: secret,
        }),
      );
    } catch (error) {
      setData(null);
      setError(
        error instanceof ApiError && error.status === 400
          ? t("trackError")
          : localizedError(error, t),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page narrow">
      <div className="page-heading">
        <p className="eyebrow">
          <LockKeyhole size={15} /> {t("privateTracking")}
        </p>
        <h1>{t("trackTitle")}</h1>
        <p>{t("trackHelp")}</p>
      </div>
      <form
        className="panel"
        onSubmit={(e) => {
          e.preventDefault();
          void lookup();
        }}
      >
        <label>
          {t("reference")}
          <input
            value={reference}
            disabled={busy}
            maxLength={15}
            onChange={(e) => {
              clearReport();
              setReference(e.target.value);
            }}
            placeholder="CF-..."
            autoComplete="off"
            required
          />
        </label>
        <label>
          {t("privateToken")}
          <input
            value={token}
            disabled={busy}
            maxLength={128}
            type="password"
            onChange={(e) => {
              clearReport();
              setToken(e.target.value);
            }}
            autoComplete="off"
            required
          />
        </label>
        <Button disabled={busy}>{t(busy ? "loading" : "lookup")}</Button>
      </form>
      {error && <ErrorNotice message={error} />}
      <div aria-live="polite">
        {message && <p className="notice">{message}</p>}
      </div>
      {data && (
        <>
          <section className="panel">
            <div className="row spread">
              <span className="reference">{data.issue.publicId}</span>
              <Status status={data.issue.status} />
            </div>
            <h2>{data.issue.title}</h2>
            <p className="preserve-lines">{data.issue.description}</p>
            <p className="muted">{data.issue.locationText}</p>
            <p className="meta">
              {t("submitted")}{" "}
              {new Date(data.issue.createdAt).toLocaleString(
                locale === "kn" ? "kn-IN" : "en-IN",
              )}
            </p>
            {data.issue.department?.name && <p>{data.issue.department.name}</p>}
            {data.issue.closureType && (
              <div className="notice">
                {t(
                  data.issue.closureType === "reporter_confirmed"
                    ? "reporterConfirmed"
                    : "adminClosed",
                )}
              </div>
            )}
            <p className="notice">
              {t(
                data.issue.status === "Resolution Submitted"
                  ? "repairPending"
                  : ["Confirmed", "Closed", "Duplicate", "Rejected"].includes(
                        data.issue.status,
                      )
                    ? "nextDone"
                    : ["Assigned", "In Progress"].includes(data.issue.status)
                      ? "nextWork"
                      : "nextReview",
              )}
            </p>
            <h3>{t("timeline")}</h3>
            <ol className="timeline">
              {data.history.map((item: any) => (
                <li key={item._id}>
                  <span className="timeline-dot">
                    {item.to === "Confirmed" ? (
                      <CheckCircle2 size={18} />
                    ) : (
                      <Clock size={16} />
                    )}
                  </span>
                  <div>
                    <strong>{t("status." + item.to)}</strong>
                    <p>
                      {item.note === "Report received."
                        ? t("reportReceived")
                        : item.note}
                    </p>
                    <time>
                      {new Date(item.at).toLocaleString(
                        locale === "kn" ? "kn-IN" : "en-IN",
                      )}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {data.issue.resolution?.description && (
            <section className="panel">
              <h2>{t("resolution")}</h2>
              <p>{data.issue.resolution.description}</p>
              <div className="evidence-grid">
                {[
                  ["before", data.issue.mediaId],
                  ["after", data.issue.resolution.mediaId],
                ].map(
                  ([label, id]) =>
                    id && (
                      <PrivatePhoto
                        key={id}
                        label={t(label)}
                        mediaId={id}
                        reference={reference}
                        token={token}
                      />
                    ),
                )}
              </div>
              {data.issue.status === "Resolution Submitted" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setBusy(true);
                    setError("");
                    try {
                      await post("/tracking/feedback", {
                        publicId: reference,
                        token,
                        result,
                        comment,
                        rating: rating ? Number(rating) : undefined,
                      });
                      setMessage(t("feedbackSaved"));
                      await lookup();
                    } catch (error) {
                      setError(localizedError(error, t));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  <fieldset>
                    <legend>{t("sendFeedback")}</legend>
                    {[
                      ["fixed", "fixed"],
                      ["partial", "partial"],
                      ["persists", "notFixed"],
                    ].map(([value, key]) => (
                      <label className="checkbox-label" key={value}>
                        <input
                          type="radio"
                          name="result"
                          value={value}
                          checked={result === value}
                          onChange={() => setResult(value)}
                        />
                        {t(key)}
                      </label>
                    ))}
                  </fieldset>
                  <label>
                    {t("comment")}
                    <textarea
                      maxLength={1000}
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                    />
                  </label>
                  <label>
                    {t("rating")}
                    <select
                      value={rating}
                      onChange={(e) => setRating(e.target.value)}
                    >
                      <option value="">{t("noRating")}</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>
                          {n} / 5
                        </option>
                      ))}
                    </select>
                  </label>
                  <Button disabled={busy}>{t("sendFeedback")}</Button>
                </form>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
function PrivatePhoto({
  label,
  mediaId,
  reference,
  token,
}: {
  label: string;
  mediaId: string;
  reference: string;
  token: string;
}) {
  const t = useTranslations(),
    [url, setUrl] = useState(""),
    [error, setError] = useState(false);
  useEffect(() => {
    let objectUrl = "",
      active = true;
    fetch(API + "/tracking/photo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ publicId: reference, token, mediaId }),
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        objectUrl = URL.createObjectURL(await res.blob());
        if (active) setUrl(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mediaId, reference, token]);
  return (
    <figure className="private-evidence">
      <figcaption>{label}</figcaption>
      {url ? (
        <img src={url} alt={label} />
      ) : (
        <p>{t(error ? "loadError" : "loading")}</p>
      )}
    </figure>
  );
}

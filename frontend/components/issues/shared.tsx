"use client";
import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { MapPin, Users, RefreshCw } from "lucide-react";
import { api, API, post, browserToken, ApiError } from "@/lib/api";
import type { Issue } from "@/lib/types";
import { Button } from "@/components/ui/button";
export function useData<T = any>(path: string) {
  const [data, setData] = useState<T | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const reload = useCallback(() => {
    setLoading(true);
    setError("");
    return api<T>(path)
      .then(setData)
      .catch((error) => setError(error.message))
      .finally(() => setLoading(false));
  }, [path]);
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError("");
    api<T>(path)
      .then((value) => {
        if (live) setData(value);
      })
      .catch((error) => {
        if (live) setError(error.message);
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [path]);
  return { data, error, loading, reload };
}
export function Status({ status }: { status: string }) {
  const t = useTranslations();
  return (
    <span
      className={"status status-" + status.toLowerCase().replaceAll(" ", "-")}
    >
      {t("status." + status)}
    </span>
  );
}
export function ErrorNotice({
  message,
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  const t = useTranslations();
  return (
    <div className="notice error" role="alert">
      <span>{message ?? t("loadError")}</span>
      {onRetry && (
        <Button variant="ghost" onClick={onRetry}>
          <RefreshCw size={16} />
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
export function localizedError(
  error: unknown,
  t: ReturnType<typeof useTranslations>,
) {
  if (error instanceof ApiError) {
    if (error.code === "NETWORK") return t("networkError");
    if (["AI_UNAVAILABLE", "AI_LIMIT"].includes(error.code))
      return t("aiUnavailable");
    if (error.code === "MEDIA_UNAVAILABLE") return t("storageUnavailable");
    if (error.code === "INVALID_IMAGE") return t("photoError");
    if (error.code === "TRACKING_NOT_FOUND") return t("trackError");
    if (error.code === "RATE_LIMIT" || error.status === 429)
      return t("rateError");
    if (error.status === 409) return t("conflictError");
    if (error.status >= 500) return t("serviceError");
    if (error.code.startsWith("MEDIA_") || error.code === "UPLOAD_INVALID")
      return t("photoError");
  }
  return t("requiredError");
}
export function IssueCard({ issue }: { issue: Issue }) {
  const t = useTranslations(),
    locale = useLocale();
  const [count, setCount] = useState(issue.supportCount),
    [supported, setSupported] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function support() {
    setBusy(true);
    try {
      const data = await post(
        "/issues/" + issue.publicId + "/support",
        {},
        { "X-Browser-Token": browserToken() },
      );
      setCount(data.supportCount);
      setSupported(true);
    } catch (error) {
      setError(localizedError(error, t));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="issue-card">
      {issue.hasPhoto && (
        <img
          className="issue-photo"
          loading="lazy"
          src={API + "/issues/" + issue.publicId + "/photo"}
          alt={issue.title}
        />
      )}
      <div className="issue-content">
        <div className="row spread">
          <span className="meta">{t("categories." + issue.category)}</span>
          <Status status={issue.status} />
        </div>
        <h3>
          <Link href={"/" + locale + "/explore/" + issue.publicId}>
            {issue.title}
          </Link>
        </h3>
        <p className="location-line">
          <MapPin size={15} />
          {typeof issue.location === "string"
            ? issue.location
            : issue.locationText}
        </p>
        <p className="meta">
          {t("updated")}{" "}
          {new Date(issue.updatedAt).toLocaleDateString(
            locale === "kn" ? "kn-IN" : "en-IN",
            { day: "numeric", month: "short" },
          )}
        </p>
        <div className="card-bottom">
          <span className="support-count">
            <Users size={16} />
            {count} <span className="sr-only">{t("supportCount")}</span>
          </span>
          <button
            className="text-button"
            onClick={support}
            disabled={busy || supported}
          >
            {supported ? t("supported") : t("support")}
          </button>
        </div>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
      </div>
    </article>
  );
}

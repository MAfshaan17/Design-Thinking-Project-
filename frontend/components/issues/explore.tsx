"use client";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import {
  useData,
  IssueCard,
  ErrorNotice,
  Status,
  localizedError,
} from "./shared";
import { Button } from "@/components/ui/button";
import {
  categoryIds,
  statusIds,
  type Issue,
  type Location,
  locationName,
} from "@/lib/types";
import { API, post, browserToken } from "@/lib/api";
export function Explore() {
  const t = useTranslations(),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [category, setCategory] = useState(""),
    [status, setStatus] = useState(""),
    [location, setLocation] = useState(""),
    [sort, setSort] = useState("latest"),
    [page, setPage] = useState(1);
  const locations = useData<{ items: Location[] }>("/locations");
  const params = new URLSearchParams({
    q: query,
    category,
    status,
    location,
    sort,
    page: String(page),
  });
  const result = useData("/issues?" + params);
  useEffect(() => {
    if (
      !result.loading &&
      !result.error &&
      result.data &&
      page > Math.max(1, result.data.pages)
    )
      setPage(Math.max(1, result.data.pages));
  }, [result.loading, result.error, result.data, page]);
  function change(setter: (value: string) => void, value: string) {
    setter(value);
    setPage(1);
  }
  return (
    <div className="page">
      <div className="page-heading">
        <p className="eyebrow">CAMPUS PULSE</p>
        <h1>{t("pulseTitle")}</h1>
        <p>{t("pulseHelp")}</p>
      </div>
      <form
        className="search-row"
        onSubmit={(e) => {
          e.preventDefault();
          change(setQuery, search.trim());
        }}
      >
        <label className="grow">
          <span className="sr-only">{t("search")}</span>
          <input
            type="search"
            maxLength={100}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("searchPlaceholder")}
          />
        </label>
        <Button type="submit">{t("search")}</Button>
      </form>
      <div className="filter-row">
        <label>
          {t("category")}
          <select
            value={category}
            onChange={(e) => change(setCategory, e.target.value)}
          >
            <option value="">{t("allCategories")}</option>
            {categoryIds.map((v) => (
              <option key={v} value={v}>
                {t("categories." + v)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("allStatuses")}
          <select
            value={status}
            onChange={(e) => change(setStatus, e.target.value)}
          >
            <option value="">{t("allStatuses")}</option>
            {statusIds.map((v) => (
              <option key={v} value={v}>
                {t("status." + v)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("location")}
          <select
            value={location}
            onChange={(e) => change(setLocation, e.target.value)}
          >
            <option value="">{t("allLocations")}</option>
            {locations.data?.items.map((v) => (
              <option key={v._id} value={v._id}>
                {locationName(v, locations.data!.items)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("sort")}
          <select
            value={sort}
            onChange={(e) => change(setSort, e.target.value)}
          >
            <option value="latest">{t("latest")}</option>
            <option value="support">{t("mostSupported")}</option>
          </select>
        </label>
      </div>
      <Button
        variant="ghost"
        disabled={
          !(
            search ||
            query ||
            category ||
            status ||
            location ||
            page !== 1 ||
            sort !== "latest"
          )
        }
        onClick={() => {
          setSearch("");
          setQuery("");
          setCategory("");
          setLocation("");
          setStatus("");
          setSort("latest");
          setPage(1);
        }}
      >
        {t("resetFilters")}
      </Button>
      {result.loading ? (
        <div className="skeleton" aria-label={t("loading")} />
      ) : result.error ? (
        <ErrorNotice onRetry={result.reload} />
      ) : result.data.items.length ? (
        <div className="issue-grid">
          {result.data.items.map((issue: Issue) => (
            <IssueCard key={issue.publicId} issue={issue} />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <h2>{t("empty")}</h2>
          <p>{t("emptyHelp")}</p>
        </div>
      )}
      <div className="pagination">
        <Button
          variant="outline"
          disabled={result.loading || page === 1}
          onClick={() => setPage(page - 1)}
        >
          {t("previous")}
        </Button>
        <span aria-live="polite">
          {page} / {Math.max(1, result.data?.pages ?? 1)}
        </span>
        <Button
          variant="outline"
          disabled={result.loading || page >= (result.data?.pages ?? 1)}
          onClick={() => setPage(page + 1)}
        >
          {t("nextPage")}
        </Button>
      </div>
    </div>
  );
}
export function IssueDetail({ publicId }: { publicId: string }) {
  const t = useTranslations(),
    result = useData("/issues/" + publicId),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  if (result.error)
    return (
      <div className="page narrow">
        <ErrorNotice onRetry={result.reload} />
      </div>
    );
  if (!result.data) return <div className="page narrow">{t("loading")}</div>;
  const issue: Issue = result.data.issue;
  return (
    <div className="page narrow">
      <Status status={issue.status} />
      <h1>{issue.title}</h1>
      <p className="muted">{issue.location}</p>
      {issue.hasPhoto && (
        <img
          className="detail-photo"
          src={API + "/issues/" + publicId + "/photo"}
          alt={issue.title}
        />
      )}
      <p className="preserve-lines">{issue.description}</p>
      <IssueCard issue={issue} />
      <div className="panel">
        <h2>{t("persists")}</h2>
        <Button
          disabled={busy}
          variant="outline"
          onClick={async () => {
            setBusy(true);
            try {
              await post(
                "/issues/" + publicId + "/persists",
                {},
                { "X-Browser-Token": browserToken() },
              );
              setMessage(t("sentReview"));
            } catch (error) {
              setMessage(localizedError(error, t));
            } finally {
              setBusy(false);
            }
          }}
        >
          {t("persists")}
        </Button>
        {message && <p role="status">{message}</p>}
      </div>
    </div>
  );
}

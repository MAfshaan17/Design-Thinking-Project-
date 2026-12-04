"use client";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  Camera,
  ShieldCheck,
  Zap,
  Droplets,
  Wifi,
  Monitor,
  Brush,
  Bath,
  Building2,
  BookOpen,
  Accessibility,
  Ellipsis,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useData, ErrorNotice, IssueCard } from "@/components/issues/shared";
import { categoryIds, type Issue } from "@/lib/types";
const icons = [
  Zap,
  Droplets,
  Wifi,
  Monitor,
  Brush,
  Bath,
  Building2,
  BookOpen,
  Accessibility,
  Ellipsis,
];
export function HomePage() {
  const t = useTranslations(),
    locale = useLocale();
  const pulse = useData("/issues"),
    stats = useData("/stats/public");
  return (
    <div className="page home-page">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <span />
            {t("eyebrow")}
          </p>
          <h1>{t("headline")}</h1>
          <p className="hero-intro">{t("intro")}</p>
          <div className="hero-actions">
            <Button asChild>
              <Link href={"/" + locale + "/report"}>
                <Camera size={20} />
                {t("snap")}
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={"/" + locale + "/track"}>{t("trackAction")}</Link>
            </Button>
          </div>
          <p className="reassurance">
            <ShieldCheck size={17} />
            {t("anonymous")}
          </p>
        </div>
        <aside className="report-guide" aria-label={t("how")}>
          <h2>{t("how")}</h2>
          {[1, 2, 3].map((n) => (
            <div className="report-guide-step" key={n}>
              <span>{n}</span>
              <div>
                <h3>{t("how" + n)}</h3>
                <p>{t("how" + n + "Body")}</p>
              </div>
            </div>
          ))}
        </aside>
      </section>
      <section className="categories-section">
        <div className="section-heading">
          <div>
            <h2>{t("categoriesTitle")}</h2>
            <p>{t("categoriesHelp")}</p>
          </div>
        </div>
        <div className="category-grid">
          {categoryIds.map((category, i) => {
            const Icon = icons[i];
            return (
              <Link
                className="category-tile"
                key={category}
                href={"/" + locale + "/report?category=" + category}
              >
                <Icon size={23} strokeWidth={1.6} />
                <span>{t("categories." + category)}</span>
              </Link>
            );
          })}
        </div>
      </section>
      <section className="pulse-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">CAMPUS PULSE</p>
            <h2>{t("pulseTitle")}</h2>
            <p>{t("pulseHelp")}</p>
          </div>
          <Link className="text-link" href={"/" + locale + "/explore"}>
            {t("viewAll")}
          </Link>
        </div>
        {pulse.loading ? (
          <div className="skeleton" aria-label={t("loading")} />
        ) : pulse.error ? (
          <ErrorNotice onRetry={pulse.reload} />
        ) : pulse.data?.items.length ? (
          <div className="issue-grid">
            {pulse.data.items.slice(0, 3).map((issue: Issue) => (
              <IssueCard key={issue.publicId} issue={issue} />
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon">
              <Building2 size={30} strokeWidth={1.4} />
            </div>
            <h3>{t("empty")}</h3>
            <p>{t("emptyHelp")}</p>
            <Link className="text-link" href={"/" + locale + "/report"}>
              {t("report")}
            </Link>
          </div>
        )}
        {stats.data?.total > 0 && (
          <div className="stats-row">
            {[
              ["total", "published"],
              ["active", "active"],
              ["confirmed", "confirmed"],
            ].map(([key, label]) => (
              <div key={key}>
                <strong>{stats.data[key]}</strong>
                <span>{t(label)}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

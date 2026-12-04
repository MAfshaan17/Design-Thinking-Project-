"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useEffect } from "react";
import {
  Wrench,
  Home,
  LayoutGrid,
  Plus,
  Search,
  Languages,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
export function PublicShell({ children }: { children: React.ReactNode }) {
  const t = useTranslations(),
    locale = useLocale(),
    path = usePathname(),
    router = useRouter();
  useEffect(() => {
    document.documentElement.lang = locale;
    const preference = localStorage.getItem("campusfix-language");
    if (path === "/en" && preference === "kn") router.replace("/kn");
  }, [locale, path, router]);
  function switchLanguage() {
    const next = locale === "en" ? "kn" : "en";
    localStorage.setItem("campusfix-language", next);
    router.push(
      path.replace(/^\/(en|kn)/, "/" + next) +
        window.location.search +
        window.location.hash,
    );
  }
  const links = [
    ["home", "", Home],
    ["explore", "/explore", LayoutGrid],
    ["track", "/track", Search],
    ["how", "/how-it-works", ShieldCheck],
  ] as const;
  return (
    <>
      <a className="skip-link" href="#main">
        {t("skip")}
      </a>
      <header className="site-header">
        <div className="header-inner">
          <Link href={"/" + locale} className="brand">
            <span className="brand-mark">
              <Wrench size={23} />
            </span>
            <span>
              Campus<span className="brand-green">Fix</span>
              <small>{t("tagline")}</small>
            </span>
          </Link>
          <nav aria-label="Main" className="desktop-nav">
            {links.map(([key, href]) => (
              <Link
                key={key}
                className={path === "/" + locale + href ? "active-link" : ""}
                href={"/" + locale + href}
              >
                {t(key)}
              </Link>
            ))}
          </nav>
          <div className="header-actions">
            <button
              className="language-button"
              onClick={switchLanguage}
              aria-label={
                locale === "en" ? "Switch to Kannada" : "Switch to English"
              }
            >
              <Languages size={17} />
              {t("language")}
            </button>
            <Button asChild>
              <Link href={"/" + locale + "/report"}>{t("report")}</Link>
            </Button>
          </div>
        </div>
      </header>
      <div className="institution-bar">{t("institution")}</div>
      <main id="main">{children}</main>
      <footer className="site-footer">
        <div>
          <Link className="footer-brand" href={"/" + locale}>
            CampusFix<span className="brand-green">.</span>
          </Link>
          <p>{t("tagline")}</p>
          <small>{t("independent")}</small>
        </div>
        <nav aria-label="Footer">
          {[
            ["about", "about"],
            ["how", "how-it-works"],
            ["privacy", "privacy"],
            ["accessibilityPage", "accessibility"],
            ["feedback", "feedback"],
            ["guidelines", "guidelines"],
          ].map(([label, url]) => (
            <Link key={url} href={"/" + locale + "/" + url}>
              {t(label)}
            </Link>
          ))}
          <Link href="/admin/login">{t("staff")}</Link>
        </nav>
      </footer>
      <nav className="mobile-nav" aria-label="Mobile">
        {[
          ["home", "", Home],
          ["explore", "/explore", LayoutGrid],
          ["report", "/report", Plus],
          ["track", "/track", Search],
        ].map(([key, href, Icon]: any) => (
          <Link
            key={key}
            href={"/" + locale + href}
            className={
              (path === "/" + locale + href ? "active " : "") +
              (key === "report" ? "report-nav" : "")
            }
          >
            <Icon size={21} />
            <span>{t(key)}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}

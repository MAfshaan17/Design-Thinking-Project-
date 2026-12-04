"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Camera,
  ImagePlus,
  ShieldCheck,
  Check,
  Copy,
  MapPin,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, post, upload, compressImage, randomToken } from "@/lib/api";
import {
  categoryIds,
  locationName,
  type Location,
  type Issue,
} from "@/lib/types";
import {
  useData,
  ErrorNotice,
  IssueCard,
  localizedError,
} from "@/components/issues/shared";
const schema = z
  .object({
    title: z.string().trim().min(5).max(120),
    description: z.string().trim().min(10).max(3000),
    category: z.enum([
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
    ]),
    locationId: z.string(),
    locationText: z.string().max(200),
    suggestedPriority: z.enum(["low", "normal", "high", "urgent"]),
    name: z.string().max(100),
    email: z.union([z.literal(""), z.email()]),
    phone: z.union([z.literal(""), z.string().regex(/^[+\d ()-]{7,25}$/)]),
  })
  .refine((v) => v.locationId || v.locationText.trim().length >= 3, {
    path: ["locationText"],
    message: "Location required",
  });
type Values = z.infer<typeof schema>;
export function ReportFlow() {
  const t = useTranslations(),
    locale = useLocale(),
    query = useSearchParams();
  const locations = useData<{ items: Location[] }>("/locations"),
    capabilities = useData("/capabilities");
  const [step, setStep] = useState(0),
    [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState(""),
    [consent, setConsent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState<number | null>(null),
    [suggestions, setSuggestions] = useState<any>(null),
    [department, setDepartment] = useState(""),
    [search, setSearch] = useState(""),
    [similar, setSimilar] = useState<Issue[]>([]),
    [privacy, setPrivacy] = useState(false),
    [success, setSuccess] = useState<{
      publicId: string;
      token: string;
    } | null>(null),
    [copied, setCopied] = useState(false);
  const key = useRef(""),
    inFlight = useRef(false),
    uploaded = useRef<{ mediaId: string; mediaToken: string } | null>(null),
    heading = useRef<HTMLHeadingElement>(null);
  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: "",
      description: "",
      category: categoryIds.includes(query.get("category") ?? "")
        ? (query.get("category") as Values["category"])
        : "other",
      locationId: "",
      locationText: "",
      suggestedPriority: "normal",
      name: "",
      email: "",
      phone: "",
    },
  });
  const values = watch();
  useEffect(() => {
    const selected = query.get("location");
    if (selected && locations.data?.items.some((item) => item._id === selected))
      setValue("locationId", selected);
  }, [query, locations.data, setValue]);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  async function choose(input: File | undefined) {
    if (!input) return;
    setError("");
    try {
      setFile(await compressImage(input));
      uploaded.current = null;
      setSuggestions(null);
    } catch (error) {
      setError(localizedError(error, t));
    }
  }
  async function getSuggestions() {
    if (!file || !consent) return;
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.append("photo", file);
      body.append("consent", "true");
      body.append("locale", locale);
      const { suggestions: s } = await api("/reports/analyse", {
        method: "POST",
        body,
      });
      setSuggestions(s);
      setValue("title", s.suggestedTitle);
      setValue("description", s.suggestedDescription);
      setValue("category", s.suggestedCategory);
      setValue("suggestedPriority", s.suggestedPriority);
      setDepartment(s.suggestedDepartment);
      setStep(1);
    } catch {
      setError(t("aiUnavailable"));
    } finally {
      setBusy(false);
    }
  }
  async function review(data: Values) {
    setBusy(true);
    setError("");
    try {
      const result = await post("/reports/similar", {
        title: data.title,
        description: data.description,
        category: data.category,
        locationId: data.locationId || undefined,
        locationText: data.locationId ? undefined : data.locationText,
      });
      setSimilar(result.items);
      setStep(2);
    } catch (error) {
      setError(localizedError(error, t));
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (!privacy) {
      setError(t("privacyError"));
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      if (file && !uploaded.current) {
        setProgress(0);
        uploaded.current = await upload("/media", file, setProgress);
        setProgress(null);
      }
      key.current ||= randomToken();
      const contact = Object.fromEntries(
        ["name", "email", "phone"]
          .map((k) => [k, values[k as keyof Values]])
          .filter(([, value]) => value),
      );
      const result = await post(
        "/reports",
        {
          title: values.title,
          description: values.description,
          category: values.category,
          locationId: values.locationId || undefined,
          locationText: values.locationId ? undefined : values.locationText,
          suggestedPriority: values.suggestedPriority,
          ...(uploaded.current ?? {}),
          contact: Object.keys(contact).length ? contact : undefined,
          privacyAccepted: true,
        },
        { "Idempotency-Key": key.current },
      );
      setSuccess(result);
      sessionStorage.removeItem("campusfix-draft");
    } catch (error) {
      setError(localizedError(error, t));
    } finally {
      setBusy(false);
      inFlight.current = false;
      setProgress(null);
    }
  }
  const tracking = success
    ? `/${locale}/track?ref=${success.publicId}#token=${success.token}`
    : "";
  if (success)
    return (
      <div className="page narrow">
        <section className="success-panel">
          <div className="success-icon">
            <Check size={32} />
          </div>
          <h1>{t("success")}</h1>
          <p>{t("reference")}</p>
          <strong className="reference">{success.publicId}</strong>
          <h2>{t("saveLink")}</h2>
          <p>{t("tokenWarning")}</p>
          <div className="notice">{t("anonymous")}</div>
          <div className="stack">
            <Button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(
                    window.location.origin + tracking,
                  );
                  setCopied(true);
                } catch {
                  setError(t("loadError"));
                }
              }}
            >
              <Copy size={18} />
              {copied ? t("copied") : t("copy")}
            </Button>
            <Button asChild variant="outline">
              <Link href={tracking}>{t("openTrack")}</Link>
            </Button>
            <input
              readOnly
              aria-label={t("saveLink")}
              value={
                typeof window !== "undefined"
                  ? window.location.origin + tracking
                  : tracking
              }
              onFocus={(e) => e.target.select()}
            />
          </div>
          {error && <ErrorNotice message={error} />}
        </section>
      </div>
    );
  return (
    <div className="page report-page">
      <div className="page-heading">
        <p className="eyebrow">SNAP & REPORT</p>
        <h1>{t("reportTitle")}</h1>
        <p>{t("reportHelp")}</p>
      </div>
      <ol className="stepper" aria-label={t("report")}>
        {["stepPhoto", "stepDetails", "stepReview"].map((key, i) => (
          <li
            key={key}
            aria-current={step === i ? "step" : undefined}
            className={step >= i ? "current" : ""}
          >
            <span>{step > i ? <Check size={15} /> : i + 1}</span>
            {t(key)}
          </li>
        ))}
      </ol>
      <div className="report-layout">
        <section className="form-panel">
          <h2 ref={heading} tabIndex={-1}>
            {t(
              step === 0
                ? "photoTitle"
                : step === 1
                  ? "stepDetails"
                  : "reviewTitle",
            )}
          </h2>
          {error && <ErrorNotice message={error} />}
          <div aria-live="polite">
            {busy && (
              <p className="meta">
                {progress !== null
                  ? `${t("uploading")}: ${progress}%`
                  : t(
                      step === 0
                        ? "analysing"
                        : step === 2
                          ? "submitting"
                          : "loading",
                    )}
              </p>
            )}
          </div>
          {step === 0 ? (
            <>
              <p className="muted">{t("photoHelp")}</p>
              <div className={"photo-zone " + (preview ? "has-photo" : "")}>
                {preview ? (
                  <img src={preview} alt={t("photoAlt")} />
                ) : (
                  <>
                    <div className="camera-icon">
                      <Camera size={38} strokeWidth={1.4} />
                    </div>
                    <p>{t("reportHelp")}</p>
                  </>
                )}
              </div>
              <div className="photo-actions">
                <label className="button primary file-button">
                  <Camera size={18} />
                  {t("camera")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={(e) => void choose(e.target.files?.[0])}
                  />
                </label>
                <label className="button outline file-button">
                  <ImagePlus size={18} />
                  {t(preview ? "replace" : "upload")}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void choose(e.target.files?.[0])}
                  />
                </label>
              </div>
              {preview && (
                <button
                  className="text-button"
                  onClick={() => {
                    setFile(null);
                    uploaded.current = null;
                  }}
                >
                  {t("remove")}
                </button>
              )}
              {preview && (
                <div className="ai-panel">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    {t("aiConsent")}
                  </label>
                  <p className="meta">{t("aiHelp")}</p>
                  <Button
                    variant="outline"
                    disabled={
                      !consent || busy || capabilities.data?.ai === false
                    }
                    onClick={getSuggestions}
                  >
                    {t("analyse")}
                  </Button>
                  {capabilities.data?.ai === false && (
                    <p className="meta">{t("aiUnavailable")}</p>
                  )}
                </div>
              )}
              {capabilities.data?.media === false && (
                <p className="notice">{t("storageUnavailable")}</p>
              )}
              <div className="form-actions">
                <Button
                  disabled={busy}
                  onClick={() => {
                    setError("");
                    setStep(1);
                  }}
                >
                  {t(preview ? "next" : "noPhoto")}
                </Button>
              </div>
            </>
          ) : step === 1 ? (
            <form
              onSubmit={handleSubmit(review, () =>
                setError(t("requiredError")),
              )}
              noValidate
            >
              {suggestions && (
                <div className="notice">
                  <p>{t("aiReview")}</p>
                  <label>
                    {t("observations")}
                    <textarea
                      value={suggestions.visibleObservations.join("\n")}
                      onChange={(e) =>
                        setSuggestions({
                          ...suggestions,
                          visibleObservations: e.target.value.split("\n"),
                        })
                      }
                    />
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={suggestions.needsClarification}
                      onChange={(e) =>
                        setSuggestions({
                          ...suggestions,
                          needsClarification: e.target.checked,
                        })
                      }
                    />
                    {t("clarification")}
                  </label>
                  {suggestions.needsClarification && (
                    <label>
                      {t("clarification")}
                      <input
                        value={suggestions.clarificationQuestion}
                        onChange={(e) =>
                          setSuggestions({
                            ...suggestions,
                            clarificationQuestion: e.target.value,
                          })
                        }
                      />
                    </label>
                  )}
                  <label>
                    {t("departmentSuggestion")}
                    <input
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                    />
                  </label>
                </div>
              )}
              <label>
                {t("title")}
                <input
                  {...register("title")}
                  placeholder={t("titlePlaceholder")}
                  aria-invalid={!!errors.title}
                  maxLength={120}
                />
                {errors.title && (
                  <span className="error-text">{t("requiredError")}</span>
                )}
              </label>
              <label>
                {t("category")}
                <select {...register("category")}>
                  {categoryIds.map((id) => (
                    <option key={id} value={id}>
                      {t("categories." + id)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("description")}
                <textarea
                  {...register("description")}
                  rows={4}
                  placeholder={t("descriptionPlaceholder")}
                  aria-invalid={!!errors.description}
                />
                {errors.description && (
                  <span className="error-text">{t("requiredError")}</span>
                )}
              </label>
              {suggestions && (
                <label>
                  {t("priority")}
                  <select {...register("suggestedPriority")}>
                    {["low", "normal", "high", "urgent"].map((v) => (
                      <option key={v} value={v}>
                        {t(v)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="location-section">
                <h3>
                  <MapPin size={19} />
                  {t("location")}
                </h3>
                <p className="meta">{t("institution")}</p>
                {locations.data?.items.length ? (
                  <>
                    <label>
                      {t("locationSearch")}
                      <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </label>
                    <label>
                      {t("chooseLocation")}
                      <select {...register("locationId")}>
                        <option value="">{t("otherLocation")}</option>
                        {locations.data.items
                          .filter((item) =>
                            locationName(item, locations.data!.items)
                              .toLowerCase()
                              .includes(search.toLowerCase()),
                          )
                          .map((item) => (
                            <option key={item._id} value={item._id}>
                              {locationName(item, locations.data!.items)}
                            </option>
                          ))}
                      </select>
                    </label>
                  </>
                ) : (
                  <p className="notice">{t("directoryEmpty")}</p>
                )}
                {!values.locationId && (
                  <label>
                    {t("locationDetail")}
                    <input
                      {...register("locationText")}
                      placeholder={t("locationPlaceholder")}
                      aria-invalid={!!errors.locationText}
                    />
                    {errors.locationText && (
                      <span className="error-text">{t("requiredError")}</span>
                    )}
                  </label>
                )}
              </div>
              <div className="form-actions">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setStep(0)}
                >
                  {t("back")}
                </Button>
                <Button type="submit" disabled={busy}>
                  {t("next")}
                </Button>
              </div>
            </form>
          ) : (
            <>
              <div className="review-summary">
                {preview && <img src={preview} alt={t("photoAlt")} />}
                <div>
                  <span className="meta">
                    {t("categories." + values.category)}
                  </span>
                  <h3>{values.title}</h3>
                  <p>{values.description}</p>
                  <p className="location-line">
                    <MapPin size={17} />
                    {values.locationId
                      ? locationName(
                          locations.data!.items.find(
                            (v) => v._id === values.locationId,
                          )!,
                          locations.data!.items,
                        )
                      : values.locationText}
                  </p>
                </div>
              </div>
              {similar.length > 0 && (
                <div className="similar-panel">
                  <h3>{t("similar")}</h3>
                  <p>{t("similarHelp")}</p>
                  {similar.map((issue) => (
                    <IssueCard key={issue.publicId} issue={issue} />
                  ))}
                  <button
                    className="text-button"
                    onClick={() => setSimilar([])}
                  >
                    {t("different")}
                  </button>
                </div>
              )}
              <details className="contact-details">
                <summary>{t("contactTitle")}</summary>
                <p className="meta">{t("contactHelp")}</p>
                {(["name", "email", "phone"] as const).map((key) => (
                  <label key={key}>
                    {t(key)}
                    <input
                      {...register(key)}
                      type={
                        key === "email"
                          ? "email"
                          : key === "phone"
                            ? "tel"
                            : "text"
                      }
                      autoComplete={key === "phone" ? "tel" : key}
                    />
                  </label>
                ))}
              </details>
              <p className="privacy-copy">
                {t("privacyNotice")}{" "}
                <Link href={"/" + locale + "/privacy"}>{t("privacy")}</Link>
              </p>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={privacy}
                  onChange={(e) => setPrivacy(e.target.checked)}
                />
                {t("privacyAccept")}
              </label>
              <div className="form-actions">
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    key.current = "";
                    setStep(1);
                  }}
                >
                  {t("back")}
                </Button>
                <Button
                  disabled={busy}
                  onClick={handleSubmit(submit, () =>
                    setError(t("requiredError")),
                  )}
                >
                  {t(busy ? "submitting" : "submit")}
                </Button>
              </div>
            </>
          )}
        </section>
        <aside className="report-aside">
          <ShieldCheck size={27} />
          <h3>{t("anonymous")}</h3>
          <p>{t("privacyNotice")}</p>
          <div className="aside-divider" />
          <h3>{t("how3")}</h3>
          <p>{t("how3Body")}</p>
          <Link href={"/" + locale + "/guidelines"}>{t("guidelines")}</Link>
        </aside>
      </div>
    </div>
  );
}

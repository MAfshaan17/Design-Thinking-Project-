"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { VoiceInput } from "./voice-input";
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
    locationText: z.string().trim().max(200),
    room: z.string().trim().max(100),
    suggestedPriority: z.enum(["low", "normal", "high", "urgent"]),
    name: z.string().trim().max(100),
    email: z.union([z.literal(""), z.email().max(254)]),
    phone: z.union([z.literal(""), z.string().regex(/^[+\d ()-]{7,25}$/)]),
  })
  .refine((v) => v.locationId || v.locationText.trim().length >= 3, {
    path: ["locationText"],
    message: "Location required",
  });
type Values = z.infer<typeof schema>;
const suggestionsSchema = z.object({
  suggestedTitle: z.string().trim().min(5).max(120),
  suggestedDescription: z.string().trim().min(10).max(3000),
  suggestedCategory: schema.shape.category,
  suggestedPriority: schema.shape.suggestedPriority,
  suggestedDepartment: z.string().max(120),
  visibleObservations: z.array(z.string().max(300)).max(8),
  needsClarification: z.boolean(),
  clarificationQuestion: z.string().max(300),
});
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
    [speaking, setSpeaking] = useState(false),
    [preparing, setPreparing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [progress, setProgress] = useState<number | null>(null),
    [suggestions, setSuggestions] = useState<z.infer<
      typeof suggestionsSchema
    > | null>(null),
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
    getValues,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<Values>({
    resolver: (values, context, options) =>
      zodResolver(schema)(
        step === 1 ? { ...values, name: "", phone: "", email: "" } : values,
        context,
        options,
      ),
    defaultValues: {
      title: "",
      description: "",
      category: categoryIds.includes(query.get("category") ?? "")
        ? (query.get("category") as Values["category"])
        : "other",
      locationId: "",
      locationText: "",
      room: "",
      suggestedPriority: "normal",
      name: "",
      email: "",
      phone: "",
    },
  });
  const values = watch();
  const places = locations.data?.items ?? [];
  const selectedPlace = places.find((place) => place._id === values.locationId);
  const selectedName = selectedPlace ? locationName(selectedPlace, places) : "";
  const roomLimit = Math.max(0, Math.min(100, 200 - selectedName.length - 3));
  const matches = places.filter(
    (place) =>
      place._id === values.locationId ||
      locationName(place, places)
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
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
  }, [step, success]);
  async function choose(input: File | undefined) {
    if (!input || busy || preparing) return;
    setPreparing(true);
    setError("");
    try {
      setFile(await compressImage(input));
      setConsent(false);
      setValue("suggestedPriority", "normal");
      uploaded.current = null;
      setSuggestions(null);
    } catch {
      setError(t("photoError"));
    } finally {
      setPreparing(false);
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
      const response = await api<{ suggestions: unknown }>("/reports/analyse", {
        method: "POST",
        body,
      });
      const s = suggestionsSchema.parse(response.suggestions);
      setSuggestions(s);
      if (!getValues("title").trim()) setValue("title", s.suggestedTitle);
      if (!getValues("description").trim())
        setValue("description", s.suggestedDescription);
      if (getValues("category") === "other")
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
    if (busy || speaking) return;
    if (data.locationId && (!selectedPlace || data.room.length > roomLimit)) {
      setError(t("roomLimit", { count: roomLimit }));
      return;
    }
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
  async function submit(values: Values) {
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
          room: values.locationId && values.room ? values.room : undefined,
          suggestedPriority: values.suggestedPriority,
          ...(uploaded.current ?? {}),
          contact: Object.keys(contact).length ? contact : undefined,
          privacyAccepted: true,
        },
        { "Idempotency-Key": key.current },
      );
      setSuccess(
        z
          .object({
            publicId: z.string().regex(/^CF-[A-F0-9]{12}$/),
            token: z.string().regex(/^[A-Za-z0-9_-]{40,128}$/),
          })
          .parse(result),
      );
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
          <h1 tabIndex={-1} ref={heading}>
            {t("success")}
          </h1>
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
            {typeof navigator.share === "function" && (
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.share({
                      url: window.location.origin + tracking,
                    });
                  } catch (error) {
                    if (!(
                      error instanceof DOMException &&
                      error.name === "AbortError"
                    ))
                      setError(t("loadError"));
                  }
                }}
              >
                {t("sharePrivate")}
              </Button>
            )}
            <Button asChild variant="outline">
              <Link prefetch={false} href={tracking}>
                {t("openTrack")}
              </Link>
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
        <p className="eyebrow">{t("report")}</p>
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
            {preparing && <p>{t("preparePhoto")}</p>}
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
                    disabled={busy || preparing}
                    capture="environment"
                    onChange={(e) => void choose(e.target.files?.[0])}
                  />
                </label>
                <label className="button outline file-button">
                  <ImagePlus size={18} />
                  {t(preview ? "replace" : "upload")}
                  <input
                    disabled={busy || preparing}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void choose(e.target.files?.[0])}
                  />
                </label>
              </div>
              {preview && (
                <button
                  disabled={busy || preparing}
                  className="text-button"
                  onClick={() => {
                    if (busy || preparing) return;
                    setFile(null);
                    setConsent(false);
                    setSuggestions(null);
                    setValue("suggestedPriority", "normal");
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
                      disabled={busy || preparing}
                      checked={consent}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    {t("aiConsent")}
                  </label>
                  <p className="meta">{t("aiHelp")}</p>
                  <Button
                    variant="outline"
                    disabled={
                      !consent ||
                      preparing ||
                      busy ||
                      capabilities.data?.ai === false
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
                  disabled={busy || preparing}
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
                  disabled={busy}
                  {...register("title")}
                  placeholder={t("titlePlaceholder")}
                  aria-invalid={!!errors.title}
                  maxLength={120}
                />
                {errors.title && (
                  <span className="error-text">{t("titleLength")}</span>
                )}
              </label>
              <label>
                {t("category")}
                <select disabled={busy} {...register("category")}>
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
                  disabled={busy}
                  {...register("description")}
                  rows={4}
                  maxLength={3000}
                  placeholder={t("descriptionPlaceholder")}
                  aria-invalid={!!errors.description}
                />
                {errors.description && (
                  <span className="error-text">{t("descriptionLength")}</span>
                )}
              </label>
              <VoiceInput
                active={speaking}
                onActive={setSpeaking}
                disabled={busy}
                append={(text) => {
                  const previous = getValues("description");
                  const next =
                    previous +
                    (previous && !/\s$/.test(previous) ? " " : "") +
                    text;
                  if (next.length > 3000) return false;
                  setValue("description", next, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  return true;
                }}
              />
              {suggestions && (
                <label>
                  {t("priority")}
                  <select disabled={busy} {...register("suggestedPriority")}>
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
                {locations.loading ? (
                  <p role="status">{t("loading")}</p>
                ) : locations.error ? (
                  <ErrorNotice
                    message={t("directoryError")}
                    onRetry={locations.reload}
                  />
                ) : places.length ? (
                  <>
                    <p className="meta">{t("placeHelp")}</p>
                    <label>
                      {t("locationSearch")}
                      <input
                        type="search"
                        disabled={busy}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </label>
                    <label>
                      {t("chooseLocation")}
                      <select
                        disabled={busy}
                        {...register("locationId")}
                        value={values.locationId}
                      >
                        <option value="">{t("otherLocation")}</option>
                        {matches.map((place) => (
                          <option key={place._id} value={place._id}>
                            {locationName(place, places)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                ) : (
                  <p className="notice">{t("directoryEmpty")}</p>
                )}
                {selectedPlace && roomLimit > 0 && (
                  <label>
                    {t("optionalRoom")}
                    <input
                      disabled={busy}
                      {...register("room")}
                      maxLength={roomLimit}
                      placeholder={t("roomExample")}
                    />
                  </label>
                )}
                {!values.locationId && (
                  <label>
                    {t("locationDetail")}
                    <input
                      disabled={busy}
                      {...register("locationText")}
                      maxLength={200}
                      placeholder={t("locationPlaceholder")}
                      aria-invalid={!!errors.locationText}
                    />
                    {errors.locationText && (
                      <span className="error-text">{t("placeLength")}</span>
                    )}
                  </label>
                )}
              </div>
              <div className="form-actions">
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setSpeaking(false);
                    setError("");
                    setStep(0);
                  }}
                >
                  {t("back")}
                </Button>
                <Button type="submit" disabled={busy || speaking}>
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
                      ? [selectedName, values.room.trim()]
                          .filter(Boolean)
                          .join(" / ")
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
              <details
                className="contact-details"
                open={
                  errors.name || errors.email || errors.phone ? true : undefined
                }
              >
                <summary>{t("contactTitle")}</summary>
                <p className="meta">{t("contactHelp")}</p>
                {(["name", "email", "phone"] as const).map((key) => (
                  <label key={key}>
                    {t(key)}
                    <input
                      {...register(key)}
                      disabled={busy}
                      aria-invalid={!!errors[key]}
                      maxLength={
                        key === "email" ? 254 : key === "phone" ? 25 : 100
                      }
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
                  disabled={busy}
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
                    setError("");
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

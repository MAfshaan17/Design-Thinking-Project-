"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Mic, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onstart: () => void;
  onspeechend: () => void;
  onresult: (event: {
    results: SpeechRecognitionResultList;
    resultIndex: number;
  }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
}
type Constructor = new () => Recognition;
function engine() {
  const host = window as Window & {
    SpeechRecognition?: Constructor;
    webkitSpeechRecognition?: Constructor;
  };
  return host.SpeechRecognition ?? host.webkitSpeechRecognition;
}

export function VoiceInput({
  append,
  active,
  onActive,
  disabled,
}: {
  append: (text: string) => boolean;
  active: boolean;
  onActive: (value: boolean) => void;
  disabled: boolean;
}) {
  const t = useTranslations();
  const [lang, setLang] = useState(useLocale() === "kn" ? "kn-IN" : "en-IN");
  const [supported, setSupported] = useState<boolean | null>(null);
  const [status, setStatus] = useState("");
  const current = useRef<Recognition | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    setSupported(Boolean(engine()));
    return () => {
      window.clearTimeout(timer.current);
      const session = current.current;
      current.current = null;
      session?.abort();
    };
  }, []);
  function start() {
    const Speech = engine();
    if (!Speech || current.current) return;
    let session: Recognition;
    let outcome = "voiceEmpty";
    function finish(message: string) {
      if (current.current !== session) return;
      current.current = null;
      window.clearTimeout(timer.current);
      onActive(false);
      setStatus(message);
    }
    try {
      session = new Speech();
      current.current = session;
      session.lang = lang;
      session.continuous = false;
      session.interimResults = false;
      session.onstart = () => {
        if (current.current === session) setStatus("voiceListening");
      };
      session.onspeechend = () => {
        if (current.current === session) setStatus("voiceProcessing");
      };
      session.onresult = (event) => {
        if (current.current !== session) return;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript.trim();
          if (result.isFinal && text)
            outcome = append(text) ? "voiceAdded" : "voiceFull";
        }
        setStatus("voiceProcessing");
      };
      session.onerror = ({ error }) =>
        finish(
          ["not-allowed", "service-not-allowed"].includes(error)
            ? "voiceDenied"
            : error === "network"
              ? "voiceNetwork"
              : error === "language-not-supported"
                ? "voiceLanguageError"
                : error === "no-speech"
                  ? "voiceEmpty"
                  : "voiceFailed",
        );
      session.onend = () => finish(outcome);
      onActive(true);
      setStatus("voiceStarting");
      timer.current = window.setTimeout(() => {
        finish("voiceFailed");
        session.abort();
      }, 45000);
      session.start();
    } catch (error) {
      window.clearTimeout(timer.current);
      current.current = null;
      onActive(false);
      setStatus(
        error instanceof DOMException && error.name === "NotAllowedError"
          ? "voiceDenied"
          : "voiceFailed",
      );
    }
  }
  function stop() {
    const session = current.current;
    if (!session) return;
    setStatus("voiceProcessing");
    try {
      session.stop();
    } catch {
      session.abort();
    }
  }
  return (
    <fieldset className="voice">
      <legend>{t("voiceTitle")}</legend>
      {supported === false ? (
        <p role="status">{t("voiceUnsupported")}</p>
      ) : (
        <>
          <p className="meta" id="voice-help">
            {t("voiceHelp")}
          </p>
          <div className="voice-controls">
            <label>
              {t("voiceLanguage")}
              <select
                value={lang}
                disabled={active || disabled}
                onChange={(e) => {
                  setLang(e.target.value);
                  setStatus("");
                }}
              >
                <option value="en-IN">{t("voiceEnglish")}</option>
                <option value="kn-IN">{t("voiceKannada")}</option>
              </select>
            </label>
            <Button
              type="button"
              variant="outline"
              aria-describedby="voice-help"
              disabled={!supported || disabled}
              onClick={active ? stop : start}
            >
              {active ? <Square size={16} /> : <Mic size={18} />}
              {t(
                active
                  ? "voiceStop"
                  : status && status !== "voiceAdded"
                    ? "voiceRetry"
                    : "voiceStart",
              )}
            </Button>
          </div>
          <div role="status">{status && t(status)}</div>
        </>
      )}
    </fieldset>
  );
}

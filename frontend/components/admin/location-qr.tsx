"use client";
import { useEffect, useRef } from "react";
import { Download, Printer, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export type LocationQrData = { label: string; url: string; dataUrl: string };
export function LocationQr({
  qr,
  onClose,
}: {
  qr: LocationQrData;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      element?.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  const localOnly = ["localhost", "127.0.0.1", "[::1]"].includes(
    new URL(qr.url).hostname,
  );
  return (
    <dialog
      ref={dialog}
      className="location-qr-dialog"
      aria-labelledby="qr-heading"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="qr-print">
        <div className="qr-dialog-header">
          <div>
            <p className="eyebrow">LOCATION QR CODE</p>
            <h2 id="qr-heading">Scan to report an issue</h2>
          </div>
          <Button
            variant="ghost"
            className="no-print"
            onClick={onClose}
            aria-label="Close QR code"
          >
            <X size={20} />
          </Button>
        </div>
        <p className="qr-location-name">{qr.label}</p>
        <img
          width={280}
          height={280}
          src={qr.dataUrl}
          alt={"QR code for " + qr.label}
        />
        <p>CampusFix · JSS STU Mysuru</p>
        <p className="meta">
          This code opens the report form with this location selected.
        </p>
        <a
          className="qr-destination"
          href={qr.url}
          target="_blank"
          rel="noreferrer"
        >
          Open report form ↗
        </a>
        {localOnly && (
          <p className="notice no-print">
            Local preview: this link works on this computer. For phone scans,
            configure the app's public website address before printing campus
            posters.
          </p>
        )}
        <div className="qr-actions no-print">
          <Button asChild>
            <a
              href={qr.dataUrl}
              download={
                "campusfix-" +
                new URL(qr.url).searchParams.get("location") +
                ".png"
              }
            >
              <Download size={17} />
              Download PNG
            </a>
          </Button>
          <Button variant="outline" onClick={() => window.print()}>
            <Printer size={17} />
            Print QR
          </Button>
        </div>
      </div>
    </dialog>
  );
}

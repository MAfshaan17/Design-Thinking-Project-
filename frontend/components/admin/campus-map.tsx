"use client";
import { useState } from "react";
import Link from "next/link";
import { MapPin, ArrowUpRight, LocateFixed } from "lucide-react";
import { useData } from "@/components/issues/shared";
import { patch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { statusIds } from "@/lib/types";

type MapData = {
  precision?: string;
  label?: string;
  embedUrl: string;
  mapsUrl: string;
  directionsUrl?: string;
  point?: { latitude: number; longitude: number; note?: string };
};
function MapView({ map }: { map: MapData }) {
  return (
    <>
      <div className="campus-map-frame">
        <iframe
          key={map.embedUrl}
          src={map.embedUrl}
          title="JSS STU incident location on Google Maps"
          loading="lazy"
          referrerPolicy="no-referrer"
          allowFullScreen
        />
      </div>
      <div className="campus-map-links">
        <a href={map.mapsUrl} target="_blank" rel="noreferrer">
          Open Google Maps <ArrowUpRight size={16} />
        </a>
        {map.directionsUrl && (
          <a href={map.directionsUrl} target="_blank" rel="noreferrer">
            Walking directions <ArrowUpRight size={16} />
          </a>
        )}
      </div>
    </>
  );
}
export function IncidentLocation({
  id,
  onSaved,
}: {
  id: string;
  onSaved?: () => Promise<void>;
}) {
  const result = useData<{ map: MapData; version: number }>(
    "/admin/issues/" + id + "/map",
  );
  const [coordinates, setCoordinates] = useState(""),
    [note, setNote] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(remove = false) {
    setMessage("");
    const parts = coordinates.trim().split(/\s*,\s*/);
    const values = parts.map(Number);
    if (
      !remove &&
      (parts.length !== 2 ||
        parts.some((p) => !p.trim()) ||
        !values.every(Number.isFinite) ||
        values[0] < 12.3 ||
        values[0] > 12.33 ||
        values[1] < 76.6 ||
        values[1] > 76.63)
    ) {
      setMessage(
        "Paste latitude, longitude from a point near the JSS STU Mysuru campus.",
      );
      return;
    }
    setBusy(true);
    try {
      await patch("/admin/issues/" + id + "/map", {
        version: result.data?.version,
        point: remove
          ? null
          : { latitude: values[0], longitude: values[1], note },
      });
      await result.reload();
      await onSaved?.();
      setCoordinates("");
      setNote("");
      setMessage(
        remove
          ? "Pin removed."
          : "Incident pin saved. Visible to administrators only.",
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Unable to save pin.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (result.loading) return <p role="status">Loading incident location...</p>;
  if (result.error)
    return (
      <div role="alert" className="notice">
        {result.error}
        <Button onClick={result.reload}>Try again</Button>
      </div>
    );
  if (!result.data) return null;
  const map = result.data.map;
  return (
    <section className="panel incident-location">
      <div className="campus-map-title">
        <MapPin size={22} />
        <div>
          <h2>Where is the issue?</h2>
          <p className="meta">Administrator access only</p>
        </div>
      </div>
      <p
        className={
          "pin-label " + (map.precision === "incident" ? "pin-confirmed" : "")
        }
      >
        {map.precision === "incident"
          ? "Confirmed incident pin"
          : map.precision === "location"
            ? "Building reference — confirm the incident point"
            : map.precision === "search"
              ? "Place search — exact incident point not confirmed"
              : "Campus overview — no incident pin yet"}
      </p>
      <p>{map.label}</p>
      <MapView map={map} />
      {map.point && (
        <p className="meta">
          {map.point.latitude}, {map.point.longitude}
          {map.point.note ? " · " + map.point.note : ""}
        </p>
      )}
      <details className="pin-editor">
        <summary>
          <LocateFixed size={17} />{" "}
          {map.precision === "incident"
            ? "Update incident pin"
            : "Set the exact incident pin"}
        </summary>
        <p>
          Open Google Maps, right-click the incident spot, and copy its
          coordinates. Paste them below to confirm the location.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label>
            Latitude, longitude
            <input
              required
              placeholder="Paste coordinates from Google Maps"
              value={coordinates}
              onChange={(e) => setCoordinates(e.target.value)}
            />
          </label>
          <label>
            Location note
            <input
              required
              minLength={3}
              maxLength={300}
              placeholder="For example: beside the entrance"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <div className="row">
            <Button disabled={busy}>Save incident pin</Button>
            {map.precision === "incident" && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => save(true)}
              >
                Remove pin
              </Button>
            )}
          </div>
        </form>
      </details>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
    </section>
  );
}
export function CampusMap() {
  const [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState("");
  const result = useData(
    "/admin/map?page=" +
      page +
      (status ? "&status=" + encodeURIComponent(status) : ""),
  );
  const items = result.data?.items ?? [];
  const issue = items.find((item: any) => item.id === selected) ?? items[0];
  return (
    <>
      <div className="page-heading">
        <p className="eyebrow">JSS STU · MYSURU</p>
        <h1>Campus issue map</h1>
        <p>Choose a report. Find the place. Get the right team there.</p>
      </div>
      <div className="campus-map-toolbar">
        <label>
          Reports
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
              setSelected("");
            }}
          >
            <option value="">All statuses</option>
            {statusIds.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <span className="meta">
          {result.data?.total ?? 0} reports · Admin only
        </span>
        <a
          href="https://oldsite.jssstuniv.in/wp-content/uploads/2024/02/Green_Audit_Report_2022.pdf#page=21"
          target="_blank"
          rel="noreferrer"
        >
          Official campus layout ↗
        </a>
      </div>
      {result.error ? (
        <div className="notice" role="alert">
          {result.error}
          <Button onClick={result.reload}>Try again</Button>
        </div>
      ) : result.loading ? (
        <p role="status">Loading campus reports...</p>
      ) : (
        <div className="campus-map-grid">
          <section
            className="campus-report-list"
            aria-label="Choose an incident"
          >
            {items.length ? (
              items.map((item: any) => (
                <button
                  key={item.id}
                  className={
                    "campus-report " +
                    (issue?.id === item.id ? "is-selected" : "")
                  }
                  onClick={() => setSelected(item.id)}
                >
                  <span className="meta">{item.publicId}</span>
                  <strong>{item.title}</strong>
                  <span>
                    <MapPin size={14} />
                    {item.locationText || "Location needs review"}
                  </span>
                  <span className="status">{item.status}</span>
                  <small>
                    {item.map.precision === "incident"
                      ? "● Incident pin confirmed"
                      : "○ Exact pin needed"}
                  </small>
                </button>
              ))
            ) : (
              <div className="panel">
                <h2>No reports here yet</h2>
                <p>
                  Reports will appear here after submission. Select one to
                  locate the incident.
                </p>
              </div>
            )}
            {result.data?.pages > 1 && (
              <div className="row">
                <Button
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <span>
                  {page} / {result.data.pages}
                </span>
                <Button
                  variant="outline"
                  disabled={page >= result.data.pages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </section>
          <div>
            {issue ? (
              <>
                <IncidentLocation
                  key={issue.id}
                  id={issue.id}
                  onSaved={result.reload}
                />
                <Link className="text-link" href={"/admin/issues/" + issue.id}>
                  Manage this report →
                </Link>
              </>
            ) : (
              result.data?.campus && (
                <section className="panel">
                  <h2>JSS STU Mysuru campus</h2>
                  <p className="meta">
                    Campus overview. No incident is marked.
                  </p>
                  <MapView map={result.data.campus} />
                </section>
              )
            )}
          </div>
        </div>
      )}
    </>
  );
}

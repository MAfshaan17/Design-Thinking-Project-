"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Leaf,
  LayoutDashboard,
  ClipboardList,
  MapPin,
  Building2,
  BarChart3,
  MessageSquare,
  Settings,
  LogOut,
  ShieldCheck,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { api, post, patch, upload, API } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useData } from "@/components/issues/shared";
import {
  statusIds,
  type Issue,
  type Location,
  locationName,
} from "@/lib/types";
function Alert({ message }: { message: string }) {
  return message ? (
    <p className="notice" role="status">
      {message}
    </p>
  ) : null;
}
function DataError({ error, reload }: { error: string; reload: () => void }) {
  return (
    <div className="notice error" role="alert">
      {error}
      <Button variant="outline" onClick={reload}>
        Try again
      </Button>
    </div>
  );
}
export function AdminPortal({ path }: { path: string[] }) {
  const router = useRouter(),
    [staff, setStaff] = useState<any>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const view = path[0];
  useEffect(() => {
    if (view === "login") {
      setLoading(false);
      return;
    }
    api("/admin/auth/me")
      .then((data) => setStaff(data.staff))
      .catch(() => router.replace("/admin/login"))
      .finally(() => setLoading(false));
  }, [view, router]);
  if (view === "login") return <Login />;
  if (loading || !staff)
    return (
      <main className="page">
        <p>Checking staff session…</p>
      </main>
    );
  const manager = staff.role !== "maintenance";
  const navigation = [
    ["dashboard", "Overview", LayoutDashboard],
    ["issues", "Reports", ClipboardList],
    ...(manager
      ? [
          ["analytics", "Analytics", BarChart3],
          ["feedback", "Feedback", MessageSquare],
        ]
      : []),
    ...(staff.role === "super_admin"
      ? [
          ["departments", "Departments", Building2],
          ["locations", "Locations & QR", MapPin],
          ["settings", "Staff & settings", Settings],
        ]
      : []),
  ];
  return (
    <div className="admin-app">
      <aside className="admin-sidebar">
        <Link href="/admin/dashboard" className="brand">
          <span className="brand-mark">
            <Leaf size={22} />
          </span>
          CampusFix
        </Link>
        <p className="eyebrow">MANAGEMENT</p>
        <nav>
          {navigation.map(([url, label, Icon]: any) => (
            <Link
              key={url}
              href={"/admin/" + url}
              className={view === url ? "selected" : ""}
            >
              <Icon size={19} />
              {label}
            </Link>
          ))}
        </nav>
        <div className="staff-profile">
          <strong>{staff.name}</strong>
          <span>{staff.role.replaceAll("_", " ")}</span>
          <button
            onClick={async () => {
              try {
                await post("/admin/auth/logout", {});
                router.replace("/admin/login");
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            <LogOut size={16} />
            Sign out
          </button>
          <Link href="/en">Public website</Link>
        </div>
      </aside>
      <main className="admin-main">
        <header className="admin-top">
          <span>JSS Science and Technology University · Mysuru</span>
          <span>
            <ShieldCheck size={15} /> Staff workspace
          </span>
        </header>
        <Alert message={error} />
        {view === "issues" ? (
          path[1] ? (
            <ManageIssue id={path[1]} staff={staff} />
          ) : (
            <IssueList />
          )
        ) : view === "dashboard" ? (
          manager ? (
            <Analytics overview />
          ) : (
            <IssueList />
          )
        ) : view === "analytics" && manager ? (
          <Analytics />
        ) : view === "departments" && staff.role === "super_admin" ? (
          <Directories kind="departments" />
        ) : view === "locations" && staff.role === "super_admin" ? (
          <Directories kind="locations" />
        ) : view === "feedback" && manager ? (
          <FeedbackQueue />
        ) : view === "settings" && staff.role === "super_admin" ? (
          <SettingsPage />
        ) : (
          <div className="page-heading">
            <h1>Access restricted</h1>
            <p>Your role does not have access to this page.</p>
          </div>
        )}
      </main>
    </div>
  );
}
function Login() {
  const router = useRouter(),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <main className="login-page">
      <Link className="brand" href="/en">
        <span className="brand-mark">
          <Leaf size={22} />
        </span>
        CampusFix
      </Link>
      <div className="panel">
        <p className="eyebrow">STAFF ACCESS</p>
        <h1>A better campus, together.</h1>
        <p>Sign in with your authorised staff account.</p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await api("/admin/auth/csrf");
              await post("/admin/auth/login", { email, password });
              setPassword("");
              router.replace("/admin/dashboard");
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <label>
            Email address
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <Alert message={error} />
          <Button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</Button>
        </form>
        <p className="meta">
          Accounts are provisioned by a super administrator. Public reporting
          does not require an account.
        </p>
      </div>
      <Link href="/en/report" className="text-link">
        Report an issue without signing in
      </Link>
    </main>
  );
}
function IssueList() {
  const [status, setStatus] = useState(""),
    [query, setQuery] = useState(""),
    [q, setQ] = useState(""),
    [page, setPage] = useState(1);
  const result = useData(
    "/admin/issues?" + new URLSearchParams({ status, q, page: String(page) }),
  );
  return (
    <>
      <div className="page-heading">
        <p className="eyebrow">WORK QUEUE</p>
        <h1>Reports that need attention</h1>
        <p>
          Review, assign and follow each issue through to a verified outcome.
        </p>
      </div>
      <div className="panel">
        <form
          className="search-row"
          onSubmit={(e) => {
            e.preventDefault();
            setQ(query);
            setPage(1);
          }}
        >
          <label className="grow">
            Search title or reference
            <input value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <label>
            Status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {statusIds.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <Button>Search</Button>
        </form>
        {result.error ? (
          <DataError error={result.error} reload={result.reload} />
        ) : result.loading ? (
          <p>Loading reports…</p>
        ) : (
          <>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Report</th>
                    <th>Location</th>
                    <th>Status</th>
                    <th>Priority</th>
                    <th>Updated</th>
                  </tr>
                </thead>
                <tbody>
                  {result.data.items.map((issue: Issue) => (
                    <tr key={issue.id}>
                      <td>
                        <Link href={"/admin/issues/" + issue.id}>
                          <strong>{issue.title}</strong>
                          <small>{issue.publicId}</small>
                        </Link>
                      </td>
                      <td>{issue.locationText}</td>
                      <td>
                        <span className="status">{issue.status}</span>
                      </td>
                      <td>{issue.priority}</td>
                      <td>
                        {new Date(issue.updatedAt).toLocaleDateString("en-IN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!result.data.items.length && (
              <div className="empty-state">
                <h2>No reports in this queue</h2>
                <p>New reports will appear here after they have been saved.</p>
              </div>
            )}
            <div className="pagination">
              <Button
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <span>
                {page} / {Math.max(1, result.data.pages)}
              </span>
              <Button
                variant="outline"
                disabled={page >= result.data.pages}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}
function ManageIssue({ id, staff }: { id: string; staff: any }) {
  const result = useData("/admin/issues/" + id);
  if (result.error)
    return <DataError error={result.error} reload={result.reload} />;
  if (!result.data) return <p>Loading report…</p>;
  return (
    <IssueEditor
      key={result.data.issue.version + ":" + result.data.issue.updatedAt}
      data={result.data}
      staff={staff}
      reload={result.reload}
    />
  );
}
const nextStatuses: Record<string, string[]> = {
  Submitted: ["Under Review", "Rejected", "Duplicate"],
  "Under Review": ["Verified", "Rejected", "Duplicate"],
  Verified: ["Rejected", "Duplicate"],
  Assigned: ["In Progress", "Under Review"],
  "In Progress": ["Under Review"],
  "Resolution Submitted": ["Closed", "Reopened"],
  Reopened: ["Under Review"],
  Confirmed: ["Reopened"],
  Closed: ["Reopened"],
  Duplicate: ["Under Review"],
  Rejected: ["Under Review"],
};
function IssueEditor({
  data,
  staff,
  reload,
}: {
  data: any;
  staff: any;
  reload: () => Promise<void>;
}) {
  const issue: Issue = data.issue,
    manager = staff.role !== "maintenance";
  const departments = useData("/admin/departments"),
    staffList = useData(manager ? "/admin/staff" : "/admin/departments");
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [note, setNote] = useState(""),
    [duplicate, setDuplicate] = useState(""),
    [department, setDepartment] = useState(issue.department ?? ""),
    [person, setPerson] = useState(issue.assignedStaff ?? ""),
    [priority, setPriority] = useState(issue.priority),
    [publicTitle, setPublicTitle] = useState(issue.publicTitle ?? issue.title),
    [publicDescription, setPublicDescription] = useState(
      issue.publicDescription ?? issue.description,
    ),
    [publicLocation, setPublicLocation] = useState(
      issue.publicLocation ?? issue.locationText ?? "",
    ),
    [reviewed, setReviewed] = useState(false),
    [approvePhoto, setApprovePhoto] = useState(false),
    [description, setDescription] = useState(""),
    [photo, setPhoto] = useState<File | null>(null),
    [contact, setContact] = useState<any>(undefined),
    [progress, setProgress] = useState<number | null>(null);
  const base = "/admin/issues/" + issue.id;
  async function action(run: () => Promise<any>) {
    setBusy(true);
    setMessage("");
    try {
      await run();
      await reload();
      setMessage("Saved.");
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Link className="text-link" href="/admin/issues">
        All reports
      </Link>
      <div className="page-heading">
        <p className="eyebrow">{issue.publicId}</p>
        <h1>{issue.title}</h1>
        <div className="row">
          <span className="status">{issue.status}</span>
          <span className="meta">
            {issue.category} · {issue.locationText}
          </span>
        </div>
      </div>
      <Alert message={message} />
      <div className="admin-detail-grid">
        <div>
          <section className="panel">
            <h2>Report details</h2>
            <p className="preserve-lines">{issue.description}</p>
            {issue.mediaId && (
              <img
                className="detail-photo"
                src={API + base + "/media/" + issue.mediaId}
                alt="Private report photograph"
                crossOrigin="use-credentials"
              />
            )}
            <p className="meta">
              Submitted {new Date(issue.createdAt).toLocaleString("en-IN")}
            </p>
            {manager && (
              <>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={async () => {
                    try {
                      const result = await api(base + "/contact");
                      setContact(result.contact);
                    } catch (e: any) {
                      setMessage(e.message);
                    }
                  }}
                >
                  View contact details for operational need
                </Button>
                {contact !== undefined && (
                  <div className="notice">
                    {contact
                      ? Object.entries(contact).map(([k, v]) => (
                          <p key={k}>
                            {k}: {String(v)}
                          </p>
                        ))
                      : "No contact details provided."}
                  </div>
                )}
              </>
            )}
          </section>
          <section className="panel">
            <h2>Progress timeline</h2>
            <ol className="timeline">
              {data.history.map((item: any) => (
                <li key={item._id}>
                  <div>
                    <strong>{item.to}</strong>
                    <p>{item.note}</p>
                    <time>
                      {new Date(item.at).toLocaleString("en-IN")} · {item.actor}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          {issue.resolution?.description && (
            <section className="panel">
              <h2>Submitted repair evidence</h2>
              <p>{issue.resolution.description}</p>
              {issue.resolution.mediaId && (
                <img
                  className="detail-photo"
                  src={API + base + "/media/" + issue.resolution.mediaId}
                  alt="Private repair evidence"
                  crossOrigin="use-credentials"
                />
              )}
              {issue.closureType && (
                <p>
                  {issue.closureType === "reporter_confirmed"
                    ? "Confirmed by the reporter."
                    : "Closed administratively without reporter confirmation."}
                </p>
              )}
            </section>
          )}
        </div>
        <div>
          {(manager || issue.status === "Assigned") && (
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                void action(() =>
                  patch(base + "/status", {
                    status,
                    note,
                    version: issue.version,
                    duplicateOf: status === "Duplicate" ? duplicate : undefined,
                  }),
                );
              }}
            >
              <h2>Update progress</h2>
              <label>
                Next status
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  required
                >
                  <option value="">Choose a valid transition</option>
                  {(manager
                    ? (nextStatuses[issue.status] ?? [])
                    : ["In Progress"]
                  ).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {status === "Duplicate" && (
                <label>
                  Original report database ID
                  <input
                    value={duplicate}
                    onChange={(e) => setDuplicate(e.target.value)}
                    pattern="[a-fA-F0-9]{24}"
                    required
                  />
                </label>
              )}
              <label>
                Update visible to the reporter
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  minLength={3}
                  maxLength={1500}
                  required
                />
              </label>
              {status === "Closed" && (
                <p className="notice">
                  This is administrative closure, not reporter confirmation.
                  Explain why closure is appropriate.
                </p>
              )}
              <Button disabled={busy || !status}>Save update</Button>
            </form>
          )}
          {manager && (
            <>
              <form
                className="panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(() =>
                    patch(base + "/assignment", {
                      departmentId: department,
                      staffId: person,
                      version: issue.version,
                    }),
                  );
                }}
              >
                <h2>Assign responsibility</h2>
                <label>
                  Department
                  <select
                    value={department}
                    onChange={(e) => {
                      setDepartment(e.target.value);
                      setPerson("");
                    }}
                    required
                  >
                    <option value="">Choose department</option>
                    {departments.data?.items
                      .filter((v: any) => v.active)
                      .map((v: any) => (
                        <option key={v._id} value={v._id}>
                          {v.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Maintenance staff
                  <select
                    value={person}
                    onChange={(e) => setPerson(e.target.value)}
                    required
                  >
                    <option value="">Choose staff member</option>
                    {staffList.data?.items
                      .filter(
                        (v: any) =>
                          v.active &&
                          v.role === "maintenance" &&
                          v.department === department,
                      )
                      .map((v: any) => (
                        <option key={v.id} value={v.id}>
                          {v.name}
                        </option>
                      ))}
                  </select>
                </label>
                <Button
                  disabled={
                    busy ||
                    !["Verified", "Assigned", "Reopened"].includes(issue.status)
                  }
                >
                  Assign report
                </Button>
                {!["Verified", "Assigned", "Reopened"].includes(
                  issue.status,
                ) && (
                  <p className="meta">Verify the report before assigning.</p>
                )}
              </form>
              <form
                className="panel"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(() => patch(base + "/priority", { priority }));
                }}
              >
                <h2>Priority</h2>
                <p className="meta">
                  {data.prioritySuggestion.basis} Suggested:{" "}
                  {data.prioritySuggestion.priority}.
                </p>
                <label>
                  Approved priority
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    {["low", "normal", "high", "urgent"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <Button disabled={busy}>Save priority</Button>
              </form>
            </>
          )}
          {issue.status === "In Progress" && (
            <form
              className="panel"
              onSubmit={(e) => {
                e.preventDefault();
                void action(async () => {
                  let media = {};
                  if (photo)
                    media = await upload(base + "/media", photo, setProgress);
                  return post(base + "/resolution", {
                    description,
                    ...media,
                    version: issue.version,
                  });
                });
              }}
            >
              <h2>FixProof · submit repair</h2>
              <label>
                Describe the completed repair
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  minLength={10}
                  maxLength={1500}
                  required
                />
              </label>
              <label>
                After-repair photo (optional)
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhoto(e.target.files?.[0] ?? null)}
                />
              </label>
              {progress !== null && <p role="status">Upload: {progress}%</p>}
              <p className="meta">
                The server records the completion time. This asks the reporter
                to verify the repair; it does not mark the report confirmed.
              </p>
              <Button disabled={busy}>Submit repair evidence</Button>
            </form>
          )}
        </div>
      </div>
      {manager && (
        <form
          className="panel moderation-panel"
          onSubmit={(e) => {
            e.preventDefault();
            void action(() =>
              patch(base + "/moderation", {
                publicVisible: true,
                publicTitle,
                publicDescription,
                publicLocation,
                approvePhoto,
                reviewedForPrivacy: reviewed,
                version: issue.version,
              }),
            );
          }}
        >
          <h2>Public moderation</h2>
          <p>
            Review and redact the text below. Photos containing faces, IDs or
            private information must be withheld. Publish only safe, verified
            facility information.
          </p>
          <div className="two-column">
            <label>
              Public title
              <input
                value={publicTitle}
                onChange={(e) => setPublicTitle(e.target.value)}
                minLength={5}
                maxLength={120}
                required
              />
            </label>
            <label>
              Public location
              <input
                value={publicLocation}
                onChange={(e) => setPublicLocation(e.target.value)}
                minLength={3}
                maxLength={200}
                required
              />
            </label>
          </div>
          <label>
            Public description
            <textarea
              value={publicDescription}
              onChange={(e) => setPublicDescription(e.target.value)}
              minLength={10}
              maxLength={3000}
              required
            />
          </label>
          {issue.mediaId && (
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={approvePhoto}
                onChange={(e) => setApprovePhoto(e.target.checked)}
              />
              The original photograph is safe to publish without redaction.
            </label>
          )}
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => setReviewed(e.target.checked)}
              required
            />
            I reviewed the public content for privacy, allegations, and
            accuracy.
          </label>
          <div className="row">
            <Button
              disabled={
                busy ||
                !reviewed ||
                ["Submitted", "Under Review", "Rejected", "Duplicate"].includes(
                  issue.status,
                )
              }
            >
              Publish reviewed content
            </Button>
            {issue.publicVisible && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void action(() =>
                    patch(base + "/moderation", {
                      publicVisible: false,
                      publicTitle,
                      publicDescription,
                      publicLocation,
                      approvePhoto: false,
                      reviewedForPrivacy: true,
                      version: issue.version,
                    }),
                  )
                }
              >
                Unpublish
              </Button>
            )}
          </div>
        </form>
      )}
    </>
  );
}
function Directories({ kind }: { kind: "departments" | "locations" }) {
  const result = useData("/admin/" + kind),
    [name, setName] = useState(""),
    [level, setLevel] = useState("area"),
    [parent, setParent] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [qr, setQr] = useState<any>(null);
  const locations = kind === "locations";
  return (
    <>
      <div className="page-heading">
        <p className="eyebrow">CAMPUS DIRECTORY</p>
        <h1>{locations ? "Locations & SmartSpot" : "Departments"}</h1>
        <p>
          {locations
            ? "Add verified campus locations. Do not use invented buildings or rooms."
            : "Configure the teams responsible for campus maintenance."}
        </p>
      </div>
      <Alert message={message} />
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await post("/admin/" + kind, {
              name,
              ...(locations
                ? { kind: level, parent: parent || undefined }
                : {}),
            });
            setName("");
            await result.reload();
            setMessage("Created.");
          } catch (e: any) {
            setMessage(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="filter-row">
          <label>
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={locations ? 1 : 2}
              maxLength={100}
            />
          </label>
          {locations && (
            <>
              <label>
                Level
                <select
                  value={level}
                  onChange={(e) => {
                    setLevel(e.target.value);
                    setParent("");
                  }}
                >
                  {["area", "building", "floor", "room"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {level !== "area" && (
                <label>
                  Parent
                  <select
                    value={parent}
                    onChange={(e) => setParent(e.target.value)}
                    required
                  >
                    <option value="">Choose parent</option>
                    {result.data?.items
                      .filter(
                        (v: Location) =>
                          v.active &&
                          v.kind ===
                            (
                              {
                                building: "area",
                                floor: "building",
                                room: "floor",
                              } as any
                            )[level],
                      )
                      .map((v: Location) => (
                        <option key={v._id} value={v._id}>
                          {locationName(v, result.data.items)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </>
          )}
        </div>
        <Button disabled={busy}>
          Add {locations ? "location" : "department"}
        </Button>
      </form>
      {result.error ? (
        <DataError error={result.error} reload={result.reload} />
      ) : (
        <section className="panel">
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>State</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {result.data?.items.map((item: any) => (
                  <tr key={item._id}>
                    <td>
                      {locations
                        ? locationName(item, result.data.items)
                        : item.name}
                    </td>
                    <td>{item.active ? "Active" : "Inactive"}</td>
                    <td>
                      <div className="row">
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={async () => {
                            const name = window.prompt(
                              "Updated name",
                              item.name,
                            );
                            if (!name) return;
                            setBusy(true);
                            try {
                              await patch("/admin/" + kind + "/" + item._id, {
                                name,
                              });
                              await result.reload();
                            } catch (e: any) {
                              setMessage(e.message);
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          Rename
                        </Button>
                        <Button
                          variant="outline"
                          disabled={busy}
                          onClick={async () => {
                            setBusy(true);
                            try {
                              await patch("/admin/" + kind + "/" + item._id, {
                                active: !item.active,
                              });
                              await result.reload();
                            } catch (e: any) {
                              setMessage(e.message);
                            } finally {
                              setBusy(false);
                            }
                          }}
                        >
                          {item.active ? "Deactivate" : "Activate"}
                        </Button>
                        {locations && item.active && (
                          <Button
                            variant="ghost"
                            onClick={async () => {
                              try {
                                setQr(
                                  await api(
                                    "/admin/locations/" + item._id + "/qr",
                                  ),
                                );
                              } catch (e: any) {
                                setMessage(e.message);
                              }
                            }}
                          >
                            Create QR
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {result.data?.items.length === 0 && (
            <p>No entries yet. Add the first verified entry above.</p>
          )}
        </section>
      )}
      {qr && (
        <section className="panel qr-print">
          <h2>CampusFix</h2>
          <p>{qr.label}</p>
          <img
            width={240}
            height={240}
            src={qr.dataUrl}
            alt={"QR code for " + qr.label}
          />
          <h3>Scan to report an issue.</h3>
          <a href={qr.url}>{qr.url}</a>
          <div className="row no-print">
            <Button onClick={() => window.print()}>Print QR</Button>
            <Button variant="outline" onClick={() => setQr(null)}>
              Close
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
function FeedbackQueue() {
  const [page, setPage] = useState(1),
    result = useData("/admin/feedback?page=" + page),
    [message, setMessage] = useState("");
  return (
    <>
      <div className="page-heading">
        <h1>Feedback & follow-up</h1>
        <p>
          Review observations before deciding whether an issue should reopen.
        </p>
      </div>
      <Alert message={message} />
      {result.error ? (
        <DataError error={result.error} reload={result.reload} />
      ) : (
        result.data?.items.map((item: any) => (
          <article className="panel" key={item._id}>
            <div className="row spread">
              <strong>
                {item.kind} {item.result && "· " + item.result}
              </strong>
              <span>{item.reviewed ? "Reviewed" : "Awaiting review"}</span>
            </div>
            <p>{item.comment || "No additional comment."}</p>
            {item.rating && <p>Rating: {item.rating}/5</p>}
            {item.issue && (
              <Link href={"/admin/issues/" + item.issue}>
                Open related report
              </Link>
            )}
            <p className="meta">
              {new Date(item.createdAt).toLocaleString("en-IN")}
            </p>
            <Button
              variant="outline"
              disabled={item.reviewed}
              onClick={async () => {
                try {
                  await patch("/admin/feedback/" + item._id, {
                    reviewed: true,
                  });
                  await result.reload();
                } catch (e: any) {
                  setMessage(e.message);
                }
              }}
            >
              Mark reviewed
            </Button>
          </article>
        ))
      )}
      {result.data?.items.length === 0 && (
        <div className="empty-state">No feedback yet.</div>
      )}
      <div className="pagination">
        <Button
          variant="outline"
          disabled={page === 1}
          onClick={() => setPage(page - 1)}
        >
          Previous
        </Button>
        <span>{page}</span>
        <Button
          variant="outline"
          disabled={page * 30 >= (result.data?.total ?? 0)}
          onClick={() => setPage(page + 1)}
        >
          Next
        </Button>
      </div>
    </>
  );
}
function Analytics({ overview = false }: { overview?: boolean }) {
  const result = useData("/admin/analytics");
  if (result.error)
    return <DataError error={result.error} reload={result.reload} />;
  if (!result.data) return <p>Loading database metrics…</p>;
  const data = result.data;
  const count = (status: string) =>
    data.byStatus.find((v: any) => v._id === status)?.count ?? 0;
  return (
    <>
      <div className="page-heading">
        <p className="eyebrow">{overview ? "CAMPUS OVERVIEW" : "INSIGHTS"}</p>
        <h1>
          {overview
            ? "Every report deserves a response."
            : "Understand what needs to improve."}
        </h1>
        <p>Calculated from saved reports. No sample figures are displayed.</p>
      </div>
      <div className="metric-grid">
        {[
          ["Total reports", data.total],
          ["Awaiting review", count("Submitted") + count("Under Review")],
          ["In progress", count("In Progress")],
          ["Older than 14 days", data.delayed],
          ["Repair submitted", count("Resolution Submitted")],
          ["Reporter confirmed", count("Confirmed")],
          ["Reopened", count("Reopened")],
          [
            "Average repair time",
            data.averageResolutionHours === null
              ? "—"
              : data.averageResolutionHours.toFixed(1) + " h",
          ],
          [
            "Satisfaction",
            data.satisfaction
              ? data.satisfaction.average.toFixed(1) + "/5"
              : "—",
          ],
        ].map(([label, value]) => (
          <div className="metric" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      {data.total === 0 ? (
        <div className="empty-state">
          <h2>Your first report starts the picture</h2>
          <p>
            Category, location and resolution trends will appear as real reports
            are received.
          </p>
          <Link href="/admin/issues">Open report queue</Link>
        </div>
      ) : (
        <>
          <div className="two-column">
            <section className="panel">
              <h2>Issues by category</h2>
              <div style={{ height: 280 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.byCategory}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="_id" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#176B50" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <DataTable rows={data.byCategory} />
            </section>
            <section className="panel">
              <h2>Status breakdown</h2>
              <DataTable rows={data.byStatus} />
              <h3>Resolution submissions by month</h3>
              <DataTable rows={data.trends} />
            </section>
          </div>
          <div className="two-column">
            <section className="panel">
              <h2>Issues by location</h2>
              <DataTable rows={data.byLocation} />
            </section>
            <section className="panel">
              <h2>Department workload</h2>
              <DataTable
                rows={data.byDepartment.map((v: any) => ({
                  _id: v.department[0]?.name ?? "Unassigned",
                  count: v.count,
                }))}
              />
            </section>
          </div>
          <section className="panel">
            <h2>Recurring location/category combinations</h2>
            <p className="meta">
              These are repeated reports, not confirmed recurring root causes.
              Reopening events: {data.reopenedEvents}. Reports ever reopened:{" "}
              {data.reopenedIssueRate === null
                ? "—"
                : (data.reopenedIssueRate * 100).toFixed(1) + "%"}{" "}
              of all reports.
            </p>
            <DataTable
              rows={data.recurring.map((v: any) => ({
                _id: (v._id.location ?? "Unspecified") + " · " + v._id.category,
                count: v.count,
              }))}
            />
            <h3>Satisfaction by month</h3>
            {data.satisfactionTrends.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Month</th>
                    <th>Average rating</th>
                    <th>Responses</th>
                  </tr>
                </thead>
                <tbody>
                  {data.satisfactionTrends.map((item: any) => (
                    <tr key={item._id}>
                      <td>{item._id}</td>
                      <td>{item.average.toFixed(1)} / 5</td>
                      <td>{item.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>No satisfaction responses yet.</p>
            )}
          </section>
        </>
      )}
    </>
  );
}
function DataTable({ rows }: { rows: any[] }) {
  return rows.length ? (
    <table>
      <thead>
        <tr>
          <th>Group</th>
          <th>Reports</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row: any) => (
          <tr key={row._id}>
            <td>{row._id ?? "Unspecified"}</td>
            <td>{row.count}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <p className="meta">No records for this measure yet.</p>
  );
}
function SettingsPage() {
  const [editStaff, setEditStaff] = useState(""),
    [editRole, setEditRole] = useState("maintenance"),
    [editDepartment, setEditDepartment] = useState(""),
    [editPassword, setEditPassword] = useState("");
  const staff = useData("/admin/staff"),
    departments = useData("/admin/departments"),
    settings = useData("/admin/settings");
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [role, setRole] = useState("maintenance"),
    [department, setDepartment] = useState(""),
    [days, setDays] = useState(365),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (settings.data) setDays(settings.data.retentionDays);
  }, [settings.data]);
  return (
    <>
      <div className="page-heading">
        <h1>Staff & system settings</h1>
        <p>
          Access changes revoke existing sessions. There are no default
          passwords.
        </p>
      </div>
      <Alert message={message} />
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await patch("/admin/staff/" + editStaff, {
              role: editRole,
              departmentId: editDepartment || undefined,
              password: editPassword || undefined,
            });
            setEditPassword("");
            await staff.reload();
            setMessage("Staff access updated and existing sessions revoked.");
          } catch (e: any) {
            setMessage(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Change staff access</h2>
        <div className="two-column">
          <label>
            Staff member
            <select
              value={editStaff}
              required
              onChange={(e) => {
                setEditStaff(e.target.value);
                const item = staff.data?.items.find(
                  (v: any) => v.id === e.target.value,
                );
                setEditRole(item?.role ?? "maintenance");
                setEditDepartment(item?.department ?? "");
              }}
            >
              <option value="">Choose an account</option>
              {staff.data?.items.map((v: any) => (
                <option key={v.id} value={v.id}>
                  {v.name} · {v.email}
                </option>
              ))}
            </select>
          </label>
          <label>
            Role
            <select
              value={editRole}
              onChange={(e) => setEditRole(e.target.value)}
            >
              {["maintenance", "management_admin", "super_admin"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Department
            <select
              value={editDepartment}
              required={editRole === "maintenance"}
              onChange={(e) => setEditDepartment(e.target.value)}
            >
              <option value="">Choose department</option>
              {departments.data?.items
                .filter((v: any) => v.active)
                .map((v: any) => (
                  <option key={v._id} value={v._id}>
                    {v.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Reset password (optional)
            <input
              type="password"
              autoComplete="new-password"
              minLength={14}
              maxLength={128}
              value={editPassword}
              onChange={(e) => setEditPassword(e.target.value)}
            />
          </label>
        </div>
        <p className="meta">
          Leave the password blank to keep it. You cannot change your own access
          here.
        </p>
        <Button disabled={busy || !editStaff}>Update staff access</Button>
      </form>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await post("/admin/staff", {
              name,
              email,
              password,
              role,
              departmentId: department || undefined,
            });
            setPassword("");
            setName("");
            setEmail("");
            await staff.reload();
            setMessage(
              "Staff account created. Share credentials through your approved secure channel.",
            );
          } catch (e: any) {
            setMessage(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Create staff account</h2>
        <div className="two-column">
          <label>
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={2}
              required
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          <label>
            Initial password (at least 14 characters)
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={14}
              maxLength={128}
              autoComplete="new-password"
              required
            />
          </label>
          <label>
            Role
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              {["maintenance", "management_admin", "super_admin"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Department
            <select
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              required={role === "maintenance"}
            >
              <option value="">Choose department</option>
              {departments.data?.items
                .filter((v: any) => v.active)
                .map((v: any) => (
                  <option key={v._id} value={v._id}>
                    {v.name}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <Button disabled={busy}>Create staff account</Button>
      </form>
      <section className="panel">
        <h2>Staff directory</h2>
        {staff.error && <DataError error={staff.error} reload={staff.reload} />}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>State</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {staff.data?.items.map((item: any) => (
                <tr key={item.id}>
                  <td>
                    {item.name}
                    <small>{item.email}</small>
                  </td>
                  <td>{item.role}</td>
                  <td>{item.active ? "Active" : "Inactive"}</td>
                  <td>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await patch("/admin/staff/" + item.id, {
                            active: !item.active,
                          });
                          await staff.reload();
                        } catch (e: any) {
                          setMessage(e.message);
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {item.active ? "Deactivate" : "Activate"}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await patch("/admin/settings", { retentionDays: days });
            setMessage(
              "Retention policy saved. Cleanup still requires an approved operational action.",
            );
          } catch (e: any) {
            setMessage(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>Retention policy</h2>
        <p>
          The retention command is a dry-run inventory. It never deletes records
          automatically.
        </p>
        <label>
          Retention period in days
          <input
            type="number"
            min={30}
            max={3650}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            required
          />
        </label>
        <Button disabled={busy}>Save policy</Button>
      </form>
    </>
  );
}

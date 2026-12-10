"use client";

import { useEffect, useState } from "react";
import {
  AnalyticsResponse,
  ApplicationItem,
  ImportResult,
  IncidentItem,
  LogItem,
  TopErrorItem,
  fetchAnalytics,
  fetchApplications,
  fetchIncidents,
  fetchLogs,
  fetchTopErrors,
  loginUser,
  updateIncidentStatus,
  uploadLogBatch,
} from "@/lib/api";

const PAGE_SIZE = 50;

const LEVEL_STYLES: Record<string, string> = {
  INFO: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  WARN: "bg-yellow-500/15 text-yellow-300 border-yellow-500/30",
  ERROR: "bg-red-500/15 text-red-300 border-red-500/30",
  FATAL: "bg-purple-500/15 text-purple-300 border-purple-500/30",
};

const STATUS_STYLES: Record<string, string> = {
  OPEN: "bg-red-500/15 text-red-300 border-red-500/30",
  ACKNOWLEDGED: "bg-yellow-500/15 text-yellow-300 border-yellow-500/30",
  RESOLVED: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
};

export default function DashboardPage() {
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [topErrors, setTopErrors] = useState<TopErrorItem[]>([]);
  const [applications, setApplications] = useState<ApplicationItem[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [totalLogs, setTotalLogs] = useState(0);

  const [levelFilter, setLevelFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("dev@opspilot.io");
  const [password, setPassword] = useState("Password123!");
  const [authError, setAuthError] = useState<string | null>(null);

  const [selectedAppId, setSelectedAppId] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<ImportResult | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchAll() {
      try {
        const [analyticsData, appsData, incidentsData, logsData, topErrorsData] =
          await Promise.all([
            fetchAnalytics(),
            fetchApplications(),
            fetchIncidents(),
            fetchLogs({
              level: levelFilter,
              search: searchQuery,
              limit: PAGE_SIZE,
              offset: page * PAGE_SIZE,
            }),
            fetchTopErrors(5),
          ]);
        if (cancelled) return;
        setErrorMsg(null);
        setAnalytics(analyticsData);
        setApplications(appsData);
        setSelectedAppId((prev) => prev || appsData[0]?.application_id || "");
        setIncidents(incidentsData);
        setLogs(logsData.items);
        setTotalLogs(logsData.total);
        setTopErrors(topErrorsData);
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to connect to OpsPilot API");
      }
    }

    fetchAll();
    return () => {
      cancelled = true;
    };
  }, [levelFilter, searchQuery, page, refreshTick]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    try {
      setAuthError(null);
      const accessToken = await loginUser(email, password);
      setToken(accessToken);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Login failed");
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!token) {
      setAuthError("Sign in above to upload log files.");
      return;
    }
    if (!selectedAppId || !selectedFile) {
      setErrorMsg("Select an application and a .log file first.");
      return;
    }

    try {
      setUploading(true);
      setErrorMsg(null);
      const text = await selectedFile.text();
      const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
      const result = await uploadLogBatch(selectedAppId, selectedFile.name, lines, token);
      setUploadResult(result);
      setPage(0);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function handleIncidentAction(incidentId: string, nextStatus: string) {
    if (!token) {
      setAuthError("Sign in above to update incident status.");
      return;
    }
    try {
      await updateIncidentStatus(incidentId, nextStatus, token);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Update failed");
    }
  }

  const totalIngested = analytics
    ? Object.values(analytics.logs_by_level).reduce((acc, n) => acc + n, 0)
    : 0;
  const errorCount =
    (analytics?.logs_by_level.ERROR ?? 0) + (analytics?.logs_by_level.FATAL ?? 0);
  const totalPages = Math.max(1, Math.ceil(totalLogs / PAGE_SIZE));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6 md:p-10">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Header & Quick Auth */}
        <header className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">OpsPilot</h1>
            <p className="text-sm text-slate-400">
              Log Ingestion, Error Analytics & Incident Triage
            </p>
          </div>

          {token ? (
            <div className="flex items-center gap-3 text-sm">
              <span className="px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Signed in ({email})
              </span>
              <button
                onClick={() => setToken(null)}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
              >
                Sign out
              </button>
            </div>
          ) : (
            <form onSubmit={handleLogin} className="flex flex-wrap items-center gap-2 text-sm">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                required
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="px-3 py-1.5 rounded bg-slate-900 border border-slate-700 text-slate-100"
                required
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white font-medium"
              >
                Sign in
              </button>
            </form>
          )}
        </header>

        {authError && (
          <div className="p-3 rounded bg-yellow-500/15 border border-yellow-500/30 text-yellow-200 text-sm">
            {authError}
          </div>
        )}
        {errorMsg && (
          <div className="p-3 rounded bg-red-500/15 border border-red-500/30 text-red-200 text-sm">
            {errorMsg}
          </div>
        )}

        {/* Analytics Summary Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800">
            <p className="text-xs uppercase tracking-wider text-slate-400">Total Logs Ingested</p>
            <p className="mt-2 text-3xl font-semibold text-white">
              {totalIngested.toLocaleString()}
            </p>
          </div>
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800">
            <p className="text-xs uppercase tracking-wider text-slate-400">Error / Fatal Logs</p>
            <p className="mt-2 text-3xl font-semibold text-red-400">
              {errorCount.toLocaleString()}
            </p>
          </div>
          <div className="p-5 rounded-xl bg-slate-900 border border-slate-800">
            <p className="text-xs uppercase tracking-wider text-slate-400">Open Incidents</p>
            <p className="mt-2 text-3xl font-semibold text-amber-400">
              {analytics?.open_incidents ?? 0}
            </p>
          </div>
        </section>

        {/* Top Recurring Errors */}
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Top Recurring Errors</h2>
            <span className="text-xs text-slate-400">Click an error to filter Log Explorer</span>
          </div>

          {topErrors.length === 0 ? (
            <p className="text-sm text-slate-400">No recurring errors detected.</p>
          ) : (
            <div className="space-y-2.5">
              {topErrors.map((err) => {
                const maxCount = topErrors[0]?.occurrences || 1;
                const widthPct = Math.max(6, Math.round((err.occurrences / maxCount) * 100));
                return (
                  <button
                    key={err.message}
                    type="button"
                    onClick={() => {
                      setLevelFilter("ERROR");
                      setSearchQuery(err.message);
                      setPage(0);
                    }}
                    className="w-full text-left p-3 rounded-lg bg-slate-950/70 hover:bg-slate-800/60 border border-slate-800 transition space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-mono text-xs text-slate-200 truncate">
                        {err.message}
                      </span>
                      <span className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded bg-red-500/15 text-red-300 border border-red-500/30">
                        {err.occurrences.toLocaleString()}x
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-red-500/70 rounded-full"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Log File Upload */}
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">Ingest Log File</h2>
          <form onSubmit={handleUpload} className="flex flex-wrap items-center gap-3 text-sm">
            <select
              value={selectedAppId}
              onChange={(e) => setSelectedAppId(e.target.value)}
              className="px-3 py-1.5 rounded bg-slate-950 border border-slate-700 text-slate-100"
            >
              {applications.length === 0 && <option value="">No applications found</option>}
              {applications.map((app) => (
                <option key={app.application_id} value={app.application_id}>
                  {app.name} ({app.environment})
                </option>
              ))}
            </select>

            <input
              type="file"
              accept=".log,.txt"
              onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              className="text-slate-300 file:mr-3 file:px-3 file:py-1.5 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200 hover:file:bg-slate-700"
            />

            <button
              type="submit"
              disabled={uploading}
              className="px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium"
            >
              {uploading ? "Ingesting..." : "Upload & Ingest"}
            </button>
          </form>

          {uploadResult && (
            <div className="p-3 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 text-sm">
              Ingest complete — Accepted: <strong>{uploadResult.accepted}</strong>, Duplicates:{" "}
              <strong>{uploadResult.duplicates}</strong>, Rejected:{" "}
              <strong>{uploadResult.rejected}</strong>
              {uploadResult.incident_created && " • New incident triggered!"}
            </div>
          )}
        </section>

        {/* Incidents Panel */}
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-white">Incidents</h2>
            <button
              onClick={() => setRefreshTick((t) => t + 1)}
              className="text-xs px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              Refresh
            </button>
          </div>

          {incidents.length === 0 ? (
            <p className="text-sm text-slate-400">No incidents detected.</p>
          ) : (
            <div className="space-y-3">
              {incidents.map((inc) => (
                <div
                  key={inc.incident_id}
                  className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-lg bg-slate-950/70 border border-slate-800"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs px-2 py-0.5 rounded border ${
                          STATUS_STYLES[inc.status] ?? "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {inc.status}
                      </span>
                      <span className="text-xs font-medium text-slate-400">
                        Severity: {inc.severity}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-100">{inc.title}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(inc.created_at).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {inc.status === "OPEN" && (
                      <button
                        onClick={() => handleIncidentAction(inc.incident_id, "ACKNOWLEDGED")}
                        className="text-xs px-3 py-1.5 rounded bg-amber-600/80 hover:bg-amber-500 text-white"
                      >
                        Acknowledge
                      </button>
                    )}
                    {inc.status !== "RESOLVED" && (
                      <button
                        onClick={() => handleIncidentAction(inc.incident_id, "RESOLVED")}
                        className="text-xs px-3 py-1.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-white"
                      >
                        Resolve
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Log Explorer */}
        <section className="rounded-xl bg-slate-900 border border-slate-800 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-white">
              Log Explorer{" "}
              <span className="text-sm font-normal text-slate-400">
                (showing {logs.length} of {totalLogs.toLocaleString()})
              </span>
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(0);
                }}
                placeholder="Search log messages..."
                className="px-3 py-1.5 text-sm rounded bg-slate-950 border border-slate-700 text-slate-100 w-56"
              />
              <select
                value={levelFilter}
                onChange={(e) => {
                  setLevelFilter(e.target.value);
                  setPage(0);
                }}
                className="px-3 py-1.5 text-sm rounded bg-slate-950 border border-slate-700 text-slate-100"
              >
                <option value="ALL">All Levels</option>
                <option value="INFO">INFO</option>
                <option value="WARN">WARN</option>
                <option value="ERROR">ERROR</option>
                <option value="FATAL">FATAL</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase">
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Level</th>
                  <th className="py-2">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 font-mono text-xs">
                {logs.map((log) => (
                  <tr key={log.log_id} className="hover:bg-slate-800/40">
                    <td className="py-2.5 pr-4 text-slate-400 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded border text-[11px] ${
                          LEVEL_STYLES[log.level] ?? "bg-slate-800 text-slate-300"
                        }`}
                      >
                        {log.level}
                      </span>
                    </td>
                    <td className="py-2.5 text-slate-200 break-all">{log.message}</td>
                  </tr>
                ))}
                {logs.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-6 text-center text-slate-500 font-sans">
                      No logs match your filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-sm">
            <span className="text-slate-400">
              Page {page + 1} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={page === 0}
                className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
              >
                Previous
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={page + 1 >= totalPages}
                className="px-3 py-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200"
              >
                Next
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
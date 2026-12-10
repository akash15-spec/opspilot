"use client";

import { useEffect, useState } from "react";
import {
  AnalyticsResponse,
  IncidentItem,
  LogItem,
  fetchAnalytics,
  fetchIncidents,
  fetchLogs,
  loginUser,
  updateIncidentStatus,
} from "@/lib/api";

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
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [totalLogs, setTotalLogs] = useState(0);

  const [levelFilter, setLevelFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("dev@opspilot.io");
  const [password, setPassword] = useState("Password123!");
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchAll() {
      try {
        const [analyticsData, incidentsData, logsData] = await Promise.all([
          fetchAnalytics(),
          fetchIncidents(),
          fetchLogs({ level: levelFilter, search: searchQuery, limit: 50, offset: 0 }),
        ]);
        if (cancelled) return;
        setErrorMsg(null);
        setAnalytics(analyticsData);
        setIncidents(incidentsData);
        setLogs(logsData.items);
        setTotalLogs(logsData.total);
      } catch (err) {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : "Failed to connect to OpsPilot API");
      }
    }

    fetchAll();
    return () => {
      cancelled = true;
    };
  }, [levelFilter, searchQuery, refreshTick]);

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
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search log messages..."
                className="px-3 py-1.5 text-sm rounded bg-slate-950 border border-slate-700 text-slate-100 w-56"
              />
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value)}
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
        </section>
      </div>
    </div>
  );
}
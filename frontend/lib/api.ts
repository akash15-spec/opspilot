const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface AnalyticsResponse {
  logs_by_level: Record<string, number>;
  open_incidents: number;
}

export interface LogItem {
  log_id: string;
  level: string;
  message: string;
  timestamp: string;
}

export interface LogsResponse {
  total: number;
  items: LogItem[];
}

export interface IncidentItem {
  incident_id: string;
  title: string;
  severity: string;
  status: string;
  created_at: string;
}

export interface ApplicationItem {
  application_id: string;
  name: string;
  environment: string;
}

export interface ImportResult {
  accepted: number;
  rejected: number;
  duplicates: number;
  incident_created: boolean;
}

export async function fetchAnalytics(): Promise<AnalyticsResponse> {
  const res = await fetch(`${API_BASE}/analytics`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch analytics");
  return res.json();
}

export async function fetchApplications(): Promise<ApplicationItem[]> {
  const res = await fetch(`${API_BASE}/applications`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch applications");
  return res.json();
}

export async function fetchLogs(params: {
  level?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<LogsResponse> {
  const qs = new URLSearchParams();
  if (params.level && params.level !== "ALL") qs.set("level", params.level);
  if (params.search) qs.set("search", params.search);
  qs.set("limit", String(params.limit ?? 50));
  qs.set("offset", String(params.offset ?? 0));

  const res = await fetch(`${API_BASE}/logs?${qs.toString()}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch logs");
  return res.json();
}

export async function fetchIncidents(): Promise<IncidentItem[]> {
  const res = await fetch(`${API_BASE}/incidents`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch incidents");
  return res.json();
}

export async function loginUser(email: string, password: string): Promise<string> {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error("Invalid email or password");
  const data = await res.json();
  return data.access_token;
}

export async function uploadLogBatch(
  applicationId: string,
  datasetName: string,
  lines: string[],
  token: string
): Promise<ImportResult> {
  const res = await fetch(`${API_BASE}/imports`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      application_id: applicationId,
      dataset_name: datasetName,
      lines,
    }),
  });
  if (!res.ok) throw new Error("Failed to ingest log file (sign in required)");
  return res.json();
}

export async function updateIncidentStatus(
  incidentId: string,
  status: string,
  token: string
): Promise<void> {
  const res = await fetch(`${API_BASE}/incidents/${incidentId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  if (!res.ok) throw new Error("Failed to update incident (sign in required)");
}
export interface TopErrorItem {
  message: string;
  occurrences: number;
}

export async function fetchTopErrors(limit = 5): Promise<TopErrorItem[]> {
  const res = await fetch(`${API_BASE}/analytics/top-errors?limit=${limit}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to fetch top errors");
  return res.json();
}
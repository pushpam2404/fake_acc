import axios from "axios";
import type { AccountFeatures, AnalyzeResponse, BatchResult, SessionStatus, Case, CaseSummary, CaseReport, CaseCreate, CaseStatus } from "./types";

const API_BASE = import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? "http://localhost:8000" : "");

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 60_000, // 60s default — URL scan may take time
});

/** Readable message from a failed request: the API's `detail` if it sent one, else `fallback`. */
export function errMsg(e: unknown, fallback: string): string {
  if (axios.isAxiosError(e)) {
    const data: unknown = e.response?.data;
    if (typeof data === "object" && data !== null && "detail" in data && typeof data.detail === "string" && data.detail) {
      return data.detail;
    }
  }
  return fallback;
}

export async function analyzeCsv(file: File): Promise<Array<BatchResult>> {
  const form = new FormData();
  form.append("file", file);
  const res = await api.post<{ results: Array<BatchResult> }>("/analyze/batch/csv", form, {
    headers: { "Content-Type": "multipart/form-data" },
    // A sleeping free server takes about a minute to wake before it reads the first row.
    timeout: 180_000,
  });
  return res.data.results;
}

export async function analyzeAccount(
  features: AccountFeatures
): Promise<AnalyzeResponse> {
  const res = await api.post<AnalyzeResponse>("/analyze", features);
  return res.data;
}

export async function analyzeUrl(url: string): Promise<AnalyzeResponse> {
  const res = await api.post<AnalyzeResponse>("/analyze/url", { url });
  return res.data;
}

export async function downloadReport(
  username: string,
  features: AccountFeatures,
  prediction: AnalyzeResponse
): Promise<Blob> {
  const res = await api.post<Blob>("/analyze/report", { username, features, prediction }, {
    responseType: "blob"
  });
  return res.data;
}

export async function checkHealth(): Promise<{ status: string; message: string }> {
  const res = await api.get<{ status: string; message: string }>("/health", { timeout: 4000 });
  return res.data;
}

// ── Session Management ──────────────────────────────────────────────────────

export async function getSessionStatus(): Promise<SessionStatus> {
  const res = await api.get<SessionStatus>("/session/status", { timeout: 4000 });
  return res.data;
}

export async function captureSession(
  platform: "twitter" | "instagram" | "facebook"
): Promise<{ status: string; platform: string; cookies_saved: number; message: string }> {
  // Uses a separate axios instance with a 4-minute timeout
  // (user has up to 3 minutes to log in manually in the Chromium window)
  const res = await axios.post<{ status: string; platform: string; cookies_saved: number; message: string }>(
    `${API_BASE}/session/capture`,
    { platform },
    {
      headers: { "Content-Type": "application/json" },
      timeout: 240_000, // 4 minutes
    }
  );
  return res.data;
}

export async function revokeSession(
  platform: "twitter" | "instagram" | "facebook"
): Promise<{ status: string; platform: string; message: string }> {
  const res = await api.post<{ status: string; platform: string; message: string }>("/session/revoke", { platform });
  return res.data;
}

export async function importSession(
  platform: "twitter" | "instagram" | "facebook",
  data: unknown
): Promise<{ status: string; platform: string; cookies_saved: number; message: string }> {
  const res = await api.post<{ status: string; platform: string; cookies_saved: number; message: string }>("/session/import", { platform, data });
  return res.data;
}


// ── Case Management (Escalation Module) ─────────────────────────────────────

export async function getCases(): Promise<Array<Case>> {
  const res = await api.get<Array<Case>>("/cases");
  return res.data;
}

export async function getCaseSummary(): Promise<CaseSummary> {
  const res = await api.get<CaseSummary>("/cases/summary");
  return res.data;
}

export async function getCaseReport(id: string): Promise<CaseReport> {
  const res = await api.get<CaseReport>(`/cases/${id}/report`);
  return res.data;
}

export async function updateCaseStatus(
  id: string,
  status: CaseStatus,
  reviewed_by?: string
): Promise<Case> {
  const res = await api.patch<Case>(`/cases/${id}/status`, { status, reviewed_by });
  return res.data;
}

export async function createCase(payload: CaseCreate): Promise<Case> {
  const res = await api.post<Case>("/cases", payload);
  return res.data;
}

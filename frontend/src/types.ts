export interface AccountFeatures {
  followers: number;
  following: number;
  /** Everything from here on may be left out. The model treats that as unknown, not as 0. */
  post_count?: number;
  verified?: number;
  description_length?: number;
  account_age_days?: number;
  has_profile_pic?: number;
  bio_length?: number;
  username?: string;
  platform?: "auto" | "twitter" | "meta";
}

/** What a link scan read off the page. null means the page didn't show it. */
export type ReadFeatures = { [K in keyof AccountFeatures]: AccountFeatures[K] | null };

export interface PostMediaItem {
  id: string;
  thumbnail_url: string;
  caption: string;
  likes?: number;
  comments?: number;
  timestamp?: string;
}

export interface ContentAnalysis {
  content_risk_score: number;
  phishing_threat_level: "LOW" | "MODERATE" | "ELEVATED" | "CRITICAL";
  phishing_indicators: Array<string>;
  caption_similarity: {
    similarity_score: number;
    verdict: string;
    is_repetitive: boolean;
    method: string;
  };
  outbound_link_audit: {
    url?: string | null;
    risk_level: string;
    is_shortened: boolean;
    flag?: string | null;
  };
  has_avatar: boolean;
  forensic_reasons: Array<string>;
  posts_analyzed: number;
}

export interface AnalyzeResponse {
  platform: "twitter" | "meta" | string;
  risk_score: number;
  classification: "REAL" | "SUSPICIOUS" | "FAKE";
  confidence: number;
  reasons: Array<string>;
  username?: string;
  display_name?: string;
  content_analysis?: ContentAnalysis;
  posts?: Array<PostMediaItem>;
  avatar_url?: string;
  bio?: string;
  external_url?: string;
  multimodal_risk_score?: number;
}

interface ScannedPage {
  username: string;
  raw_features: ReadFeatures;
}

/** A link scan. Without both followers and following there is no verdict, only what was read. */
export type UrlScan = ScannedPage & (AnalyzeResponse | { platform: "twitter" | "meta"; classification: null });

export interface PresetAccount {
  id: string;
  name: string;
  platform: "twitter" | "meta";
  description: string;
  features: AccountFeatures;
}

export interface PlatformSessionInfo {
  connected: boolean;
  captured_at: string | null;
  cookies_count: number;
}

export interface SessionStatus {
  twitter: PlatformSessionInfo;
  instagram: PlatformSessionInfo;
  facebook: PlatformSessionInfo;
  can_connect: boolean;
}

// ── Escalation & Case Management ────────────────────────────────────────────

export type CaseStatus =
  | 'FLAGGED'
  | 'UNDER_REVIEW'
  | 'REPORT_SENT'
  | 'TAKEDOWN_CONFIRMED';

export interface Case {
  id: string;
  platform: 'twitter' | 'meta';
  handle: string;
  risk_score: number;
  classification: 'FAKE' | 'SUSPICIOUS';
  reasons: Array<string>;
  status: CaseStatus;
  created_at: string;   // ISO-8601
  updated_at: string;   // ISO-8601
  reviewed_by: string | null;
  report_generated: boolean;
}

export interface CaseSummary {
  total_flagged: number;
  pending_review: number;
  reports_sent: number;
  takedowns_confirmed: number;
  avg_time_to_takedown_hours: number | null;
}

export interface CaseReport {
  case_id: string;
  platform: string;
  handle: string;
  risk_score: number;
  classification: string;
  reasons: Array<string>;
  evidence_summary: string;
  legal_basis: string;
  generated_at: string;
  status: string;
}

export interface CaseCreate {
  platform: 'twitter' | 'meta';
  handle: string;
  risk_score: number;
  classification: 'FAKE' | 'SUSPICIOUS';
  reasons: Array<string>;
}

export interface BatchResult extends AnalyzeResponse {
  account_id: string;
  error?: string;
  escalated?: boolean;
}

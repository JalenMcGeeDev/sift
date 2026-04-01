// Shared types for Supabase Edge Functions
// Mirrors the DB schema for use in TypeScript

export type ContentType = 'article' | 'video' | 'podcast';

export type InterestCategory =
  | 'science'
  | 'technology'
  | 'culture'
  | 'philosophy'
  | 'design'
  | 'politics'
  | 'health'
  | 'history'
  | 'art'
  | 'business';

export type CandidateStatus = 'pending' | 'approved' | 'rejected' | 'published';

export interface ContentSource {
  id: string;
  name: string;
  feed_url: string;
  source_type: 'rss' | 'youtube' | 'podcast' | 'hackernews' | 'reddit' | 'wikipedia' | 'devto' | 'arxiv' | 'semantic_scholar';
  category: InterestCategory;
  enabled: boolean;
  last_polled: string | null;
}

export interface FindCandidate {
  id: string;
  title: string;
  url: string;
  content_type: ContentType;
  source_name: string;
  category: InterestCategory;
  summary: string | null;
  quality_score: number | null;
  prompts: string[];
  status: CandidateStatus;
  webview_ok: boolean | null;
  rejection_reason: string | null;
  source_feed_url: string | null;
  raw_content: string | null;
  created_at: string;
}

export interface Find {
  id: string;
  title: string;
  url: string;
  content_type: ContentType;
  thumbnail_url: string | null;
  source_name: string;
  category: InterestCategory;
  prompts: string[];
  webview_verified: boolean;
  created_at: string;
}

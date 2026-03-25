export const CONTENT_TYPES = {
  article: { icon: '◉', label: 'Article', color: 'article' as const },
  video: { icon: '▶', label: 'Video', color: 'video' as const },
  podcast: { icon: '◎', label: 'Podcast', color: 'podcast' as const },
  paper: { icon: '◈', label: 'Paper', color: 'paper' as const },
  tool: { icon: '⬡', label: 'Tool', color: 'tool' as const },
} as const;

export type ContentType = keyof typeof CONTENT_TYPES;

export type FindStatus = 'new' | 'pinned' | 'dismissed' | 'expired';

export type TopicMemberRole = 'owner' | 'member';

export type ShareStatus = 'pending' | 'pinned' | 'dismissed';

export type NotificationType =
  | 'new_finds'
  | 'find_shared'
  | 'topic_forked'
  | 'trending_find'
  | 'weekly_digest';

export type SourceType =
  | 'rss'
  | 'youtube'
  | 'reddit'
  | 'hackernews'
  | 'podcast'
  | 'semantic_scholar';

// ---------- Database row types ----------

export interface Profile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
  onboarding_completed: boolean;
  preferred_content_types: ContentType[];
  created_at: string;
}

// ---------- Topic catalog (curated onboarding interests) ----------

export type TopicDomain = 'tech' | 'science' | 'business' | 'creative' | 'lifestyle' | 'general';

export interface TopicCatalogItem {
  id: string;
  name: string;
  description: string;
  emoji: string;
  domain: TopicDomain;
  sort_order: number;
  is_active: boolean;
  created_at: string;
}

// ---------- Canonical find (global content) ----------

export interface CanonicalFind {
  id: string;
  url: string;
  title: string;
  source_name: string;
  source_url: string | null;
  published_at: string | null;
  content_type: ContentType;
  ai_summary: string | null;
  embedding: number[] | null;
  duration: number | null;
  abstract: string | null;
  citation_count: number | null;
  created_at: string;
  updated_at: string;
}

// ---------- Topic-find link (many-to-many) ----------

export interface TopicFind {
  topic_id: string;
  find_id: string;
  relevance_score: number;
  quality_score: number;
  match_reason: Record<string, unknown>;
  first_seen_at: string;
  surfaced_by: string | null;
}

// ---------- Per-user state on a topic-find pair ----------

export interface TopicFindState {
  topic_id: string;
  find_id: string;
  user_id: string;
  status: FindStatus;
  reviewed_at: string | null;
  boosted: boolean;
  notes: string | null;
}

// ---------- User topic selection ----------

export interface UserTopicSelection {
  id: string;
  user_id: string;
  topic_id: string;
  catalog_id: string | null;
  is_custom: boolean;
  display_order: number;
  created_at: string;
}

export interface Topic {
  id: string;
  user_id: string;
  name: string;
  description: string;
  embedding: number[] | null;
  is_public: boolean;
  is_collaborative: boolean;
  source_config: Record<string, unknown>;
  refresh_frequency: 'daily' | 'twice_daily' | 'weekly';
  forked_from: string | null;
  fork_count: number;
  created_at: string;
  updated_at: string;
}

export interface Find {
  id: string;
  topic_id: string;
  type: ContentType;
  title: string;
  url: string;
  source_name: string;
  source_url: string | null;
  published_at: string | null;
  ai_summary: string | null;
  embedding: number[] | null;
  relevance_score: number;
  quality_score: number;
  duration: number | null; // seconds, for video/podcast
  abstract: string | null; // for papers
  citation_count: number | null; // for papers
  status: FindStatus;
  surfaced_by: string | null; // user_id for collaborative topics
  created_at: string;
  reviewed_at: string | null;
}

export interface TopicMember {
  topic_id: string;
  user_id: string;
  role: TopicMemberRole;
  joined_at: string;
}

export interface TopicSource {
  id: string;
  topic_id: string;
  source_type: SourceType;
  config: Record<string, unknown>; // e.g. { feed_url, channel_id, subreddit }
  enabled: boolean;
  last_pulled_at: string | null;
}

export interface Follow {
  follower_id: string;
  topic_id: string;
  created_at: string;
}

export interface Share {
  id: string;
  from_user_id: string;
  to_user_id: string;
  find_id: string;
  target_topic_id: string | null;
  message: string | null;
  status: ShareStatus;
  created_at: string;
}

export interface Boost {
  find_id: string;
  user_id: string;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  payload: Record<string, unknown>;
  read: boolean;
  created_at: string;
}

export interface PushToken {
  id: string;
  user_id: string;
  token: string;
  platform: 'ios' | 'android';
  created_at: string;
}

// ---------- Joined / computed types ----------

export interface TopicWithCounts extends Topic {
  find_count: number;
  pinned_count: number;
  new_count: number;
  member_count: number;
}

export interface FindWithTopic extends Find {
  topic: Pick<Topic, 'id' | 'name'>;
}

// Canonical find joined with topic-level scores and user state
export interface TopicFindRow extends CanonicalFind {
  relevance_score: number;
  quality_score: number;
  status: FindStatus;
  reviewed_at: string | null;
}

export interface ProfileWithTopics extends Profile {
  topics: TopicWithCounts[];
}

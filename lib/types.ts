// ---- Content Types ----

export const CONTENT_TYPES = {
  article: { icon: '◉', label: 'Article', color: 'article' as const },
  video: { icon: '▶', label: 'Video', color: 'video' as const },
  podcast: { icon: '🎙', label: 'Podcast', color: 'podcast' as const },
} as const;

export type ContentType = keyof typeof CONTENT_TYPES;

// ---- Interest Category Metadata ----

export const CATEGORY_META: Record<InterestCategory, { emoji: string; label: string }> = {
  science:     { emoji: '🔬', label: 'Science' },
  technology:  { emoji: '💻', label: 'Technology' },
  culture:     { emoji: '🎭', label: 'Culture' },
  philosophy:  { emoji: '🤔', label: 'Philosophy' },
  design:      { emoji: '🎨', label: 'Design' },
  politics:    { emoji: '🏛️', label: 'Politics' },
  health:      { emoji: '🧬', label: 'Health' },
  history:     { emoji: '📜', label: 'History' },
  art:         { emoji: '🖼️', label: 'Art' },
  business:    { emoji: '📊', label: 'Business' },
};

// ---- Interest Taxonomy ----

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

export interface SubInterest {
  id: string;
  name: string;
  category: InterestCategory;
}

export interface Interest {
  id: string;
  name: string;
  category: InterestCategory;
  emoji: string;
  subInterests?: SubInterest[];
}

// ---- Profile ----

export interface Profile {
  id: string;
  first_name: string;
  last_name: string;
  phone_number: string | null;
  avatar_url: string | null;
  bio: string | null;
  interests: string[]; // interest IDs
  reputation_score: number;
  is_access_gated: boolean;
  onboarding_completed: boolean;
  groups_intro_seen: boolean;
  created_at: string;
}

// ---- Finds ----

export interface Find {
  id: string;
  title: string;
  url: string;
  content_type: ContentType;
  thumbnail_url: string | null;
  source_name: string;
  category: InterestCategory;
  prompts: string[];
  delivered_at: string;
  chat_closes_at: string; // 48hr from delivered_at
}

// ---- Group & Chat ----

export interface FindGroupMember {
  id: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
}

export interface FindGroup {
  id: string;
  find_id: string;
  members: FindGroupMember[];
  created_at: string;
  closes_at: string;
  is_closed: boolean;
}

export interface GroupMessage {
  id: string;
  group_id: string;
  user_id: string | null;
  content: string;
  prompt_index: number | null; // which prompt this responds to, null for free replies
  reply_to_id: string | null;
  created_at: string;
  updated_at?: string | null;
  upvotes: number;
  downvotes: number;
  user_vote: 'up' | 'down' | null; // current user's vote on this message
  reactions?: ReactionSummary[];
  reply_to?: { content: string; user_id: string | null } | null;
}

// ---- Reactions ----

export const REACTION_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '👎'] as const;
export type ReactionEmoji = (typeof REACTION_EMOJI)[number];

export interface ReactionRow {
  id: string;
  message_id: string;
  user_id: string;
  emoji: ReactionEmoji;
  created_at: string;
}

/** Aggregated reaction summary attached to a message */
export interface ReactionSummary {
  emoji: ReactionEmoji;
  count: number;
  includesUser: boolean;
}

// ---- Voting ----

export interface PostSessionVote {
  group_id: string;
  voter_id: string;
  target_id: string;
  vote: 'up' | 'down';
}

// ---- Past Sessions ----

export interface PastGroupSession {
  id: string;
  find: Find;
  group: FindGroup;
  responded_prompts: number;
  date: string;
}

// ---- Solo Reflections ----

export interface Reflection {
  id: string;
  findId: string;
  promptIndex: number;
  text: string;
  audioUri?: string;
  audioDuration?: number;
  createdAt: string;
}

// ---- Connections ----

export interface Connection {
  id: string;
  user_id: string;
  connected_user_id: string;
  connected_user: FindGroupMember;
  session_id: string;
  status: 'pending' | 'accepted';
  created_at: string;
}

// ---- Friendships ----

export interface Friendship {
  id: string;
  user_id: string;
  friend_id: string;
  status: 'pending' | 'accepted' | 'blocked';
  created_at: string;
  friend?: Profile; // populated via join
}

// ---- Personal Groups & Chat ----

export interface PersonalGroup {
  id: string;
  find_id: string;
  creator_id: string;
  members: PersonalGroupMember[];
  created_at: string;
}

export interface PersonalGroupMember {
  id: string;
  first_name: string;
  last_name: string;
  avatar_url: string | null;
  invite_status: 'pending' | 'joined';
}

export interface PersonalMessage {
  id: string;
  group_id: string;
  user_id: string | null;
  content: string;
  prompt_index: number | null;
  reply_to_id: string | null;
  created_at: string;
  updated_at?: string | null;
  upvotes: number;
  downvotes: number;
  reactions?: ReactionSummary[];
  reply_to?: { content: string; user_id: string | null } | null;
  user_vote: 'up' | 'down' | null;
}

// ---- Personal Find Delivery ----

export interface PersonalFindDelivery {
  id: string;
  user_id: string;
  find_id: string;
  delivered_at: string;
}

// ---- Friend Invite (off-app users) ----

export interface FriendInvite {
  id: string;
  friend_group_id: string;
  phone_number: string;
  invite_code: string;
  invited_by: string;
  used_by: string | null;
  created_at: string;
  expires_at: string | null;
}

// ---- Past Sessions (personal variant) ----

export interface PersonalSession {
  id: string;
  find: Find;
  group?: PersonalGroup;
  date: string;
}

// ---- Notifications ----

export type NotificationType =
  | 'new_find'
  | 'group_response'
  | 'vote_received'
  | 'group_closing_soon'
  | 'score_threshold';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  read: boolean;
  created_at: string;
  deep_link: string | null;
}

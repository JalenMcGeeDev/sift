// ============================================================
// Demo data for Find
// ============================================================

import type {
    Find,
    FindGroup,
    FindGroupMember,
    Friendship,
    GroupMessage,
    Interest,
    PastGroupSession,
    PersonalGroup,
    PersonalGroupMember,
    PersonalMessage,
    PersonalSession,
    Profile
} from '@/lib/types';

// ---- Helpers ----
const id = (n: number) => `demo-${n.toString().padStart(4, '0')}`;
const days = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const hours = (n: number) => new Date(Date.now() - n * 3600000).toISOString();
const hoursFromNow = (n: number) => new Date(Date.now() + n * 3600000).toISOString();

// ---- Demo user ----
export const DEMO_USER_ID = 'demo-user-0001';

export const demoProfile: Profile = {
  id: DEMO_USER_ID,
  first_name: 'Jalen',
  last_name: '',
  phone_number: null,
  avatar_url: null,
  bio: 'Curious about technology, philosophy, and how things are made.',
  interests: ['tech-1', 'phil-1', 'design-1', 'science-1'],
  reputation_score: 42,
  is_access_gated: false,
  onboarding_completed: true,
  groups_intro_seen: true,
  created_at: days(30),
};

// ---- Interest catalog ----
export const demoInterests: Interest[] = [
  { id: 'science-1', name: 'Science', category: 'science', emoji: '🔬' },
  { id: 'tech-1', name: 'Technology', category: 'technology', emoji: '💻' },
  { id: 'culture-1', name: 'Culture', category: 'culture', emoji: '🎭' },
  { id: 'phil-1', name: 'Philosophy', category: 'philosophy', emoji: '🤔' },
  { id: 'design-1', name: 'Design', category: 'design', emoji: '🎨' },
  { id: 'politics-1', name: 'Politics', category: 'politics', emoji: '🏛️' },
  { id: 'health-1', name: 'Health', category: 'health', emoji: '🧬' },
  { id: 'history-1', name: 'History', category: 'history', emoji: '📜' },
  { id: 'art-1', name: 'Art', category: 'art', emoji: '🖼️' },
  { id: 'business-1', name: 'Business', category: 'business', emoji: '📊' },
];

// ---- Group members (strangers) ----
export const demoMembers: FindGroupMember[] = [
  { id: 'demo-user-0002', first_name: 'Sarah', last_name: '', avatar_url: null },
  { id: 'demo-user-0003', first_name: 'Marcus', last_name: '', avatar_url: null },
];

// ---- Today's Find ----
export const demoTodayFind: Find = {
  id: id(1),
  title: 'The Case Against Reality: Why Evolution Hid the Truth',
  url: 'https://www.quantamagazine.org/the-evolutionary-argument-against-reality-20160421/',
  content_type: 'article',
  thumbnail_url: null,
  source_name: 'Quanta Magazine',
  category: 'science',
  prompts: [
    'Donald Hoffman argues that evolution favors "fitness payoffs" over accurate perceptions of reality. He uses the desktop metaphor — you don\'t need to understand circuit boards to drag files to the trash. What\'s one area of daily life where you suspect your perception is a useful fiction rather than truth?',
    'Hoffman claims that an organism tuned to see reality as it actually is would be outcompeted by one tuned to see only what\'s useful for survival. Does this feel like a genuine insight or a clever trick of framing? What would change your mind?',
    'The interview contrasts Hoffman\'s view with the common assumption that our senses evolved to be roughly accurate. Think about a time you were confident in your perception of a situation and turned out to be wrong. How does that experience connect to the idea that perception is a "species-specific user interface"?',
    'If Hoffman is right that space, time, and physical objects are constructs of our perceptual interface rather than features of objective reality, what does that imply about the project of science? Can we still trust empirical results?',
  ],
  delivered_at: hours(3),
  chat_closes_at: hoursFromNow(45),
};

// ---- Today's Group ----
export const demoTodayGroup: FindGroup = {
  id: id(100),
  find_id: id(1),
  members: [
    { id: DEMO_USER_ID, first_name: 'Jalen', last_name: '', avatar_url: null },
    ...demoMembers,
  ],
  created_at: hours(3),
  closes_at: hoursFromNow(45),
  is_closed: false,
};

// ---- Chat messages ----
export const demoGroupMessages: GroupMessage[] = [
  {
    id: id(200),
    group_id: id(100),
    user_id: 'demo-user-0002',
    content: 'The desktop metaphor really got me. I think about this with social dynamics all the time — we don\'t see people as they are, we see simplified models that help us navigate social situations efficiently.',
    prompt_index: 0,
    reply_to_id: null,
    created_at: hours(2),
    upvotes: 1,
    downvotes: 0,
    user_vote: null,
    reactions: [
      { emoji: '👍', count: 1, includesUser: true },
      { emoji: '😮', count: 1, includesUser: false },
    ],
    reply_to: null,
  },
  {
    id: id(201),
    group_id: id(100),
    user_id: 'demo-user-0003',
    content: 'Money is the most obvious useful fiction. It\'s just paper and numbers but it shapes almost every decision we make. Evolution didn\'t give us the ability to perceive "economic value" — we built that interface on top of our existing one.',
    prompt_index: 0,
    reply_to_id: id(200),
    created_at: hours(1.5),
    upvotes: 2,
    downvotes: 0,
    user_vote: 'up',
    reactions: [
      { emoji: '❤️', count: 2, includesUser: true },
    ],
    reply_to: {
      content: 'The desktop metaphor really got me. I think about this with social dynamics all the time — we don\'t see people as they are, we see simplified models that help us navigate social situations efficiently.',
      user_id: 'demo-user-0002',
    },
  },
];

// ---- Past sessions ----
export const demoPastSessions: PastGroupSession[] = [
  {
    id: id(300),
    find: {
      id: id(2),
      title: 'Why Time Feels Like It\'s Speeding Up',
      url: 'https://example.com/time-perception',
      content_type: 'article',
      thumbnail_url: null,
      source_name: 'Aeon',
      category: 'philosophy',
      prompts: ['Prompt 1', 'Prompt 2', 'Prompt 3'],
      delivered_at: days(1),
      chat_closes_at: days(0),
    },
    group: {
      id: id(301),
      find_id: id(2),
      members: [
        { id: DEMO_USER_ID, first_name: 'Jalen', last_name: '', avatar_url: null },
        { id: 'demo-user-0004', first_name: 'Nina', last_name: '', avatar_url: null },
        { id: 'demo-user-0005', first_name: 'Tomás', last_name: '', avatar_url: null },
      ],
      created_at: days(1),
      closes_at: days(0),
      is_closed: true,
    },
    responded_prompts: 3,
    date: days(1),
  },
  {
    id: id(302),
    find: {
      id: id(3),
      title: 'How Notion Builds Product',
      url: 'https://example.com/notion-product',
      content_type: 'video',
      thumbnail_url: null,
      source_name: 'YouTube',
      category: 'technology',
      prompts: ['Prompt 1', 'Prompt 2', 'Prompt 3', 'Prompt 4'],
      delivered_at: days(2),
      chat_closes_at: days(1),
    },
    group: {
      id: id(303),
      find_id: id(3),
      members: [
        { id: DEMO_USER_ID, first_name: 'Jalen', last_name: '', avatar_url: null },
        { id: 'demo-user-0006', first_name: 'Ava', last_name: '', avatar_url: null },
        { id: 'demo-user-0007', first_name: 'Kwame', last_name: '', avatar_url: null },
      ],
      created_at: days(2),
      closes_at: days(1),
      is_closed: true,
    },
    responded_prompts: 4,
    date: days(2),
  },
  {
    id: id(304),
    find: {
      id: id(4),
      title: 'The Hidden Life of Trees',
      url: 'https://example.com/hidden-life-trees',
      content_type: 'podcast',
      thumbnail_url: null,
      source_name: 'Radiolab',
      category: 'science',
      prompts: ['Prompt 1', 'Prompt 2', 'Prompt 3'],
      delivered_at: days(4),
      chat_closes_at: days(3),
    },
    group: {
      id: id(305),
      find_id: id(4),
      members: [
        { id: DEMO_USER_ID, first_name: 'Jalen', last_name: '', avatar_url: null },
        { id: 'demo-user-0008', first_name: 'Leila', last_name: '', avatar_url: null },
        { id: 'demo-user-0009', first_name: 'David', last_name: '', avatar_url: null },
      ],
      created_at: days(4),
      closes_at: days(3),
      is_closed: true,
    },
    responded_prompts: 2,
    date: days(4),
  },
];

// ---- Friend members ----
export const demoPersonalMembers: PersonalGroupMember[] = [
  { id: 'demo-user-0010', first_name: 'Alex', last_name: '', avatar_url: null, invite_status: 'joined' },
  { id: 'demo-user-0011', first_name: 'Priya', last_name: '', avatar_url: null, invite_status: 'joined' },
];

// ---- Demo friends list ----
export const demoFriendships: Friendship[] = [
  {
    id: id(400),
    user_id: DEMO_USER_ID,
    friend_id: 'demo-user-0010',
    status: 'accepted',
    created_at: days(14),
    friend: {
      id: 'demo-user-0010',
      first_name: 'Alex',
      last_name: '',
      phone_number: null,
      avatar_url: null,
      bio: 'Runner and reader.',
      interests: ['science-1', 'tech-1'],
      reputation_score: 30,
      is_access_gated: false,
      onboarding_completed: true,
      groups_intro_seen: true,
      created_at: days(30),
    },
  },
  {
    id: id(401),
    user_id: DEMO_USER_ID,
    friend_id: 'demo-user-0011',
    status: 'accepted',
    created_at: days(10),
    friend: {
      id: 'demo-user-0011',
      first_name: 'Priya',
      last_name: '',
      phone_number: null,
      avatar_url: null,
      bio: 'Design and philosophy nerd.',
      interests: ['design-1', 'phil-1'],
      reputation_score: 55,
      is_access_gated: false,
      onboarding_completed: true,
      groups_intro_seen: true,
      created_at: days(25),
    },
  },
];

// ---- Today's Friend Find ----
export const demoTodayPersonalFind: Find = {
  id: id(5),
  title: 'The Friendship Paradox: Why Your Friends Have More Friends Than You',
  url: 'https://www.quantamagazine.org/the-friendship-paradox-20230501/',
  content_type: 'article',
  thumbnail_url: null,
  source_name: 'Quanta Magazine',
  category: 'science',
  prompts: [
    'The friendship paradox states that, on average, your friends have more friends than you do. Scott Feld\'s 1991 proof shows this is a mathematical certainty in most networks. Does knowing this change how you think about your own social circle?',
    'The article connects the friendship paradox to other network effects — popular people appear disproportionately in everyone\'s friend lists. Where else in life do you notice the "majority illusion" at play?',
    'Social media arguably amplifies the friendship paradox by making friend counts visible. Do you think awareness of the paradox makes it less psychologically harmful, or does knowing the math not help?',
  ],
  delivered_at: hours(3),
  chat_closes_at: hoursFromNow(45),
};

// ---- Today's Friend Group ----
export const demoTodayPersonalGroup: PersonalGroup = {
  id: id(500),
  find_id: id(5),
  creator_id: DEMO_USER_ID,
  members: [
    { id: DEMO_USER_ID, first_name: 'Jalen', last_name: '', avatar_url: null, invite_status: 'joined' },
    ...demoPersonalMembers,
  ],
  created_at: hours(2),
};

// ---- Friend chat messages ----
export const demoPersonalMessages: PersonalMessage[] = [
  {
    id: id(600),
    group_id: id(500),
    user_id: 'demo-user-0010',
    content: 'This blew my mind! I always assumed my friends were just more popular than me. Turns out it\'s literally a mathematical inevitability. Makes me feel better honestly.',
    prompt_index: 0,
    reply_to_id: null,
    created_at: hours(1.5),
    upvotes: 1,
    downvotes: 0,
    user_vote: null,
    reactions: [
      { emoji: '😂', count: 1, includesUser: true },
    ],
    reply_to: null,
  },
  {
    id: id(601),
    group_id: id(500),
    user_id: 'demo-user-0011',
    content: 'The "majority illusion" part is what got me. I think about this with trends — what seems like everyone doing something is often just the well-connected people being visible in more feeds.',
    prompt_index: 0,
    reply_to_id: id(600),
    created_at: hours(1),
    upvotes: 2,
    downvotes: 0,
    user_vote: 'up',
    reactions: [
      { emoji: '👍', count: 2, includesUser: false },
      { emoji: '❤️', count: 1, includesUser: true },
    ],
    reply_to: {
      content: 'This blew my mind! I always assumed my friends were just more popular than me. Turns out it\'s literally a mathematical inevitability. Makes me feel better honestly.',
      user_id: 'demo-user-0010',
    },
  },
];

// ---- Past friend sessions ----
export const demoPastPersonalSessions: PersonalSession[] = [
  {
    id: id(700),
    find: {
      id: id(6),
      title: 'Why We Remember: The Science of Memory and the Mind',
      url: 'https://example.com/why-we-remember',
      content_type: 'article',
      thumbnail_url: null,
      source_name: 'The Atlantic',
      category: 'science',
      prompts: ['Prompt 1', 'Prompt 2', 'Prompt 3'],
      delivered_at: days(3),
      chat_closes_at: days(1),
    },
    group: {
      id: id(701),
      find_id: id(6),
      creator_id: DEMO_USER_ID,
      members: [
        { id: DEMO_USER_ID, first_name: 'Jalen', last_name: '', avatar_url: null, invite_status: 'joined' },
        { id: 'demo-user-0010', first_name: 'Alex', last_name: '', avatar_url: null, invite_status: 'joined' },
      ],
      created_at: days(3),
    },
    date: days(3),
  },
];

// ---- Helper to check if demo mode is active ----
export const isDemoMode = () => {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
  return !url || url === 'https://your-project.supabase.co';
};

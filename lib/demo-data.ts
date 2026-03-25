// ============================================================
// Demo data for sift — allows previewing the app without Supabase
// To switch to Supabase: just set EXPO_PUBLIC_SUPABASE_URL in .env
// and everything will use the real backend automatically.
// ============================================================

import type {
    Find,
    Profile,
    TopicSource,
    TopicWithCounts
} from '@/lib/types';

// ---- Helpers ----
const id = (n: number) => `demo-${n.toString().padStart(4, '0')}`;
const days = (n: number) => new Date(Date.now() - n * 86400000).toISOString();
const hours = (n: number) => new Date(Date.now() - n * 3600000).toISOString();

// ---- Demo user ----
export const DEMO_USER_ID = 'demo-user-0001';

export const demoProfile: Profile = {
  id: DEMO_USER_ID,
  username: 'jalen',
  display_name: null,
  avatar_url: null,
  onboarding_completed: true,
  preferred_content_types: ['article', 'video'],
  created_at: days(30),
};

// ---- Topics ----
export const demoTopics: TopicWithCounts[] = [
  {
    id: id(1),
    user_id: DEMO_USER_ID,
    name: 'Engineering',
    description: 'Software engineering, system design, distributed systems, and best practices for building scalable applications.',
    embedding: null,
    is_public: true,
    is_collaborative: false,
    source_config: {},
    refresh_frequency: 'daily',
    forked_from: null,
    fork_count: 12,
    created_at: days(28),
    updated_at: days(1),
    find_count: 47,
    pinned_count: 23,
    new_count: 8,
    member_count: 1,
  },
  {
    id: id(2),
    user_id: DEMO_USER_ID,
    name: 'Product Management',
    description: 'Product strategy, roadmapping, user research, A/B testing, growth tactics, and building products users love.',
    embedding: null,
    is_public: true,
    is_collaborative: false,
    source_config: {},
    refresh_frequency: 'daily',
    forked_from: null,
    fork_count: 5,
    created_at: days(21),
    updated_at: days(1),
    find_count: 32,
    pinned_count: 14,
    new_count: 6,
    member_count: 1,
  },
  {
    id: id(3),
    user_id: DEMO_USER_ID,
    name: 'AI & Machine Learning',
    description: 'Large language models, transformers, embeddings, retrieval augmented generation, MLOps, and applied AI.',
    embedding: null,
    is_public: false,
    is_collaborative: false,
    source_config: {},
    refresh_frequency: 'daily',
    forked_from: null,
    fork_count: 0,
    created_at: days(14),
    updated_at: hours(6),
    find_count: 28,
    pinned_count: 11,
    new_count: 5,
    member_count: 1,
  },
  {
    id: id(4),
    user_id: DEMO_USER_ID,
    name: 'Woodworking',
    description: 'Hand tools, joinery techniques, furniture design, shop setup, finishing, and woodturning.',
    embedding: null,
    is_public: true,
    is_collaborative: false,
    source_config: {},
    refresh_frequency: 'weekly',
    forked_from: null,
    fork_count: 3,
    created_at: days(10),
    updated_at: days(2),
    find_count: 15,
    pinned_count: 8,
    new_count: 3,
    member_count: 1,
  },
  {
    id: id(5),
    user_id: DEMO_USER_ID,
    name: 'Design Systems',
    description: 'Component libraries, design tokens, accessibility, Figma workflows, and building consistent UI at scale.',
    embedding: null,
    is_public: false,
    is_collaborative: true,
    source_config: {},
    refresh_frequency: 'daily',
    forked_from: null,
    fork_count: 0,
    created_at: days(7),
    updated_at: hours(12),
    find_count: 19,
    pinned_count: 6,
    new_count: 4,
    member_count: 3,
  },
];

// ---- Topic Edges (semantic connections between topics) ----
export const demoTopicEdges: { source: string; target: string }[] = [
  { source: id(1), target: id(3) },  // Engineering <-> AI & ML
  { source: id(1), target: id(5) },  // Engineering <-> Design Systems
  { source: id(2), target: id(5) },  // Product Management <-> Design Systems
  { source: id(2), target: id(3) },  // Product Management <-> AI & ML
  { source: id(4), target: id(5) },  // Woodworking <-> Design Systems
];

// Map edge keys ("source|target") to find IDs that are relevant to BOTH topics
export const demoEdgeFinds: Record<string, string[]> = {
  [`${id(1)}|${id(3)}`]: [id(106), id(107), id(132), id(134)],  // Eng ↔ AI: SQLite, pgvector, LLMs in prod
  [`${id(1)}|${id(5)}`]: [id(110), id(150), id(152)],           // Eng ↔ Design: Bun runtime, design tokens, Radix
  [`${id(2)}|${id(5)}`]: [id(121), id(150), id(153)],           // PM ↔ Design: Linear, design tokens, Figma
  [`${id(2)}|${id(3)}`]: [id(120), id(131), id(134)],           // PM ↔ AI: PRDs+AI, fine-tuning guide, LLM economics
  [`${id(4)}|${id(5)}`]: [id(142), id(153)],                    // Woodworking ↔ Design: finishing, Figma components
};

// ---- Finds ----
const makeFindBase = (
  n: number,
  topicId: string,
  overrides: Partial<Find>
): Find => ({
  id: id(100 + n),
  topic_id: topicId,
  type: 'article',
  title: '',
  url: `https://example.com/find-${n}`,
  source_name: '',
  source_url: null,
  published_at: days(1),
  ai_summary: null,
  embedding: null,
  relevance_score: 0.8,
  quality_score: 0.7,
  duration: null,
  abstract: null,
  citation_count: null,
  status: 'new',
  surfaced_by: null,
  created_at: hours(8),
  reviewed_at: null,
  ...overrides,
});

export const demoFinds: Find[] = [
  // ---- Engineering (id(1)) — 8 new + some pinned ----
  makeFindBase(1, id(1), {
    type: 'article',
    title: 'How We Scaled Our Database to 10M Requests/Second',
    url: 'https://blog.example.com/scaling-database',
    source_name: 'Hacker News',
    published_at: hours(3),
    ai_summary: 'The team at Dataview shares how they horizontally sharded their PostgreSQL cluster using Citus, implemented connection pooling with PgBouncer, and added a Redis caching layer to handle explosive growth.',
    relevance_score: 0.94,
    quality_score: 0.91,
    status: 'new',
  }),
  makeFindBase(2, id(1), {
    type: 'video',
    title: 'Building Resilient Microservices with gRPC and Go',
    url: 'https://youtube.com/watch?v=example1',
    source_name: 'YouTube',
    published_at: hours(6),
    ai_summary: 'A deep dive into building fault-tolerant microservices using gRPC for inter-service communication, circuit breakers, and graceful degradation patterns in Go.',
    relevance_score: 0.89,
    quality_score: 0.85,
    duration: 2340,
    status: 'new',
  }),
  makeFindBase(3, id(1), {
    type: 'article',
    title: 'The Hidden Cost of Premature Optimization',
    url: 'https://martinfowler.com/premature-opt',
    source_name: 'Reddit r/programming',
    published_at: hours(10),
    ai_summary: 'Martin Fowler revisits the classic advice about premature optimization, arguing that modern profiling tools and observability make it easier to find real bottlenecks rather than guessing.',
    relevance_score: 0.87,
    quality_score: 0.92,
    status: 'new',
  }),
  makeFindBase(4, id(1), {
    type: 'podcast',
    title: 'Staff Engineer Paths: Navigating the IC Track',
    url: 'https://podcast.example.com/staff-eng',
    source_name: 'The Changelog',
    published_at: hours(14),
    ai_summary: 'Will Larson discusses the four archetypes of staff engineers — Tech Lead, Architect, Solver, and Right Hand — and provides actionable advice for engineers pursuing the IC leadership path.',
    relevance_score: 0.83,
    quality_score: 0.88,
    duration: 3600,
    status: 'new',
  }),
  makeFindBase(5, id(1), {
    type: 'tool',
    title: 'Turborepo 2.5: Monorepo Build System Gets Remote Caching',
    url: 'https://turbo.build/blog/2-5',
    source_name: 'Product Hunt',
    published_at: hours(18),
    ai_summary: 'Turborepo 2.5 introduces free remote caching for open source projects, improved task parallelization, and a new dashboard for visualizing build dependency graphs.',
    relevance_score: 0.81,
    quality_score: 0.79,
    status: 'new',
  }),
  makeFindBase(6, id(1), {
    type: 'paper',
    title: 'Formal Verification of Distributed Consensus Algorithms',
    url: 'https://arxiv.org/abs/2024.12345',
    source_name: 'Semantic Scholar',
    published_at: days(2),
    ai_summary: 'Researchers from MIT present TLA+ specifications for Raft and Paxos variants, finding subtle edge cases in 3 popular implementations that could lead to split-brain scenarios under network partitions.',
    relevance_score: 0.78,
    quality_score: 0.95,
    abstract: 'We present formal TLA+ specifications for five popular distributed consensus algorithms and use model checking to verify safety and liveness properties. Our analysis reveals previously unknown edge cases in three widely-deployed implementations.',
    citation_count: 12,
    status: 'new',
  }),
  makeFindBase(7, id(1), {
    type: 'article',
    title: 'Why SQLite Is the Database Your Mobile App Needs',
    url: 'https://blog.example.com/sqlite-mobile',
    source_name: 'Hacker News',
    published_at: hours(22),
    ai_summary: 'A practical guide to using SQLite in mobile apps for offline-first architectures, with benchmarks showing 10-50x faster reads compared to API calls and strategies for sync.',
    relevance_score: 0.76,
    quality_score: 0.80,
    status: 'new',
  }),
  makeFindBase(8, id(1), {
    type: 'video',
    title: 'Kubernetes Anti-Patterns That Will Ruin Your Weekend',
    url: 'https://youtube.com/watch?v=example2',
    source_name: 'YouTube',
    published_at: days(1),
    ai_summary: 'An SRE at Stripe walks through the top 10 Kubernetes misconfigurations they see in production, from resource limits to pod disruption budgets, with real incident stories.',
    relevance_score: 0.74,
    quality_score: 0.82,
    duration: 1800,
    status: 'new',
  }),
  // Pinned Engineering finds
  makeFindBase(9, id(1), {
    type: 'article',
    title: 'Designing Data-Intensive Applications: Key Takeaways',
    url: 'https://blog.example.com/ddia-takeaways',
    source_name: 'Hacker News',
    published_at: days(5),
    ai_summary: 'A comprehensive summary of Martin Kleppmann\'s book, distilling the most important concepts about replication, partitioning, and stream processing.',
    relevance_score: 0.96,
    quality_score: 0.97,
    status: 'pinned',
    reviewed_at: days(4),
  }),
  makeFindBase(10, id(1), {
    type: 'tool',
    title: 'Bun 2.0: The All-in-One JavaScript Runtime',
    url: 'https://bun.sh/blog/bun-v2',
    source_name: 'Product Hunt',
    published_at: days(7),
    ai_summary: 'Bun 2.0 ships with Node.js API compatibility above 99%, native S3 support, built-in test runner improvements, and 3x faster npm install.',
    relevance_score: 0.88,
    quality_score: 0.85,
    status: 'pinned',
    reviewed_at: days(6),
  }),

  // ---- Product Management (id(2)) — 6 new ----
  makeFindBase(20, id(2), {
    type: 'article',
    title: 'The Art of Writing Good PRDs in the Age of AI',
    url: 'https://lennysnewsletter.com/prds-ai',
    source_name: 'Hacker News',
    published_at: hours(4),
    ai_summary: 'Lenny Rachitsky interviews 5 top PMs about how AI tools are changing the PRD process — from using LLMs for competitive analysis to auto-generating user stories from research notes.',
    relevance_score: 0.92,
    quality_score: 0.90,
    status: 'new',
  }),
  makeFindBase(21, id(2), {
    type: 'podcast',
    title: 'How Linear Builds Product: Lessons in Opinionated Design',
    url: 'https://podcast.example.com/linear-product',
    source_name: 'Podcast Index',
    published_at: hours(8),
    ai_summary: 'Karri Saarinen, CEO of Linear, explains their product philosophy: extreme attention to performance, keyboard-first interactions, and why they say no to 90% of feature requests.',
    relevance_score: 0.90,
    quality_score: 0.93,
    duration: 2700,
    status: 'new',
  }),
  makeFindBase(22, id(2), {
    type: 'article',
    title: 'Activation Rate: The Metric That Predicts Long-Term Retention',
    url: 'https://reforge.com/activation-rate',
    source_name: 'Reddit r/productmanagement',
    published_at: hours(12),
    ai_summary: 'A data-backed guide to defining and measuring activation rate, showing that teams who optimize for activation see 2-3x improvement in 30-day retention compared to those focused on signup conversion.',
    relevance_score: 0.86,
    quality_score: 0.84,
    status: 'new',
  }),
  makeFindBase(23, id(2), {
    type: 'video',
    title: 'Running Your First Usability Test in Under a Week',
    url: 'https://youtube.com/watch?v=example3',
    source_name: 'YouTube',
    published_at: hours(16),
    ai_summary: 'A step-by-step walkthrough of planning, recruiting (5 participants), conducting, and synthesizing a discount usability test — with templates and a real example from a fintech startup.',
    relevance_score: 0.82,
    quality_score: 0.79,
    duration: 1500,
    status: 'new',
  }),
  makeFindBase(24, id(2), {
    type: 'article',
    title: 'When to Kill a Feature: A Framework for Sunset Decisions',
    url: 'https://blog.example.com/sunset-framework',
    source_name: 'Hacker News',
    published_at: hours(20),
    ai_summary: 'Proposes a 4-factor framework for deciding when to remove features: usage frequency, revenue impact, maintenance cost, and strategic alignment. Includes a scoring template.',
    relevance_score: 0.79,
    quality_score: 0.81,
    status: 'new',
  }),
  makeFindBase(25, id(2), {
    type: 'tool',
    title: 'Productboard AI: Auto-Prioritize Your Backlog',
    url: 'https://productboard.com/ai',
    source_name: 'Product Hunt',
    published_at: days(1),
    ai_summary: 'Productboard launches AI-powered prioritization that analyzes customer feedback, usage data, and strategic goals to automatically rank features with explainable scoring.',
    relevance_score: 0.77,
    quality_score: 0.75,
    status: 'new',
  }),

  // ---- AI & ML (id(3)) — 5 new ----
  makeFindBase(30, id(3), {
    type: 'paper',
    title: 'Scaling Retrieval-Augmented Generation to 1M Context Tokens',
    url: 'https://arxiv.org/abs/2024.67890',
    source_name: 'Semantic Scholar',
    published_at: hours(5),
    ai_summary: 'Google DeepMind presents a hierarchical retrieval architecture that enables RAG over 1M+ token contexts while maintaining sub-100ms latency through progressive summarization and dynamic chunk selection.',
    relevance_score: 0.95,
    quality_score: 0.96,
    abstract: 'We introduce HierRAG, a hierarchical retrieval-augmented generation framework that scales to context lengths exceeding 1 million tokens. Through progressive summarization at multiple granularity levels and dynamic chunk relevance scoring, HierRAG achieves state-of-the-art results on long-context QA benchmarks while maintaining sub-100ms retrieval latency.',
    citation_count: 47,
    status: 'new',
  }),
  makeFindBase(31, id(3), {
    type: 'article',
    title: 'Fine-Tuning vs. RAG vs. Prompt Engineering: A Decision Guide',
    url: 'https://blog.example.com/llm-techniques',
    source_name: 'Hacker News',
    published_at: hours(9),
    ai_summary: 'A practical comparison of three LLM customization approaches with cost-benefit analysis, decision tree, and real benchmarks showing when each approach wins.',
    relevance_score: 0.91,
    quality_score: 0.88,
    status: 'new',
  }),
  makeFindBase(32, id(3), {
    type: 'video',
    title: 'Building Production Embedding Pipelines with pgvector',
    url: 'https://youtube.com/watch?v=example4',
    source_name: 'YouTube',
    published_at: hours(15),
    ai_summary: 'A hands-on tutorial showing how to build an embedding-powered search system using PostgreSQL + pgvector, including index tuning (ivfflat vs HNSW), batch processing, and monitoring embedding drift.',
    relevance_score: 0.88,
    quality_score: 0.83,
    duration: 2100,
    status: 'new',
  }),
  makeFindBase(33, id(3), {
    type: 'tool',
    title: 'Instructor: Structured Output from LLMs Made Simple',
    url: 'https://github.com/jxnl/instructor',
    source_name: 'GitHub Trending',
    published_at: hours(20),
    ai_summary: 'Instructor is a Python library that patches OpenAI\'s SDK to return validated Pydantic models instead of raw text, with automatic retries on validation errors and streaming support.',
    relevance_score: 0.84,
    quality_score: 0.80,
    status: 'new',
  }),
  makeFindBase(34, id(3), {
    type: 'podcast',
    title: 'The Economics of Running LLMs in Production',
    url: 'https://podcast.example.com/llm-economics',
    source_name: 'Podcast Index',
    published_at: days(1),
    ai_summary: 'Engineers from Anthropic and Anyscale discuss the real costs of hosting LLMs — from GPU provisioning to batching strategies — and share frameworks for deciding between API providers vs self-hosted.',
    relevance_score: 0.80,
    quality_score: 0.86,
    duration: 3300,
    status: 'new',
  }),

  // ---- Woodworking (id(4)) — 3 new ----
  makeFindBase(40, id(4), {
    type: 'video',
    title: 'Hand-Cut Dovetails in Under 20 Minutes: A Beginner\'s Guide',
    url: 'https://youtube.com/watch?v=example5',
    source_name: 'YouTube',
    published_at: hours(7),
    ai_summary: 'Rob Cosman demonstrates his fast dovetail technique, covering layout with a marking gauge, sawing to the line, and cleaning up with a chisel. Includes common mistakes and how to fix them.',
    relevance_score: 0.91,
    quality_score: 0.87,
    duration: 1200,
    status: 'new',
  }),
  makeFindBase(41, id(4), {
    type: 'article',
    title: 'Setting Up a Small Workshop in a One-Car Garage',
    url: 'https://blog.example.com/garage-workshop',
    source_name: 'Reddit r/woodworking',
    published_at: hours(18),
    ai_summary: 'A detailed layout plan for fitting a table saw, workbench, drill press, and lumber storage into a single-car garage, with mobile bases and fold-down solutions for maximum flexibility.',
    relevance_score: 0.85,
    quality_score: 0.78,
    status: 'new',
  }),
  makeFindBase(42, id(4), {
    type: 'article',
    title: '5 Finishing Mistakes That Ruin Your Project (And How to Avoid Them)',
    url: 'https://blog.example.com/finishing-mistakes',
    source_name: 'Hacker News',
    published_at: days(1),
    ai_summary: 'Common finishing pitfalls: not raising the grain before staining, applying polyurethane too thick, skipping sanding between coats, inconsistent stain application, and rushing dry times.',
    relevance_score: 0.79,
    quality_score: 0.76,
    status: 'new',
  }),

  // ---- Design Systems (id(5)) — 4 new ----
  makeFindBase(50, id(5), {
    type: 'article',
    title: 'Design Tokens: The Bridge Between Design and Code',
    url: 'https://blog.example.com/design-tokens',
    source_name: 'Hacker News',
    published_at: hours(2),
    ai_summary: 'An in-depth look at using W3C design token format, Style Dictionary for code generation, and Figma Variables API to create a single source of truth for colors, spacing, and typography.',
    relevance_score: 0.93,
    quality_score: 0.89,
    status: 'new',
  }),
  makeFindBase(51, id(5), {
    type: 'video',
    title: 'Accessibility Testing Your Component Library with axe-core',
    url: 'https://youtube.com/watch?v=example6',
    source_name: 'YouTube',
    published_at: hours(11),
    ai_summary: 'Shows how to integrate axe-core into Storybook and CI pipelines, catch WCAG violations automatically, and write custom accessibility rules for design-system-specific patterns.',
    relevance_score: 0.87,
    quality_score: 0.84,
    duration: 1680,
    status: 'new',
  }),
  makeFindBase(52, id(5), {
    type: 'tool',
    title: 'Radix Themes 4.0: Production-Ready Components',
    url: 'https://radix-ui.com/themes/4',
    source_name: 'Product Hunt',
    published_at: hours(17),
    ai_summary: 'Radix Themes 4.0 ships with 40+ accessible components, a new theming engine with CSS custom properties, and first-class dark mode support with zero-config contrast ratios.',
    relevance_score: 0.83,
    quality_score: 0.81,
    status: 'new',
  }),
  makeFindBase(53, id(5), {
    type: 'article',
    title: 'How Figma Built Their Design System for 1000+ Components',
    url: 'https://figma.com/blog/design-system-scale',
    source_name: 'Reddit r/frontend',
    published_at: days(1),
    ai_summary: 'Figma\'s design systems team shares their architecture: nested component instances for variants, automated visual regression tests, and a governance model that lets 200+ engineers contribute.',
    relevance_score: 0.80,
    quality_score: 0.90,
    status: 'new',
  }),
];

// ---- Topic sources ----
export const demoTopicSources: TopicSource[] = [
  { id: id(200), topic_id: id(1), source_type: 'rss', config: { feed_url: 'https://hnrss.org/frontpage' }, enabled: true, last_pulled_at: hours(6) },
  { id: id(201), topic_id: id(1), source_type: 'youtube', config: { channel_id: 'UCsBjURrPoezykLs9EqgamOA' }, enabled: true, last_pulled_at: hours(6) },
  { id: id(202), topic_id: id(1), source_type: 'reddit', config: { subreddit: 'programming' }, enabled: true, last_pulled_at: hours(6) },
  { id: id(203), topic_id: id(2), source_type: 'rss', config: { feed_url: 'https://lennysnewsletter.com/feed' }, enabled: true, last_pulled_at: hours(6) },
  { id: id(204), topic_id: id(2), source_type: 'reddit', config: { subreddit: 'productmanagement' }, enabled: true, last_pulled_at: hours(6) },
  { id: id(205), topic_id: id(3), source_type: 'semantic_scholar', config: { query: 'large language models retrieval augmented generation' }, enabled: true, last_pulled_at: hours(6) },
  { id: id(206), topic_id: id(3), source_type: 'hackernews', config: { query: 'LLM embeddings AI' }, enabled: true, last_pulled_at: hours(6) },
  { id: id(207), topic_id: id(4), source_type: 'youtube', config: { channel_id: 'woodworking' }, enabled: true, last_pulled_at: days(2) },
  { id: id(208), topic_id: id(4), source_type: 'reddit', config: { subreddit: 'woodworking' }, enabled: true, last_pulled_at: days(2) },
  { id: id(209), topic_id: id(5), source_type: 'rss', config: { feed_url: 'https://blog.radix-ui.com/feed' }, enabled: true, last_pulled_at: hours(12) },
];

// ---- Helper to check if demo mode is active ----
export const isDemoMode = () => {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
  return !url || url === 'https://your-project.supabase.co';
};

// ============================================================
// Friend demo data — simulates browsing & forking another user's sift
// ============================================================

export const DEMO_FRIEND_USER_ID = 'demo-user-0002';

export const demoFriendProfile: Profile = {
  id: DEMO_FRIEND_USER_ID,
  username: 'sarah',
  avatar_url: null,
  created_at: days(60),
};

const fid = (n: number) => `friend-${n.toString().padStart(4, '0')}`;

export const demoFriendTopics: TopicWithCounts[] = [
  {
    id: fid(1),
    user_id: DEMO_FRIEND_USER_ID,
    name: 'Cloud Architecture',
    description: 'Distributed systems on AWS/GCP, Kubernetes, Terraform, serverless patterns, and cost optimization.',
    embedding: null,
    is_public: true,
    is_collaborative: false,
    source_config: {},
    refresh_frequency: 'daily',
    forked_from: null,
    fork_count: 34,
    created_at: days(45),
    updated_at: days(1),
    find_count: 52,
    pinned_count: 28,
    new_count: 7,
    member_count: 1,
  },
  {
    id: fid(2),
    user_id: DEMO_FRIEND_USER_ID,
    name: 'Startup Ops',
    description: 'Fundraising, hiring, company building, growth strategy, and operational playbooks for early-stage startups.',
    embedding: null,
    is_public: true,
    is_collaborative: false,
    source_config: {},
    refresh_frequency: 'daily',
    forked_from: null,
    fork_count: 19,
    created_at: days(40),
    updated_at: days(2),
    find_count: 38,
    pinned_count: 16,
    new_count: 5,
    member_count: 1,
  },
  {
    id: fid(3),
    user_id: DEMO_FRIEND_USER_ID,
    name: 'Cedar Planters',
    description: 'Raised garden beds, cedar wood projects, outdoor furniture, and planter box construction techniques.',
    embedding: null,
    is_public: true,
    is_collaborative: false,
    source_config: {},
    refresh_frequency: 'weekly',
    forked_from: null,
    fork_count: 8,
    created_at: days(20),
    updated_at: days(3),
    find_count: 12,
    pinned_count: 7,
    new_count: 2,
    member_count: 1,
  },
];

export const demoFriendFinds: Find[] = [
  // ---- Cloud Architecture (fid(1)) ----
  makeFindBase(601, fid(1), {
    title: 'AWS Well-Architected Framework: 2026 Edition',
    source_name: 'AWS Blog',
    published_at: hours(5),
    ai_summary: 'AWS updates its Well-Architected Framework with new pillars for AI workloads and sustainability, plus revised guidance on cost optimization with Graviton4 instances.',
    relevance_score: 0.93,
    quality_score: 0.90,
    status: 'pinned',
  }),
  makeFindBase(602, fid(1), {
    type: 'video',
    title: 'Kubernetes Multi-Cluster Strategies at Scale',
    source_name: 'YouTube',
    published_at: hours(12),
    ai_summary: 'An SRE at Shopify walks through their multi-cluster Kubernetes setup spanning 3 clouds, including fleet management with Argo CD and custom controllers.',
    relevance_score: 0.91,
    quality_score: 0.87,
    duration: 2880,
    status: 'pinned',
  }),
  makeFindBase(603, fid(1), {
    title: 'Terraform vs. Pulumi in 2026: An Honest Comparison',
    source_name: 'Hacker News',
    published_at: days(1),
    ai_summary: 'A detailed comparison of IaC tools after Terraform\'s license change to BSL, covering DX, ecosystem, and migration paths.',
    relevance_score: 0.88,
    quality_score: 0.85,
    status: 'new',
  }),
  makeFindBase(604, fid(1), {
    type: 'article',
    title: 'Serverless Cold Starts Are Dead: How Lambda SnapStart Works',
    source_name: 'Reddit r/aws',
    published_at: days(2),
    ai_summary: 'Deep dive into AWS Lambda SnapStart\'s CRaC-based snapshotting that eliminates cold starts for Java, Python, and now Node.js runtimes.',
    relevance_score: 0.86,
    quality_score: 0.82,
    status: 'pinned',
  }),
  // ---- Startup Ops (fid(2)) ----
  makeFindBase(605, fid(2), {
    title: 'How to Raise a Seed Round in 2026: A Founder\'s Playbook',
    source_name: 'First Round Review',
    published_at: hours(8),
    ai_summary: 'First Round partners share updated fundraising advice: AI-native pitches, rolling SAFEs, and why the pre-seed round is the new seed.',
    relevance_score: 0.92,
    quality_score: 0.91,
    status: 'pinned',
  }),
  makeFindBase(606, fid(2), {
    type: 'podcast',
    title: 'Scaling from 10 to 100 Employees Without Losing Culture',
    source_name: 'Lenny\'s Podcast',
    published_at: days(1),
    ai_summary: 'Claire Hughes Johnson shares frameworks for scaling culture through hiring principles, written norms, and intentional onboarding rituals.',
    relevance_score: 0.89,
    quality_score: 0.88,
    duration: 3600,
    status: 'new',
  }),
  makeFindBase(607, fid(2), {
    title: 'The Metrics That Actually Matter for Series A',
    source_name: 'a16z Blog',
    published_at: days(2),
    ai_summary: 'Andreessen Horowitz breaks down which metrics (NDR, burn multiple, magic number) boards actually care about at Series A stage.',
    relevance_score: 0.87,
    quality_score: 0.86,
    status: 'pinned',
  }),
  // ---- Cedar Planters (fid(3)) ----
  makeFindBase(608, fid(3), {
    type: 'video',
    title: 'Building a Self-Watering Cedar Planter Box',
    source_name: 'YouTube',
    published_at: days(3),
    ai_summary: 'Step-by-step build of a raised cedar planter with a built-in water reservoir, including plans and a cut list for a 4x2 box.',
    relevance_score: 0.90,
    quality_score: 0.85,
    duration: 1320,
    status: 'pinned',
  }),
  makeFindBase(609, fid(3), {
    title: 'Western Red Cedar vs. White Cedar for Outdoor Projects',
    source_name: 'Reddit r/woodworking',
    published_at: days(5),
    ai_summary: 'A comparison of cedar species for outdoor durability, covering rot resistance, cost per board foot, and finishing recommendations.',
    relevance_score: 0.85,
    quality_score: 0.80,
    status: 'new',
  }),
];

// Edges between Sarah's topics
export const demoFriendEdges: { source: string; target: string }[] = [
  { source: fid(1), target: fid(2) },  // Cloud Architecture <-> Startup Ops
];

export const demoFriendEdgeFinds: Record<string, string[]> = {
  [`${fid(1)}|${fid(2)}`]: [id(100 + 601), id(100 + 605)],
};

// Cross-user edges: connections between Jalen's topics and Sarah's forked topics
// These activate after forking
export const demoCrossUserEdges: { source: string; target: string }[] = [
  { source: id(1), target: fid(1) },   // Engineering <-> Cloud Architecture
  { source: id(3), target: fid(1) },   // AI & ML <-> Cloud Architecture
  { source: id(2), target: fid(2) },   // Product Management <-> Startup Ops
  { source: id(4), target: fid(3) },   // Woodworking <-> Cedar Planters
];

export const demoCrossUserEdgeFinds: Record<string, string[]> = {
  [`${id(1)}|${fid(1)}`]: [id(100 + 1), id(100 + 8), id(100 + 601)],     // Eng ↔ Cloud: scaling DB, K8s anti-patterns, AWS
  [`${id(3)}|${fid(1)}`]: [id(100 + 32), id(100 + 604)],                  // AI ↔ Cloud: pgvector, Lambda SnapStart
  [`${id(2)}|${fid(2)}`]: [id(100 + 22), id(100 + 605)],                  // PM ↔ Startup: activation rate, fundraising
  [`${id(4)}|${fid(3)}`]: [id(100 + 40), id(100 + 608)],                  // Wood ↔ Cedar: dovetails, planter build
};



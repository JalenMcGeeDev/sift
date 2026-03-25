# sift — Product & Engineering Spec

> A visual knowledge curation engine. You define Topics, and every day sift discovers and attaches relevant articles, videos, podcasts, and tools as Finds. Over time, your graph becomes a living, interconnected map of everything worth knowing in your domains.

---

## 1. Product overview

### 1.1 Core loop

**Define → Discover → Review → Connect**

1. User creates a **Topic** (e.g. "Engineering", "Woodworking", "Product Management")
2. sift runs a daily discovery pipeline that pulls content from RSS, YouTube, Reddit, Hacker News, Podcast Index, and Semantic Scholar
3. Candidate content is scored for relevance (embedding similarity) and quality (source tier, engagement signals, LLM classifier)
4. The top ~5–15 results are delivered as **Finds** to each Topic
5. User reviews Finds daily: **pin** the keepers, **dismiss** the rest, or **share** to other users
6. Pinned Finds become permanent nodes in the user's knowledge graph
7. Cross-links emerge automatically when a Find is relevant to multiple Topics

### 1.2 Terminology

| Term | Definition |
|------|-----------|
| **sift** | The app itself AND the user's personal knowledge graph container. "Share my sift" = share your full graph. |
| **Topic** | A user-defined area of interest. The central node in the graph that Finds orbit around. Topics have an evolving embedding that learns from pinned Finds. |
| **Find** | A single discovered resource — article, video, podcast episode, paper, or tool. Finds are ephemeral by default (auto-dismissed after 7 days) unless pinned. |
| **Pin** | Save a Find permanently to your graph. Pinned Finds influence future discovery by updating the Topic embedding. |
| **Dismiss** | Remove a Find from your review queue. Dismissed Finds train the relevance model negatively. |
| **Boost** | In shared/collaborative Topics, signal that a Find is especially valuable. Boosted Finds render closer to the Topic node visually. |
| **Fork** | Copy another user's Topic (including all pinned Finds) into your own sift as a starting point. Your version diverges from there. |

### 1.3 Content types

Each Find has a `type` field:

| Type | Icon | Sources |
|------|------|---------|
| `article` | ◉ | RSS feeds, Reddit, Hacker News |
| `video` | ▶ | YouTube Data API |
| `podcast` | ◎ | Podcast Index, Listen Notes |
| `paper` | ◈ | Semantic Scholar API |
| `tool` | ⬡ | Curated directories, GitHub trending, Product Hunt API |

---

## 2. User experience

### 2.1 Screens

#### Home — Graph view (default)
- Full-screen interactive graph showing all Topics as primary nodes and Finds as orbiting child nodes
- Topics are draggable; layout persists per session
- Click a Topic to expand/collapse its Finds
- Click a Find to open the detail panel
- New (unreviewed) Finds pulse subtly; pinned Finds are solid
- Cross-links render as dashed lines between Finds that share themes across Topics
- Header shows: date, total new Finds count, "+ Add Topic" button
- Bottom bar shows: content type legend, interaction hints

#### Daily review
- Card-based swipe interface (mobile) or list view (desktop) for reviewing new Finds per Topic
- Each card shows: type icon, title, source, date, 2-sentence AI summary
- Actions per card: Pin, Dismiss, Share, Open Source URL
- Progress indicator: "3 of 12 Finds reviewed in Engineering"
- Auto-advances to next Topic when current is cleared

#### Topic detail
- Shows a single Topic's full graph: pinned Finds, new Finds, and cross-links
- Topic settings: name, description (used for embedding), source preferences, refresh frequency
- "Manage Sources" panel: toggle specific RSS feeds, YouTube channels, subreddits on/off
- Stats: total pinned Finds, Finds per week trend, top sources

#### Find detail panel
- Slides in from right on desktop, full-screen on mobile
- Shows: type badge, title, source, date, AI-generated summary (3–5 sentences), related Finds within the same Topic
- Actions: Pin, Dismiss, Open Source URL, Share to user, Share to collaborative Topic
- If the Find is a video or podcast, show duration
- If the Find is a paper, show abstract and citation count

#### Profile / My sift
- Public-facing view of a user's sift
- Shows: username, avatar, Topic list with Find counts, total pins
- Each Topic is toggleable as public or private
- Public Topics are followable by other users
- URL format: `sift.app/@username`

#### Discover (social)
- Browse trending Finds across all public Topics
- Browse popular public Topics by category
- "People to follow" recommendations based on Topic overlap
- Search by Topic name or keyword

### 2.2 Notifications & digest

| Trigger | Channel | Content |
|---------|---------|---------|
| New Finds ready | Push + in-app | "8 new Finds in Engineering today" |
| Someone shared a Find to you | Push + in-app | "Sarah shared a Find to your Woodworking Topic" |
| Someone forked your Topic | In-app | "Mike forked your Cloud Architecture Topic" |
| Weekly digest | Email | "Your week in Finds: 3 pinned, 2 shared with you, 1 Boosted" |
| Trending Find in your Topic | Push (optional) | "Trending Find in Product Management — pinned by 240 people" |

---

## 3. Social features

### 3.1 Following Topics

- Users follow specific Topics from other users, not the user themselves
- "Following 3 Topics from 2 people"
- Followed Topic's pinned Finds appear in a "Following" feed, separate from your own discovery
- You can pin a Find from a followed Topic into your own graph (creates a cross-reference)

### 3.2 Sharing Finds

- Share a single Find to another user's Topic: "Hey, this belongs in your Cedar Planters Topic"
- Share appears as a notification; recipient can pin or dismiss
- Shared Finds show attribution: "Shared by @jalen"

### 3.3 Forking Topics

- Copy another user's pinned Finds into a new Topic in your own sift
- Your version diverges immediately — new Finds are scored against YOUR evolving embedding
- Attribution persists: "Forked from @sarah's Cloud Architecture · 34 Finds"
- Fork count is visible on the original Topic (social proof)

### 3.4 Collaborative Topics

- A shared Topic where multiple users contribute
- Created by inviting users to a Topic: "Invite to Topic"
- All members see the same Finds; any member can pin, dismiss, or boost
- Finds show who surfaced/pinned them: "Found by Jalen · Mar 22"
- Boosted Finds (upvoted by members) render closer to the Topic node in the graph
- Use cases: team knowledge bases, community curation, study groups

### 3.5 Profile & public graph

- Each user has a public profile showing their public Topics
- Profile URL: `sift.app/@username`
- Users can toggle individual Topics as public or private
- Public Topics are indexed and searchable in the Discover tab



#### Source adapters

| Source | API | Rate limits | What to pull |
|--------|-----|------------|-------------|
| RSS | Standard XML parser (e.g. `rss-parser`) | N/A (self-hosted) | All items published since last pull |
| YouTube | YouTube Data API v3 | 10,000 units/day | `search.list` by channel + keyword, `videos.list` for metadata |
| Reddit | Reddit API (OAuth) | 60 req/min | `/r/{subreddit}/top.json?t=day` filtered by score ≥ 10 |
| Hacker News | Algolia HN API | Generous | `search_by_date` with query terms, filter `points >= 5` |
| Podcast Index | PodcastIndex.org API | 10 req/sec | `episodes/byfeedid` for tracked shows, `search/byterm` for discovery |
| Semantic Scholar | S2 API | 100 req/5min | `paper/search` with relevance sort, filter by year |

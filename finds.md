# Find — Product Scope

> An invite-only mobile app (iOS + Android) where curious people receive one daily piece of content aligned to their interests, read or watch it entirely within the app, discuss it with two strangers via AI-generated prompts, and build or lose access privileges based on the quality of their engagement.

---

## Table of Contents

1. [Product Overview](#1-product-overview)
2. [Content System](#2-content-system)
3. [Interest & Cluster System](#3-interest--cluster-system)
4. [Onboarding Flow](#4-onboarding-flow)
5. [Group & Chat Mechanics](#5-group--chat-mechanics)
6. [AI Prompt Pipeline](#6-ai-prompt-pipeline)
7. [Reputation System](#7-reputation-system)
8. [Notifications](#8-notifications)
9. [User Profile](#9-user-profile)
10. [Build Phases](#10-build-phases)
11. [Open Risks & Decisions](#11-open-risks--decisions)
12. [Constraints & Non-Goals](#12-constraints--non-goals)

---

## 1. Product Overview

| Attribute | Value |
|---|---|
| Platform | iOS + Android (mobile only, no web client in V1) |
| Access model | Invite-only to start |
| Audience | Curious people of all ages |
| Positioning | Intellectual and thoughtful — Hacker News meets group therapy |
| Core loop | Receive a find → read, watch, or listen to it in-app → respond to AI-generated prompts in a 3-person group → get voted on by group members → score affects access level |

---

## 2. Content System

### 2.1 Supported find types

All finds are consumed entirely within the app. Users never leave the app to read, watch, or listen to a find.

- **Articles and essays** — rendered in a full-screen in-app webview
- **Videos** — rendered using the YouTube embed player where available; falls back to a full-screen webview of the video page if embed is unavailable
- **Podcasts** — sourced only from providers with embeddable web players (e.g., Spotify, Overcast, Buzzsprout, Podbean). Episodes from hosts without a supported embed player are excluded from the curation pipeline.

> **Webview compatibility is a hard curation requirement.** Any candidate find that cannot be rendered in an in-app webview — due to paywalls, iframe restrictions, or missing embed support — is skipped entirely during curation. It is never surfaced to editors or users. There is no external-link fallback.

### 2.2 Webview rendering rules by content type

| Content type | Primary rendering | Fallback |
|---|---|---|
| Article / essay | Full-screen in-app webview | Skip if site blocks webview |
| Video | YouTube embed player (WKWebView / WebView) | Full-screen webview of video page |
| Podcast | Embedded player from supported host | Skip if host has no embeddable player |

**Webview compatibility check** is performed automatically during the AI candidate surfacing step (Phase 2) and manually by editors in Phase 1. A find is only approved if its webview rendering has been verified to load correctly.

### 2.3 Curation model

1. AI surfaces candidate finds from external sources (RSS feeds, YouTube API, podcast directories, news APIs).
2. AI performs a **webview compatibility check** on each candidate — verifies the URL loads correctly in a webview, is not paywalled, and (for podcasts) has a supported embeddable player. Incompatible candidates are dropped automatically.
3. AI quality-scores each passing candidate before it enters the editor queue. Scoring criteria include: depth of argument, engagement potential, relevance to active clusters, freshness.
4. Human editor reviews and approves candidates from the queue before scheduling. Editor verifies webview rendering looks correct before approving.
5. Approved finds are scheduled against interest clusters for next-day delivery.

> In Phase 1, human editors surface and vet all finds manually, including manually checking webview compatibility. AI surfacing, compatibility checking, and quality scoring are added in Phase 2.

### 2.4 Find delivery

- Each user receives one find per day.
- Finds are delivered once per day at a system-wide cadence.

### 2.5 Find assignment to clusters

- A find has a **category** (e.g., philosophy, technology, science, culture, design).
- Each find is assigned to one or more interest clusters where the find's category matches the cluster's interests.
- All users within the same cluster receive the same find on the same day.
- Multiple clusters can receive the same find on the same day if it fits their interests.
- A single user always receives a find whose category matches at least one of their active interests.

### 2.6 Fallback when no group can form

If a user is the only person in their cluster that day (not enough users to form a group of 3), they are given a choice:

- **Option A:** Read the find and answer the prompts solo. No group chat. Responses are saved to their profile.
- **Option B:** Join a group from an adjacent interest cluster they have not selected, using that cluster's find for the day.

The app presents this choice clearly. It does not auto-assign users to an adjacent cluster without consent.

---

## 3. Interest & Cluster System

### 3.1 Interest taxonomy

Interests are organized in a two-level taxonomy:

- **Top-level categories** (broad): e.g., Science, Technology, Culture, Philosophy, Design, Politics, Health, History, Art, Business.
- **Sub-interests** (specific): e.g., within Science → Climate, Neuroscience, Space, Biology.

Users can select interests at both levels. Sub-interests provide finer cluster matching.

### 3.2 Cluster formation

A cluster is a grouping of users who share a meaningful overlap of interests. Clusters are not rigid buckets — they are computed dynamically based on the intersection of user interest profiles.

- Two users belong to the same cluster if they share at least 2 interests (top-level or sub-interest).
- Cluster composition is re-evaluated periodically as users update their interests.
- Cluster size must be large enough to form groups of 3. If a cluster is too small, it is merged with an adjacent cluster for group formation purposes.

### 3.3 Interest inference

Interests are inferred during onboarding via a short quiz (see Section 4). Users see their inferred interests and can add more manually before confirming. Interests can be edited from the profile settings.

---

## 4. Onboarding Flow

Access is invite-only. There is no public sign-up.

### Step 1 — Accept invite
User taps an invite link. Link is validated against the invite system. Expired or already-used links are rejected with a clear message.

### Step 2 — Account creation
User provides:
- First name
- Avatar (photo upload from camera roll, or select from a library of illustrated avatars)

### Step 3 — Interest quiz
A short sequence of taste questions designed to infer interest clusters. Questions should use real content examples rather than abstract category names (e.g., show a choice between two article headlines, not a list of checkboxes). The quiz must produce at least 3–5 strong interest signals per user to ensure valid cluster assignment.

### Step 4 — Interest review and additions
User is shown their inferred interests as a set of tags. They can:
- Remove any inferred interest they don't want
- Add additional interests manually from the taxonomy

### Step 5 — Brief bio
A short free-text field (recommended: 1–2 sentences). Shown on the user's profile. Visible to past group members when they view each other's profiles after a session.

### Step 6 — First find
No tutorial find or demo mode. The user's first real find is delivered the next day. A brief explainer card is shown once on the home screen to explain the format.

---

## 5. Group & Chat Mechanics

### 5.1 Group formation

- Groups consist of exactly 3 users.
- All 3 users must have received the same find that day.
- Groups are assigned at or shortly after find delivery, before users are expected to respond.
- If a group of 3 cannot form, the fallback in Section 2.5 applies.

### 5.2 Chat window

- The group chat window is open for **48 hours** from the time the find is delivered.
- After 48 hours, the chat is locked. Users can still read the thread but cannot post new responses.
- After the window closes, the post-session overall voting period opens (see Section 7).

### 5.3 Chat capabilities

Users can:
- Post text replies
- Record and send voice notes
- Reply directly to a specific message from another group member (threaded reply)
- Share the find externally (generates a share link with find title, thumbnail, and app link)
- Favorite the find (saved to their profile)

Users cannot:
- Edit or delete sent messages
- React with emoji (not in V1)
- See whether other users have read their messages (no read receipts)

### 5.4 Prompt unlock mechanics

Discussion prompts are revealed progressively on a per-user basis:

1. The first prompt is shown when the user opens the group chat.
2. The user must submit a response to the current prompt before the next prompt is revealed to them.
3. Each user progresses through prompts independently — they do not need to wait for other group members to respond.
4. There are 3–5 prompts per find (generated by AI, see Section 6).
5. If a user has not responded to prompt 1 within 4 hours of the chat opening, they receive a nudge notification.

### 5.5 Find display and in-app rendering

The find is surfaced in two places:

**Find card (home screen / notification landing):**
- Find title
- Content type badge (Article / Video / Podcast)
- Thumbnail image
- Source name (publication, channel, or podcast show)
- A "Read / Watch / Listen" button that opens the in-app webview

**In-app webview:**
- Full-screen webview renders the content without leaving the app
- Articles load the full page in a clean webview
- Videos load the YouTube embed player; fall back to full webview if embed is unavailable
- Podcasts load the embedded player from the source host
- A persistent bottom bar remains visible while the webview is open, showing: the first unanswered prompt and a "Respond" button that opens the group chat

**In group chat (pinned header):**
- Find title, content type badge, and thumbnail
- Tap reopens the in-app webview
- Current unlocked prompt is displayed below the find card

---

## 6. AI Prompt Pipeline

The AI prompt generator is the core product differentiator. Prompts must be specific to the content of the find — not generic discussion starters.

### 6.1 Input

The AI receives:
- The find's full text (for articles — extracted via the webview or a content extraction API such as Diffbot or Mercury Parser)
- The find's transcript (for videos and podcasts — generated via a transcription service such as AssemblyAI or Whisper at curation time)
- The find's title, author, and category
- The target interest cluster(s) for this find

> Transcription and text extraction happen at curation time (when the find is approved), not at delivery time. This ensures prompts are ready before the find is sent.

### 6.2 Prompt generation rules

The AI must:
- Generate 3–5 prompts per find
- Anchor each prompt to a specific moment, claim, argument, or tension in the content (reference it directly — quote a line, name a specific idea, point to a specific scene or minute mark)
- Vary prompt types across the sequence: e.g., comprehension check → personal reflection → challenge/counterargument → application → connection to broader context
- Write prompts at a reading level appropriate for a general intelligent adult audience
- Avoid: generic openers ("What did you think of this?"), yes/no questions, prompts answerable without having read or watched the content

### 6.3 Delivery

- Prompts are generated when the find is approved and scheduled, not at delivery time.
- Prompts are stored alongside the find and delivered with it.
- No human review of prompts in V1. AI quality scoring during curation reduces the risk of low-quality inputs reaching the prompt generator.

### 6.4 System prompt guidance (for implementation)

The prompt generator should be instructed as follows:

```
You are a discussion facilitator for an intellectual content-sharing app. 
You will receive the full text or transcript of a piece of content.
Your task is to generate 3–5 discussion prompts for a group of 3 strangers 
who have all read or watched this content.

Rules:
- Every prompt must reference something specific from the content: a quote, 
  a specific argument, a scene, a statistic, a named person or idea.
- Do not write prompts that can be answered without engaging with the content.
- Vary the type of thinking required across the prompt sequence 
  (e.g., recall, reflection, challenge, application, connection).
- Write in plain language. Avoid academic or jargon-heavy phrasing.
- Do not number the prompts. Return them as a JSON array of strings.
```

---

## 7. Reputation System

### 7.1 Voting — during the chat window

- Any group member can upvote or downvote any individual response (text or voice note) posted by the other two members.
- Each user can cast one vote per response (upvote or downvote, not both).
- Vote counts are not shown in real time. Users see only whether they have voted on a given response.

### 7.2 Voting — after the chat window closes

- After the 48hr window closes, each user can cast an **overall** upvote or downvote for each of the other two group members.
- This post-session vote reflects their overall impression of the other user's engagement in the group.
- Users have 24 hours after window close to cast their post-session votes.

### 7.3 Score calculation

- Each upvote adds points; each downvote subtracts points.
- In-chat response votes and post-session overall votes are weighted (exact weights to be determined, but post-session overall votes should carry more weight).
- Score is cumulative across all sessions.

### 7.4 Score visibility

- The score is **private**. Only the user sees their own score.
- Score is never displayed to other group members or on public-facing profile pages.
- Score is shown to the user on their own profile as a number and/or a simple visual indicator.

### 7.5 Score consequence — access gate

- If a user's score drops below a defined threshold, they lose access to group chat.
- While below the threshold, they can still receive their daily find and answer prompts solo.
- Access is automatically restored when their score recovers above the threshold.
- When access is gated, the user is notified with a clear, non-punitive message explaining their current status and how to recover it.

### 7.6 Abuse mitigation

- A downvote only affects a user's score if the voting user themselves has a score above the threshold (low-reputation users cannot tank others).
- Flag users who consistently cast downvotes on all peers for human review.
- Separate the report/flag mechanism from the scoring system — users can report inappropriate content independently of voting.
- Score decay during inactivity: **to be decided before launch** (options: freeze, gradual decay after N days of inactivity, periodic partial reset).

---

## 8. Notifications

| Trigger | Timing | Notes |
|---|---|---|
| New find delivered | Once per day | Deep links directly to the find + group chat |
| Group member responds | When any peer posts in the group | Batch if multiple responses arrive within 5 minutes |
| Someone votes on your response | Immediately when a vote is cast | Do not reveal whether it was an upvote or downvote in the notification |
| Group closing in 4 hours | 4 hours before the 48hr window expires | Only sent if the user has not yet responded to at least one prompt |
| Score drops below threshold | When score crosses the access threshold | Tone must be informative, not punitive. Explain solo mode clearly. |

All notifications are opt-out (enabled by default). Users can configure notification preferences per trigger in settings.

---

## 9. User Profile

The profile is a personal archive. It is not a public-facing social page — it is visible only to past group members after a shared session.

### Profile contents

- **Bio:** Short free-text, set during onboarding, editable at any time.
- **Avatar and first name**
- **Past finds:** Browsable list of all finds the user has received, with their own responses visible inline.
- **Past groups:** List of all group sessions the user has participated in. Each entry shows the find, the date, and the other two members' first names and avatars.
- **Connections:** Users can connect with past group members from any session in their group history. Connection is mutual — both users must accept.

### What is NOT on the profile (V1)

- Public reputation score or tier badges
- Leaderboard placement
- Follower or following counts
- Activity feed visible to others

---

## 10. Build Phases

### Phase 1 — MVP (~3 months)
Goal: prove the core loop with a small invited cohort.

- Invite system and invite link validation
- Full onboarding flow (quiz, interest review, bio, avatar)
- Manual find curation by human editors
- Static prompt templates per content type (not AI-generated yet)
- Text-only group chat (no voice notes in Phase 1)
- 48-hour group window
- Progressive prompt unlock (per-user, independent)
- In-chat upvote/downvote on responses
- Post-session overall upvote/downvote per peer
- Reputation score, private to user
- Access gate: score below threshold → solo mode only
- Push notifications (all 5 triggers)
- User profile with past finds, past groups

### Phase 2 — Enhanced (+2 months)
Goal: add the AI layer and richer interaction.

- AI-generated prompts per find (replacing static templates)
- Voice notes in group chat
- AI candidate surfacing for editors + AI quality scoring
- Find favorite and external share
- Direct reply threading inside chat
- Adjacent cluster fallback (solo or join adjacent group — user's choice)
- Score history visualization on profile
- Voice note transcription and content moderation pipeline
- Silent-user nudge notification (4hr prompt to respond)

### Phase 3 — Scale (+3 months)
Goal: open growth, social layer, and content quality feedback loops.

- API-driven content sourcing (fully automated pipeline, editor remains in approval role)
- Connect with past group members (mutual opt-in from profile)
- Recommendation engine: find quality improves over time based on favorites and completion rates
- Score decay model during inactivity
- Expanded interest taxonomy with sub-interests
- Group archive and replay (read-only access to closed sessions)
- Broader access controls (referral tiers, waitlist management)

---

## 11. Open Risks & Decisions

### 11.1 Downvote coordination abuse
Two users can consistently coordinate to downvote the third in every session. Mitigations: require a minimum reputation score to cast downvotes that count; flag suspicious downvote patterns for review; rate-limit post-session overall votes.

### 11.2 Silent users in progressive prompts
If a user never responds to prompt 1, they never see prompts 2–3. The group experience degrades. Mitigation: send a targeted nudge notification after 4 hours of inactivity. If a user is still silent when the window closes, their non-participation should not affect group-level stats.

### 11.3 Score decay during inactivity
Decide before launch whether the score freezes, decays gradually, or resets after a defined inactivity period. Users who take a break should not be unfairly penalized. A grace period (e.g., no decay for up to 7 days of inactivity) is a reasonable starting point.

### 11.4 Voice note moderation
Flagged voice content requires a response path. Auto-transcription + content moderation must be in place before shipping voice notes. This is why voice notes are deferred to Phase 2.

### 11.5 Interest quiz accuracy and cold start
The quiz must produce enough interest signal (at least 3–5 strong interests per user) or cluster formation will fail and early users won't form groups. Validate quiz design with real users before launch.

### 11.6 Content licensing and webview legality
Rendering third-party content in an in-app webview is legally similar to opening it in a mobile browser — the content is fetched from the original server and displayed as-is, which is generally acceptable. However, some publishers actively block or detect webview user agents and may redirect or break. The webview compatibility check during curation (Section 2.3) is the primary mitigation. Do not cache, reproduce, or store article text or media assets on your own servers — fetch only. If a publisher later breaks webview access, the find must be retired from the catalog.

### 11.7 Minimum cluster size for group formation
Define the minimum number of active users a cluster needs before a group of 3 can be reliably formed each day. If the cluster is too small, the adjacent-cluster fallback kicks in. Validate this threshold against expected early user volume.

---

## 12. Constraints & Non-Goals

### Constraints
- Mobile only (iOS + Android). No web client in V1.
- Invite-only access. No public sign-up.
- All finds must be consumable in-app via webview. No external-link fallback. Webview compatibility is verified at curation time.
- Do not cache or store third-party article text, audio, or video on app servers. Content is always fetched live from the source.
- Voice notes require a moderation pipeline before shipping (Phase 2+).
- Score is never public-facing.

### Non-goals (explicitly out of scope for V1–V2)
- Real-time chat (this is async — no presence indicators, no typing indicators)
- Direct messaging between users outside of group sessions
- Public profiles or social follow graphs
- Creator or brand find submissions
- Web client
- Premium or paid tier
- Analytics dashboard for users
- Leaderboards

---

*Document version: 1.1 — updated to reflect in-app webview rendering for all find types. Webview compatibility is now a hard curation requirement. External link fallback removed.*

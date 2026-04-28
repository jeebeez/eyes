# eyes / loopy

A Slack bot that files Jira tickets and kicks off Claude on GitHub. Two
ways to file a ticket: **explicit @-mention**, or **auto-classification**
of messages in customer channels.

## How it works

### Manual (works in any channel the bot is in)

```
@loopy @gopi #bug Login button is dead on Safari
```

Parses the first `@user` mention as the assignee, the first `#tag`
(`#bug`, `#feature`, `#task`) as the issue type, and the rest as the
summary.

### Auto (in monitored customer channels)

Every top-level message in a monitored channel is sent to a Claude Haiku
classifier. If it scores as a bug/feature with confidence ≥
`AUTO_FILE_THRESHOLD` (default `0.85`), the bot files it automatically
and posts the link in-thread.

Channels are monitored when **either**:

- The channel name starts with `MONITOR_CHANNEL_PREFIX` (e.g.
  `carbon-acme`, `carbon-foo` — set this to `carbon-`), **or**
- The channel ID is in the comma-separated `MONITOR_CHANNELS` allowlist.

If the classifier misses one, `@loopy …` still works as the manual
fallback.

### What happens after a ticket is filed

1. Jira issue created in `JIRA_PROJECT_KEY` (assigned if a user was
   resolvable).
2. Mirror GitHub issue created with `@claude` mentioned in the body, so
   the [Claude Code GitHub Action](https://github.com/anthropics/claude-code-action)
   picks it up and starts working.
3. Bot replies in-thread with the Jira + GitHub links.

## Architecture

```
Slack  ──app_mention──┐
                      ├─► API Gateway ─► Lambda (Bolt)
Slack  ──message─────┘                       │
                                             ├─► Haiku classifier (auto path only)
                                             ├─► Jira REST   (create issue)
                                             └─► GitHub API  (create issue, @claude)
                                                                │
                                                                └─► Claude Code Action
```

Single Lambda, signed Slack webhook, no DB. Slack user → Jira accountId
is resolved by email lookup against Jira's `/user/search` endpoint, with
an optional explicit override map (`USER_MAP_JSON`). Channel name lookups
are cached in-memory per warm Lambda.

## Layout

| Path | What it does |
| ---- | ------------ |
| `src/index.js` | Lambda handler, registers `app_mention` + `message` listeners. |
| `src/handler.js` | Shared `fileTicket()` + manual + auto entry points. |
| `src/parse.js` | Pulls `assignee`, `tag`, `title` out of an `@loopy` mention. |
| `src/classify.js` | Claude Haiku classifier (cached system prompt + JSON-schema output). |
| `src/channels.js` | Channel-id → name resolver, with prefix/allowlist match. |
| `src/jira.js` | Jira REST client (create issue, lookup user). |
| `src/github.js` | GitHub REST client (create issue). |
| `src/users.js` | Slack id → Jira accountId / GitHub login. |
| `template.yaml` | SAM template (API Gateway + Lambda). |

## Setup

### 1. Slack app

Create an app at <https://api.slack.com/apps>:

- **OAuth scopes (Bot Token):** `app_mentions:read`, `chat:write`,
  `users:read`, `users:read.email`, `channels:read`, `channels:history`,
  `groups:history` (for private customer channels).
- **Event subscriptions:** subscribe the bot to `app_mention` and
  `message.channels` (and `message.groups` for private channels). Set
  the Request URL to the API Gateway URL after deploy
  (`https://…/Prod/slack/events`).
- Invite the bot to every customer channel you want auto-monitored.
- Install to workspace and copy the **Bot Token** (`xoxb-…`) and
  **Signing Secret**.

### 2. Jira API token

Generate at <https://id.atlassian.com/manage-profile/security/api-tokens>.
Note your project key (e.g. `ENG`) and Atlassian base URL
(`https://your-org.atlassian.net`).

### 3. GitHub token

A fine-grained PAT for the target repo with `Issues: Read & Write`.
Install the [Claude Code GitHub Action](https://github.com/anthropics/claude-code-action)
into the same repo so `@claude` mentions kick off a session.

## Deploy

```bash
npm install
sam build
sam deploy --guided
```

You'll be prompted for the parameters in `template.yaml`. After deploy, the
`SlackEventsUrl` output is your Slack Events Request URL.

## Local dev

```bash
cp .env.example .env   # fill in
npm install
node -e 'require("dotenv").config(); require("@slack/bolt")...'
```

For real local testing use `ngrok` + Slack Socket Mode, or just push to a
dev stack (`sam deploy --config-env dev`).

## Notes & known limits

- Slack expects an ack within 3s. Manual mentions (Jira + GitHub create)
  take ~1–2s combined. Auto path adds one Haiku call (~0.5–1s) on top.
  If you start seeing Slack retries in CloudWatch, split into "ack
  lambda" + "worker lambda" via SQS.
- The auto path has no dedup. Slack retries deliver the same `event_id`,
  so a slow path could result in duplicate tickets. Mitigate via the
  ack/worker split above when it matters.
- Issue type names assume Jira defaults (`Bug`, `Story`, `Task`). If
  your project uses custom names, adjust `TYPE_MAP` in `src/parse.js`
  and the classifier `SCHEMA` enum in `src/classify.js`.
- Pre-filter for the auto path skips: bot messages, thread replies,
  message edits/deletes/joins, and anything under 20 chars. Tune in
  `isClassifiable()` in `src/handler.js`.
- The bot replies in-thread on errors so they don't get lost.

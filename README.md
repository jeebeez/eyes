# eyes / loopy

A Slack bot that files Jira tickets and kicks off Claude on GitHub.

## How it works

In any channel where the bot is installed:

```
@loopy @gopi #bug Login button is dead on Safari
```

The bot:

1. Parses the first `@user` mention as the assignee and the first `#tag`
   (`#bug`, `#feature`, `#task`) as the issue type.
2. Creates a Jira issue in `JIRA_PROJECT_KEY` with the rest of the line as
   the summary, assigned to the matched user.
3. Mirrors it to a GitHub issue and `@claude`-mentions it so the
   [Claude Code GitHub Action](https://github.com/anthropics/claude-code-action)
   picks it up and starts working.
4. Replies in-thread with the Jira and GitHub links.

## Architecture

```
Slack  ──app_mention──►  API Gateway  ──►  Lambda (Bolt)
                                              │
                                              ├──► Jira REST  (create issue)
                                              └──► GitHub API (create issue, @claude)
                                                                 │
                                                                 └──► Claude Code Action
```

Single Lambda, signed Slack webhook, no DB. Slack user → Jira accountId is
resolved by email lookup against Jira's `/user/search` endpoint, with an
optional explicit override map (`USER_MAP_JSON`).

## Layout

| Path | What it does |
| ---- | ------------ |
| `src/index.js` | Lambda handler, registers the Bolt `app_mention` listener. |
| `src/handler.js` | End-to-end flow for one mention. |
| `src/parse.js` | Pulls `assignee`, `tag`, `title` out of the message. |
| `src/jira.js` | Jira REST client (create issue, lookup user). |
| `src/github.js` | GitHub REST client (create issue). |
| `src/users.js` | Slack id → Jira accountId / GitHub login. |
| `template.yaml` | SAM template (API Gateway + Lambda). |

## Setup

### 1. Slack app

Create an app at <https://api.slack.com/apps>:

- **OAuth scopes (Bot Token):** `app_mentions:read`, `chat:write`,
  `users:read`, `users:read.email`.
- **Event subscriptions:** subscribe the bot to `app_mention`. Set the
  Request URL to the API Gateway URL after deploy
  (`https://…/Prod/slack/events`).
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

- Slack expects an ack within 3s. Jira + GitHub create take ~1–2s
  combined; if you start hitting timeouts, split into "ack lambda" +
  "worker lambda" via SQS.
- Issue type names assume Jira defaults (`Bug`, `Story`, `Task`). If your
  project uses custom names, adjust `TYPE_MAP` in `src/parse.js`.
- The bot replies in-thread on errors so they don't get lost.

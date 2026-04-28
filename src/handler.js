const { parseMessage } = require('./parse');
const { createIssue: createJiraIssue } = require('./jira');
const { createIssue: createGithubIssue } = require('./github');
const { resolveUser } = require('./users');
const { classify } = require('./classify');
const { shouldMonitor } = require('./channels');

const HELP =
  "Try `@loopy @assignee #bug short title` (or `#feature` / `#task`).";

const TYPE_TO_TAG = { Bug: 'bug', Story: 'feature', Task: 'task' };

async function fileTicket({
  client,
  summary,
  issueType,
  tag,
  assigneeSlackId,
  reporterSlackId,
  channelId,
  threadTs,
  source,
}) {
  const assignee = assigneeSlackId
    ? await resolveUser(client, assigneeSlackId)
    : {};

  const description =
    `Filed from Slack ${source} by <@${reporterSlackId}> in <#${channelId}>.` +
    (assignee.email ? ` Assigned to ${assignee.email}.` : '');

  const jira = await createJiraIssue({
    summary,
    issueType,
    assigneeAccountId: assignee.jiraAccountId,
    description,
  });

  let githubLine = '';
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_OWNER && process.env.GITHUB_REPO) {
    const gh = await createGithubIssue({
      title: `[${jira.key}] ${summary}`,
      body:
        `Mirrored from Jira: ${jira.url}\n\n` +
        `@claude please pick this up and propose a fix.`,
      labels: [tag],
      assignees: assignee.github ? [assignee.github] : undefined,
    });
    githubLine = `\nGitHub: ${gh.url} (pinged @claude)`;
  }

  await client.chat.postMessage({
    channel: channelId,
    thread_ts: threadTs,
    text: `Filed *${jira.key}* — ${jira.url}${githubLine}`,
  });

  return { jira };
}

async function handleAppMention({ event, client, say }) {
  const reply = (text) =>
    say({ thread_ts: event.thread_ts || event.ts, text });

  const { assigneeSlackId, tag, issueType, title } = parseMessage(event.text);

  if (!issueType) {
    await reply(`I didn't see a #bug, #feature, or #task tag. ${HELP}`);
    return;
  }
  if (!title) {
    await reply(`Got #${tag} but no title — add the summary after the tag.`);
    return;
  }

  await fileTicket({
    client,
    summary: title,
    issueType,
    tag,
    assigneeSlackId,
    reporterSlackId: event.user,
    channelId: event.channel,
    threadTs: event.thread_ts || event.ts,
    source: 'mention',
  });
}

function isClassifiable(event) {
  if (event.subtype) return false;
  if (event.bot_id) return false;
  if (event.thread_ts && event.thread_ts !== event.ts) return false;
  if (!event.text || event.text.length < 20) return false;
  return true;
}

async function handleAutoMessage({ event, client, logger }) {
  if (!isClassifiable(event)) return;
  if (!process.env.ANTHROPIC_API_KEY) return;
  if (!(await shouldMonitor(client, event.channel))) return;

  let result;
  try {
    result = await classify(event.text);
  } catch (err) {
    logger.error({ err, text: event.text }, 'classifier failed');
    return;
  }

  const threshold = Number(process.env.AUTO_FILE_THRESHOLD || '0.85');
  if (!result.is_bug || result.confidence < threshold) return;

  await fileTicket({
    client,
    summary: result.title,
    issueType: result.type,
    tag: TYPE_TO_TAG[result.type] || 'bug',
    assigneeSlackId: null,
    reporterSlackId: event.user,
    channelId: event.channel,
    threadTs: event.ts,
    source: `(auto, confidence ${result.confidence.toFixed(2)})`,
  });
}

module.exports = { handleAppMention, handleAutoMessage };

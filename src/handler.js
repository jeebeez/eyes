const { parseMessage } = require('./parse');
const { createIssue: createJiraIssue } = require('./jira');
const { createIssue: createGithubIssue } = require('./github');
const { resolveUser } = require('./users');

const HELP =
  "Try `@loopy @assignee #bug short title` (or `#feature` / `#task`).";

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

  const assignee = await resolveUser(client, assigneeSlackId);

  const description =
    `Filed from Slack by <@${event.user}> in <#${event.channel}>.` +
    (assignee.email ? ` Assigned to ${assignee.email}.` : '');

  const jira = await createJiraIssue({
    summary: title,
    issueType,
    assigneeAccountId: assignee.jiraAccountId,
    description,
  });

  let githubLine = '';
  if (process.env.GITHUB_TOKEN && process.env.GITHUB_OWNER && process.env.GITHUB_REPO) {
    const ghAssignees = assignee.github ? [assignee.github] : undefined;
    const gh = await createGithubIssue({
      title: `[${jira.key}] ${title}`,
      body:
        `Mirrored from Jira: ${jira.url}\n\n` +
        `@claude please pick this up and propose a fix.`,
      labels: [tag],
      assignees: ghAssignees,
    });
    githubLine = `\nGitHub: ${gh.url} (pinged @claude)`;
  }

  await reply(`Created *${jira.key}* — ${jira.url}${githubLine}`);
}

module.exports = { handleAppMention };

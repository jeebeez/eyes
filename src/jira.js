function basicAuth() {
  return Buffer.from(
    `${process.env.JIRA_EMAIL}:${process.env.JIRA_API_TOKEN}`
  ).toString('base64');
}

async function createIssue({ summary, issueType, assigneeAccountId, description }) {
  const url = `${process.env.JIRA_BASE_URL}/rest/api/3/issue`;
  const body = {
    fields: {
      project: { key: process.env.JIRA_PROJECT_KEY },
      summary,
      issuetype: { name: issueType },
      ...(assigneeAccountId && { assignee: { accountId: assigneeAccountId } }),
      ...(description && {
        description: {
          type: 'doc',
          version: 1,
          content: [
            { type: 'paragraph', content: [{ type: 'text', text: description }] },
          ],
        },
      }),
    },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basicAuth()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(`Jira create failed: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  return {
    key: data.key,
    url: `${process.env.JIRA_BASE_URL}/browse/${data.key}`,
  };
}

async function findAccountIdByEmail(email) {
  const url = `${process.env.JIRA_BASE_URL}/rest/api/3/user/search?query=${encodeURIComponent(email)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Basic ${basicAuth()}` },
  });
  if (!res.ok) return null;
  const users = await res.json();
  return users[0]?.accountId ?? null;
}

module.exports = { createIssue, findAccountIdByEmail };

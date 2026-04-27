const { findAccountIdByEmail } = require('./jira');

let cachedOverrides;

function overrides() {
  if (cachedOverrides) return cachedOverrides;
  try {
    cachedOverrides = JSON.parse(process.env.USER_MAP_JSON || '{}');
  } catch {
    cachedOverrides = {};
  }
  return cachedOverrides;
}

async function resolveUser(client, slackId) {
  if (!slackId) return {};

  const map = overrides();
  if (map[slackId]) return map[slackId];

  const info = await client.users.info({ user: slackId });
  const email = info.user?.profile?.email;
  if (!email) return {};

  const jiraAccountId = await findAccountIdByEmail(email);
  return { email, jiraAccountId };
}

module.exports = { resolveUser };

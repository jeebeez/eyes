async function createIssue({ title, body, labels, assignees }) {
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const url = `https://api.github.com/repos/${owner}/${repo}/issues`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title, body, labels, assignees }),
  });

  if (!res.ok) {
    throw new Error(`GitHub create failed: ${res.status} ${await res.text()}`);
  }

  const data = await res.json();
  return { number: data.number, url: data.html_url };
}

module.exports = { createIssue };

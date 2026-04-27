const TYPE_MAP = {
  bug: 'Bug',
  feature: 'Story',
  story: 'Story',
  task: 'Task',
};

function parseMessage(rawText) {
  // Strip the bot's own mention (the first <@...> in an app_mention payload).
  const text = rawText.replace(/<@[A-Z0-9]+>/, '').trim();

  // First remaining user mention becomes the assignee.
  const userMatch = text.match(/<@([A-Z0-9]+)>/);
  const assigneeSlackId = userMatch ? userMatch[1] : null;

  // First hashtag selects the issue type.
  const tagMatch = text.match(/#(\w+)/);
  const tag = tagMatch ? tagMatch[1].toLowerCase() : null;
  const issueType = tag ? TYPE_MAP[tag] : null;

  // Title is everything after the hashtag, with user mentions stripped.
  let title = text;
  if (tagMatch) {
    title = text.slice(text.indexOf(tagMatch[0]) + tagMatch[0].length);
  }
  title = title.replace(/<@[A-Z0-9]+>/g, '').replace(/\s+/g, ' ').trim();

  return { assigneeSlackId, tag, issueType, title };
}

module.exports = { parseMessage };

const cache = new Map();

async function getChannelName(client, channelId) {
  if (cache.has(channelId)) return cache.get(channelId);
  try {
    const res = await client.conversations.info({ channel: channelId });
    const name = res.channel?.name ?? null;
    cache.set(channelId, name);
    return name;
  } catch {
    cache.set(channelId, null);
    return null;
  }
}

async function shouldMonitor(client, channelId) {
  const allowlist = (process.env.MONITOR_CHANNELS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowlist.includes(channelId)) return true;

  const prefix = process.env.MONITOR_CHANNEL_PREFIX;
  if (!prefix) return false;

  const name = await getChannelName(client, channelId);
  return Boolean(name && name.startsWith(prefix));
}

module.exports = { shouldMonitor, getChannelName };

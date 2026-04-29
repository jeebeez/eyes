require('dotenv').config();

const { App, LogLevel } = require('@slack/bolt');
const { handleAppMention, handleAutoMessage } = require('./handler');

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  appToken: process.env.SLACK_APP_TOKEN,
  socketMode: true,
  logLevel: LogLevel.INFO,
});

app.event('app_mention', async ({ event, client, say, logger }) => {
  try {
    await handleAppMention({ event, client, say });
  } catch (err) {
    logger.error(err);
    await say({
      thread_ts: event.thread_ts || event.ts,
      text: `Something went wrong: ${err.message}`,
    });
  }
});

app.event('message', async ({ event, client, logger }) => {
  try {
    await handleAutoMessage({ event, client, logger });
  } catch (err) {
    logger.error(err, 'auto-message handler failed');
  }
});

(async () => {
  await app.start();
  console.log('loopy is running (socket mode)');
})();

const { App, AwsLambdaReceiver } = require('@slack/bolt');
const { handleAppMention, handleAutoMessage } = require('./handler');

const receiver = new AwsLambdaReceiver({
  signingSecret: process.env.SLACK_SIGNING_SECRET,
});

const app = new App({
  token: process.env.SLACK_BOT_TOKEN,
  receiver,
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

exports.handler = async (event, context, callback) => {
  const slackHandler = await receiver.start();
  return slackHandler(event, context, callback);
};

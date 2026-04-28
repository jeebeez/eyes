const Anthropic = require('@anthropic-ai/sdk');

let client;
function getClient() {
  if (!client) client = new Anthropic.default();
  return client;
}

const SYSTEM = `You classify Slack messages from customer/support channels. \
Decide whether the message describes a bug, feature request, or task that should \
be filed as a ticket.

is_bug=true ONLY when the message clearly describes a defect or product issue \
(broken, error, unexpected behavior, regression, can't do X). Casual chatter, \
status questions, usage help, and off-topic messages are is_bug=false.

type:
- "Bug": defect, error, regression, something broken
- "Story": feature request, new capability
- "Task": work item that's neither a bug nor a feature

confidence: 0.0-1.0. Use >0.9 only when unambiguous.

title: action-oriented summary under 60 chars. Bugs: "X is broken in Y". \
Features: "Add X to Y".`;

const SCHEMA = {
  type: 'object',
  properties: {
    is_bug: { type: 'boolean' },
    confidence: { type: 'number' },
    type: { type: 'string', enum: ['Bug', 'Story', 'Task'] },
    title: { type: 'string' },
  },
  required: ['is_bug', 'confidence', 'type', 'title'],
  additionalProperties: false,
};

async function classify(messageText) {
  const res = await getClient().messages.create({
    model: 'claude-haiku-4-5',
    max_tokens: 256,
    cache_control: { type: 'ephemeral' },
    system: SYSTEM,
    output_config: { format: { type: 'json_schema', schema: SCHEMA } },
    messages: [{ role: 'user', content: messageText }],
  });

  const block = res.content.find((b) => b.type === 'text');
  if (!block) throw new Error('Classifier returned no text');
  return JSON.parse(block.text);
}

module.exports = { classify };

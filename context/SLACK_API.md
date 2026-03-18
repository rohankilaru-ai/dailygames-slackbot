# Slack API Integration Reference

## Authentication

### Token Types

| Token Type | Prefix | Purpose | Where Used |
|------------|--------|---------|------------|
| Bot Token | `xoxb-` | API calls (messages, user info) | `SLACK_BOT_TOKEN` |
| App Token | `xapp-` | Socket Mode WebSocket connection | `SLACK_APP_TOKEN` |
| Signing Secret | (hex) | Verify request authenticity | `SLACK_SIGNING_SECRET` |

### Bolt App Initialization

```javascript
const app = new App({
  token: process.env.SLACK_BOT_TOKEN,      // API calls
  signingSecret: process.env.SLACK_SIGNING_SECRET,  // Request verification
  socketMode: true,                         // WebSocket mode
  appToken: process.env.SLACK_APP_TOKEN,   // Socket Mode auth
});
```

## Events

### `app_mention`

Triggered when someone @mentions the bot.

```javascript
app.event('app_mention', async ({ event, say, client }) => {
  // event.text     - Full message text including mention
  // event.user     - User ID who sent message
  // event.channel  - Channel ID
  // event.ts       - Message timestamp
  // event.thread_ts - Parent thread timestamp (if in thread)
});
```

### `member_joined_channel`

Triggered when any user joins a channel (including the bot).

```javascript
app.event('member_joined_channel', async ({ event, context }) => {
  const botUserId = context?.botUserId;
  if (event.user === botUserId) {
    // Bot was added to channel - register it for daily posts
  }
});
```

## Commands

### `/dailygame`

```javascript
app.command('/dailygame', async ({ ack, respond }) => {
  await ack();  // Acknowledge within 3 seconds
  await respond({ text: 'Today\'s puzzles: ...' });
});
```

## Message Patterns

### Direct Message Handling

```javascript
app.message(/help|leaderboard/i, async ({ message, client }) => {
  // Check if DM
  const res = await client.conversations.info({ channel: message.channel });
  if (!res.channel.is_im) return;
  // Handle DM-specific logic
});
```

## API Methods Used

### `chat.postMessage`

Post a message to a channel or thread.

```javascript
await client.chat.postMessage({
  channel: 'C0AKX14F6L8',
  text: 'Hello!',
  thread_ts: '1234567890.123456',  // Optional: reply in thread
  unfurl_links: false,
  unfurl_media: false,
});
```

### `chat.postEphemeral`

Post a message visible only to one user.

```javascript
await client.chat.postEphemeral({
  channel: 'C0AKX14F6L8',
  user: 'U0AJZA0BMEZ',
  text: 'Only you can see this!',
});
```

### `conversations.replies`

Get messages in a thread.

```javascript
const resp = await client.conversations.replies({
  channel: event.channel,
  ts: event.thread_ts || event.ts,
  limit: 50,
});
// resp.messages = array of message objects
```

### `conversations.info`

Get channel metadata (check if DM, etc.).

```javascript
const res = await client.conversations.info({ channel: message.channel });
if (res.channel.is_im) {
  // It's a direct message
}
```

### `users.info`

Get user details (for display names in leaderboards).

```javascript
const r = await client.users.info({ user: userId });
const name = r.user.profile.display_name || r.user.real_name || r.user.name;
```

## Message Structure

### Event Object

```javascript
{
  type: 'app_mention',
  user: 'U0AJZA0BMEZ',           // Who sent it
  text: '<@U0BOT123> leaderboard wordle',  // Full text with mention
  ts: '1710604800.123456',       // Message timestamp
  channel: 'C0AKX14F6L8',        // Channel ID
  event_ts: '1710604800.123456',
  thread_ts: '1710604700.000000' // If in thread, parent's ts
}
```

### Blocks (Rich Formatting)

```javascript
{
  blocks: [
    {
      type: 'header',
      text: { type: 'plain_text', text: 'Daily Puzzles' }
    },
    {
      type: 'section',
      text: { type: 'mrkdwn', text: '*Wordle:* <http://...|Play>' }
    },
    { type: 'divider' }
  ]
}
```

## Reply Patterns

### Reply in Thread vs Ephemeral

```javascript
async function replyToUser(client, event, text) {
  if (event.thread_ts) {
    // In thread: reply publicly in thread
    await client.chat.postMessage({
      channel: event.channel,
      thread_ts: event.thread_ts,
      text: text,
    });
  } else {
    // Not in thread: ephemeral (only sender sees)
    await client.chat.postEphemeral({
      channel: event.channel,
      user: event.user,
      text: text,
    });
  }
}
```

### Replace @mentions in Leaderboards

Prevent pinging everyone when showing leaderboard:

```javascript
async function replaceMentionPingsWithNames(client, text) {
  const ids = [...text.matchAll(/<@(U[A-Z0-9]+)>/g)].map(m => m[1]);
  const nameMap = {};
  for (const userId of ids) {
    const r = await client.users.info({ user: userId });
    nameMap[userId] = r.user.profile.display_name || r.user.name;
  }
  return text.replace(/<@(U[A-Z0-9]+)>/g, (_, id) => nameMap[id] || 'User');
}
```

## Error Handling

### Socket Mode Disconnects

Slack occasionally disconnects. Handle gracefully:

```javascript
process.on('uncaughtException', (err) => {
  if (err?.message?.includes('server explicit disconnect')) {
    console.warn('Ignoring Slack disconnect (will reconnect).');
    return;
  }
  console.error('Uncaught exception:', err);
});
```

### API Errors

```javascript
try {
  await client.chat.postMessage({ ... });
} catch (err) {
  console.error('Slack API error:', err?.message);
  // Common errors:
  // - channel_not_found: Bot not in channel
  // - not_in_channel: Bot needs to be invited
  // - invalid_auth: Token expired/invalid
  // - rate_limited: Slow down
}
```

## Mentions

### Parsing Mentions

```javascript
function stripMentions(text) {
  return text.replace(/<@[^>]+>/g, '').trim();
}
// "<@U0BOT123> leaderboard wordle" → "leaderboard wordle"
```

### Creating Mentions

```javascript
const mention = `<@${userId}>`;
// Renders as clickable @username
```

## Block Kit Fallback

When using blocks, always include a `text` field for clients that don't render blocks:

```javascript
await client.chat.postMessage({
  channel: channelId,
  text: 'Daily puzzles for today',  // Fallback
  blocks: [
    { type: 'section', text: { type: 'mrkdwn', text: '*Daily puzzles*' } }
  ]
});
```

## Rate Limits

Slack has rate limits per method. The bot generally doesn't hit them, but:

- `chat.postMessage`: ~1/sec sustained
- `users.info`: Cached internally by Bolt
- Burst: Short bursts OK, sustained high volume throttled

Handle with backoff if needed:

```javascript
if (err.code === 'slack_webapi_platform_error' && 
    err.data?.error === 'rate_limited') {
  const retryAfter = err.headers['Retry-After'] || 1;
  await sleep(retryAfter * 1000);
  // Retry
}
```

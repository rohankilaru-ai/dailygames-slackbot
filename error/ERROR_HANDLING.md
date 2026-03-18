# Error Handling Patterns

## Global Exception Handlers

### Uncaught Exceptions

Located at top of `app.js`:

```javascript
process.on('uncaughtException', (err) => {
  if (err?.message && err.message.includes('server explicit disconnect')) {
    console.warn('Ignoring Slack Socket Mode "server explicit disconnect" (Slack will reconnect).');
    return;  // Don't crash - Bolt auto-reconnects
  }
  console.error('Uncaught exception:', err?.message || err);
});
```

### Unhandled Promise Rejections

```javascript
process.on('unhandledRejection', (reason) => {
  const msg = reason && reason.message ? reason.message : String(reason);
  if (msg.includes && msg.includes('server explicit disconnect')) {
    console.warn('Ignoring Slack Socket Mode "server explicit disconnect" (unhandledRejection).');
    return;
  }
  console.error('Unhandled rejection:', msg);
});
```

## Error Categories

### 1. Slack API Errors

| Error Code | Meaning | Resolution |
|------------|---------|------------|
| `channel_not_found` | Channel doesn't exist or bot can't see it | Check channel ID, invite bot |
| `not_in_channel` | Bot not member of channel | `/invite @BotName` |
| `invalid_auth` | Token invalid/expired | Regenerate token |
| `rate_limited` | Too many API calls | Back off, retry after header |
| `missing_scope` | Token lacks required scope | Add scope in Slack app settings |
| `cannot_parse_attachment` | Malformed blocks/attachments | Fix message structure |

### 2. Socket Mode Errors

| Error | Cause | Handling |
|-------|-------|----------|
| `server explicit disconnect` | Slack server-side disconnect | Ignored, auto-reconnect |
| `websocket: close` | Connection dropped | Auto-reconnect by Bolt |
| `ECONNRESET` | Network interruption | Auto-reconnect |

### 3. File System Errors

| Error Code | Meaning | Resolution |
|------------|---------|------------|
| `ENOENT` | File not found | Create file/directory |
| `EACCES` | Permission denied | Check file permissions |
| `ENOSPC` | Disk full | Clear space |

### 4. Data Validation Errors

| Error Type | Cause | Handling |
|------------|-------|----------|
| `NO_PUZZLE` | Couldn't parse puzzle ID | User feedback |
| `NO_GRID` | Couldn't parse grid ID | User feedback |
| `NO_CHANNEL` | Channel data not found | Create channel data |

## Error Handling by Function

### `loadData()`

```javascript
function loadData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    // Validate structure...
    return parsed;
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('loadData failed:', err?.message || err);
    }
    // Return empty structure - don't crash
    return { channels: {}, dailyChannels: [] };
  }
}
```

**Strategy:** Log non-ENOENT errors, return safe default.

### `saveData()`

```javascript
function saveData(payload) {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(payload, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('saveData failed:', err?.message || err);
    return false;
  }
}
```

**Strategy:** Create directory if needed, return success/failure boolean.

### `sendEphemeral()`

```javascript
async function sendEphemeral(client, event, text) {
  if (!event || !event.channel || !event.user) return;
  const msg = (text && String(text).trim()) ? String(text).trim() : ' ';
  try {
    await client.chat.postEphemeral({
      channel: event.channel,
      user: event.user,
      text: msg,
    });
  } catch (err) {
    console.error('sendEphemeral failed:', err?.message || err);
  }
}
```

**Strategy:** Validate inputs, log errors but don't throw.

### `replyToUser()`

```javascript
async function replyToUser(client, event, text) {
  if (!event || !event.channel || !event.user) return;
  const msg = (text != null && String(text).trim()) ? String(text).trim() : ' ';
  try {
    if (event.thread_ts) {
      await client.chat.postMessage({ ... });
    } else {
      await sendEphemeral(client, event, msg);
    }
  } catch (err) {
    console.error('replyToUser failed:', err?.message || err);
  }
}
```

**Strategy:** Thread-aware routing, fallback to ephemeral, log errors.

### `app_mention` Handler

```javascript
app.event('app_mention', async ({ event, say, client }) => {
  try {
    // ... all logic ...
  } catch (err) {
    console.error('app_mention handler error:', err?.message || err, err?.stack);
    try {
      if (client && event) {
        await replyToUser(client, event, "Something went wrong. Try again or say `@SAGBDailyPuzzles help`.");
      }
    } catch (_) {}
  }
});
```

**Strategy:** Wrap entire handler, always try to inform user.

### `findResultInThread()`

```javascript
async function findResultInThread(event, client) {
  // ...
  try {
    resp = await client.conversations.replies({ ... });
  } catch (err) {
    console.error('findResultInThread conversations.replies failed:', err?.message || err);
    return null;
  }
  // ...
}
```

**Strategy:** Return null on failure, let caller handle missing data.

### `postDailyGames()`

```javascript
async function postDailyGames() {
  // ...
  for (const channelId of channelIds) {
    if (channelId === '__legacy__') continue;
    try {
      await app.client.chat.postMessage({ ... });
    } catch (err) {
      console.error(`postDailyGames failed for channel ${channelId}:`, err?.message || err);
    }
  }
  // ...
}
```

**Strategy:** Continue to other channels even if one fails.

## User-Facing Error Messages

### Result Recording Errors

```javascript
// Already submitted today
"You already submitted a result for Wordle today. Only one submission per game per day (Pacific time) is allowed."

// Already submitted this puzzle
"You already submitted a Wordle result for puzzle 1718. I only count your first @mention."

// Wrong puzzle date
"That doesn't look like today's Wordle. Today's is #1722 (Pacific)."

// Save failed
"Your result was recorded but failed to save. Please try again in a moment."

// No puzzle ID found
"I could not find a Wordle puzzle number in that message."
```

### Parsing Errors

```javascript
// Couldn't detect game
"I could not detect a supported game result. Either:
• Paste your Wordle / Sports Connections / Statpad share *in the same message* where you @mention me, or
• Reply in the puzzle thread with your share, then send `@SAGBDailyPuzzles log` in the same thread..."

// Unknown channel
"I couldn't determine the channel. Try again in a channel or thread."

// Unknown user
"I couldn't determine who or where you're messaging from. Try again in a channel or thread."
```

### Leaderboard Errors

```javascript
// No data
"No Wordle results recorded yet in this channel."

// Unknown game
"I can show leaderboards for `wordle`, `sports connections`, `statpad`, and `statpad nfl`..."
```

### Channel Registration Errors

```javascript
// No channels registered
"No channels are registered for daily posts right now. On Railway (and after any deploy/restart) the list resets, so the only reliable fix is to set the channel ID in Railway:
1. In Slack: right-click the channel → *View channel details* → copy the *Channel ID*...
2. In Railway: your service → *Variables* → add `DAILY_GAMES_CHANNEL_ID`..."
```

## Error Return Patterns

### Record Functions Return Objects

```javascript
// Success
return { alreadySubmitted: false, solved: true };

// Duplicate today
return { alreadySubmittedToday: true };

// Duplicate puzzle
return { alreadySubmitted: true };

// Missing data
return { error: 'NO_PUZZLE' };
return { error: 'NO_CHANNEL' };

// Save failed
return { saveError: true };
```

### Caller Checks Return

```javascript
result = recordWordleResult(channelId, userId, parsed);

if (result.saveError) {
  await replyToUser(client, event, "Your result was recorded but failed to save...");
  return;
}
if (result.alreadySubmittedToday) {
  await replyToUser(client, event, "You already submitted a result for Wordle today...");
  return;
}
if (result.alreadySubmitted) {
  await replyToUser(client, event, `You already submitted a Wordle result for puzzle ${parsed.puzzleId}...`);
  return;
}
// Success path
```

## Logging Conventions

### Log Format

```javascript
console.log('[component] message', data);
console.warn('Warning message:', details);
console.error('Error description:', err?.message || err);
```

### What Gets Logged

| Level | What | Example |
|-------|------|---------|
| `log` | Normal operations | `[app_mention] received C0AKX..., U0AJZ..., "leaderboa..."` |
| `warn` | Expected issues | `Ignoring Slack Socket Mode disconnect` |
| `error` | Failures | `saveData failed: ENOSPC` |

### Sensitive Data

- Never log tokens or secrets
- User IDs are OK (not PII)
- Channel IDs are OK
- Full message text truncated for privacy

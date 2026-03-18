# Recovery Mechanisms

## Automatic Recovery

### 1. Socket Mode Auto-Reconnect

**Mechanism:** Slack Bolt automatically reconnects on disconnection.

**Implementation:**
```javascript
process.on('uncaughtException', (err) => {
  if (err?.message && err.message.includes('server explicit disconnect')) {
    console.warn('Ignoring Slack Socket Mode "server explicit disconnect" (Slack will reconnect).');
    return;  // Don't crash - let Bolt reconnect
  }
  // Only crash on real errors
});
```

**Recovery Time:** ~1-5 seconds typically

**Logged As:**
```
Ignoring Slack Socket Mode "server explicit disconnect" (Slack will reconnect).
```

### 2. Data File Auto-Creation

**Mechanism:** If `leaderboard.json` doesn't exist, create empty structure.

**Implementation:**
```javascript
function loadData() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.error('loadData failed:', err?.message || err);
    }
    // Return safe empty structure
    return { channels: {}, dailyChannels: [] };
  }
}
```

**Trigger:** First run, or after data file deletion.

### 3. Directory Auto-Creation

**Mechanism:** Create data directory if missing on save.

**Implementation:**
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

### 4. Channel Auto-Registration

**Mechanism:** When bot joins a channel, automatically register for daily posts.

**Implementation:**
```javascript
app.event('member_joined_channel', async ({ event, context }) => {
  const botUserId = context?.botUserId;
  if (!botUserId || event.user !== botUserId) return;
  const channelId = event.channel;
  
  if (!data.dailyChannels.includes(channelId)) {
    data.dailyChannels.push(channelId);
  }
  getChannelData(channelId);  // Initializes channel structure
  saveData(data);
});
```

**Trigger:** `/invite @BotName` in any channel.

### 5. Channel Data Auto-Initialization

**Mechanism:** Create empty game data when accessing new channel.

**Implementation:**
```javascript
function getChannelData(channelId) {
  if (channelId == null || channelId === '') return null;
  if (!data.channels) data.channels = {};
  if (!data.channels[channelId]) {
    data.channels[channelId] = emptyChannelData();
  }
  return data.channels[channelId];
}
```

## Graceful Degradation

### 1. Failed API Calls Don't Crash

**Pattern:** Catch errors, log, continue.

```javascript
async function sendEphemeral(client, event, text) {
  if (!event || !event.channel || !event.user) return;
  try {
    await client.chat.postEphemeral({ ... });
  } catch (err) {
    console.error('sendEphemeral failed:', err?.message || err);
    // Don't throw - bot continues running
  }
}
```

### 2. Multi-Channel Failure Isolation

**Pattern:** One channel failure doesn't affect others.

```javascript
async function postDailyGames() {
  for (const channelId of channelIds) {
    try {
      await app.client.chat.postMessage({ channel: channelId, ... });
    } catch (err) {
      console.error(`postDailyGames failed for channel ${channelId}:`, err);
      // Continue to next channel
    }
  }
}
```

### 3. Parse Failures Return Null

**Pattern:** Unparseable input returns null, not error.

```javascript
function parseGameResult(text) {
  if (text == null || typeof text !== 'string') return null;
  text = text.trim();
  if (!text) return null;
  
  // Try each game pattern
  const wordleMatch = text.match(/Wordle\s+([\d,]+)\s+([1-6X])\/6/i);
  if (wordleMatch) {
    return { game: 'wordle', ... };
  }
  
  // No match = null (not an error)
  return null;
}
```

### 4. Thread Scan Fallback

**Pattern:** If can't find result in thread, inform user.

```javascript
let parsed = parseGameResult(cleaned);
if (!parsed) {
  parsed = await findResultInThread(event, client);
}
if (!parsed) {
  await replyToUser(client, event, 
    'I could not detect a supported game result...');
  return;  // Graceful exit
}
```

### 5. Blocks Fallback to Text

**Pattern:** Extract text from blocks if event.text is truncated.

```javascript
let rawText = event?.text ?? '';
if ((!rawText || rawText.length < 50) && event?.blocks?.length) {
  const fromBlocks = getTextFromBlocks(event.blocks);
  if (fromBlocks && fromBlocks.length > rawText.length) {
    rawText = fromBlocks;
  }
}
```

## Data Recovery

### 1. Legacy Data Migration

**Mechanism:** Convert old flat structure to per-channel on load.

```javascript
// Old format: { wordle: {...}, connections: {...} }
// New format: { channels: { C123: { wordle: {...} } }, dailyChannels: [] }

if (parsed && !parsed.channels) {
  const migrated = { channels: {}, dailyChannels: [] };
  const legacy = emptyChannelData();
  if (parsed.wordle) legacy.wordle = parsed.wordle;
  if (parsed.connections) legacy.connections = parsed.connections;
  // ... other games
  
  const targetId = DAILY_GAMES_CHANNEL_IDS[0] || '__legacy__';
  migrated.channels[targetId] = legacy;
  return migrated;
}
```

### 2. Bad Data Cleanup (Statpad Football #25)

**Mechanism:** One-time removal of known bad data.

```javascript
function removeStatpadFootballPuzzle25(payload) {
  let changed = false;
  Object.keys(payload.channels || {}).forEach((channelId) => {
    const ch = payload.channels[channelId];
    const puzzle25 = ch?.statpadFootball?.perPuzzle?.['25'];
    if (!puzzle25?.submissions) return;
    
    Object.keys(puzzle25.submissions).forEach((userId) => {
      delete puzzle25.submissions[userId];
      changed = true;
    });
  });
  return changed;
}

// Run on startup
if (removeStatpadFootballPuzzle25(data)) {
  saveData(data);
  console.log('Migrated: removed mistaken Statpad Football #25 entries.');
}
```

### 3. Startup Data Reconciliation

**Mechanism:** Ensure env channels are registered.

```javascript
// On startup, sync env channels to dailyChannels
if (data.channels && data.dailyChannels && !data.dailyChannels.length && DAILY_GAMES_CHANNEL_IDS.length) {
  DAILY_GAMES_CHANNEL_IDS.forEach((channelId) => {
    if (!data.channels[channelId]) {
      data.channels[channelId] = emptyChannelData();
    }
    if (!data.dailyChannels.includes(channelId)) {
      data.dailyChannels.push(channelId);
    }
  });
  saveData(data);
}
```

## User Feedback

### 1. Always Inform User of Failures

```javascript
if (result.saveError) {
  await replyToUser(client, event, 
    "Your result was recorded but failed to save. Please try again in a moment.");
  return;
}
```

### 2. Suggest Fixes in Error Messages

```javascript
if (numChannels === 0) {
  await replyToUser(client, event,
    "No channels are registered for daily posts right now...\n\n" +
    "1. In Slack: right-click the channel → *View channel details* → copy the *Channel ID*\n" +
    "2. In Railway: your service → *Variables* → add `DAILY_GAMES_CHANNEL_ID`..."
  );
}
```

### 3. Catch-All Handler Response

```javascript
app.event('app_mention', async ({ event, say, client }) => {
  try {
    // ... main logic
  } catch (err) {
    console.error('app_mention handler error:', err?.message || err, err?.stack);
    try {
      await replyToUser(client, event, 
        "Something went wrong. Try again or say `@SAGBDailyPuzzles help`.");
    } catch (_) {}
  }
});
```

## Recovery Scripts

### Manual Statpad Fix Script

`scripts/fix-statpad-football-25.js`:

```bash
LEADERBOARD_FILE=data/leaderboard.json node scripts/fix-statpad-football-25.js
```

### Manual Data Edit

1. Stop bot
2. Edit `leaderboard.json` directly
3. Validate JSON: `cat leaderboard.json | jq .`
4. Restart bot

### Reset to Clean State

```bash
# Backup current data
cp data/leaderboard.json data/leaderboard.backup.json

# Reset
rm data/leaderboard.json

# Restart - will create fresh file
npm start
```

## Monitoring Recovery

### Log Indicators

| Log Message | Recovery Type |
|-------------|---------------|
| `Ignoring Slack Socket Mode "server explicit disconnect"` | Socket reconnect |
| `loadData failed:` | Data load fallback |
| `saveData failed:` | Save failed (retry later) |
| `Migrated: removed mistaken Statpad Football #25` | Bad data cleanup |
| `postDailyGames failed for channel X:` | Channel-isolated failure |

### Health Check

No built-in health endpoint, but can verify via:
1. `/dailygame` command responds
2. `@BotName help` responds
3. `@BotName post today` succeeds

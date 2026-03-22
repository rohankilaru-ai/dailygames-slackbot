# Debugging Guide

## Quick Diagnostics

### Is the Bot Running?

**Local:**
```bash
# Check process
ps aux | grep "node src/app.js"

# Check logs
npm start  # Watch output
```

**Railway:**
- Dashboard → Service → Logs
- Look for: "Daily Games Slack bot is running."

### Is Socket Mode Connected?

Look for these log patterns:

```
✓ Connected to Slack
ⓘ Websocket heartbeat detected
```

Disconnection:
```
Ignoring Slack Socket Mode "server explicit disconnect"
```
(This is OK - auto-reconnects)

### Test Basic Commands

1. `/dailygame` - Should show puzzle links
2. `@BotName help` - Should show help text
3. `@BotName post today` - Should post daily threads

## Log Analysis

### Enable Verbose Logging

Add to top of `app.js` for debugging:

```javascript
// Temporary debug logging
const originalLog = console.log;
console.log = (...args) => {
  originalLog(new Date().toISOString(), ...args);
};
```

### Key Log Messages

| Log | Meaning |
|-----|---------|
| `Daily Games Slack bot is running.` | Startup successful |
| `[app_mention] received C0AKX..., U0AJZ..., "leaderboa..."` | Mention event received |
| `Posting daily game messages for new day (3 AM PT).` | Cron triggered |
| `Posted daily game threads for today to N channel(s).` | Daily posts sent |
| `saveData failed: ...` | Data persistence issue |
| `Migrated: removed mistaken Statpad Football #25 entries.` | One-time migration ran |

### Slack Event Debugging

Add before event handlers:

```javascript
app.event('app_mention', async ({ event, say, client }) => {
  console.log('[DEBUG app_mention]', JSON.stringify(event, null, 2));
  // ... rest of handler
});
```

## Testing Locally

### Run Unit Tests

```bash
# Puzzle date tests
npm test

# Inline app.js tests
RUN_TESTS=1 node src/app.js
```

### Test Parsing Manually

```javascript
// Add to bottom of app.js temporarily
const testShare = `Wordle 1,718 5/6

⬛🟨⬛⬛⬛
🟩🟩🟩🟩🟩`;

console.log('Parse result:', parseGameResult(testShare));
```

### Test Date Calculations

```javascript
// In Node REPL or test file
const { getWordlePuzzleIdToday, getStatpadGameIdsToday } = require('./src/puzzleDates');
console.log('Today Wordle:', getWordlePuzzleIdToday());
console.log('Today Statpad:', getStatpadGameIdsToday());
```

### Simulate a specific puzzle ID (no clock override)

Use `PUZZLE_OVERRIDE_*` env vars (see `context/CONFIGURATION.md`) so the bot accepts a fixed puzzle number without changing system time.

## Data Inspection

### View Current Data

```bash
cat data/leaderboard.json | jq .
```

### Check Specific Channel

```bash
cat data/leaderboard.json | jq '.channels["C0AKX14F6L8"]'
```

### Check Specific Game

```bash
cat data/leaderboard.json | jq '.channels["C0AKX14F6L8"].wordle'
```

### Find User's Submissions

```bash
cat data/leaderboard.json | jq '.. | .submissions? | select(. != null) | .["U0AJZA0BMEZ"]? | select(. != null)'
```

## Common Debug Scenarios

### Message Not Parsed

1. **Get raw message text:**
   ```javascript
   console.log('Raw text:', event.text);
   console.log('Cleaned:', stripMentions(event.text));
   ```

2. **Check blocks fallback:**
   ```javascript
   console.log('Blocks:', JSON.stringify(event.blocks, null, 2));
   console.log('From blocks:', getTextFromBlocks(event.blocks));
   ```

3. **Test regex directly:**
   ```javascript
   const text = "Wordle 1,718 5/6";
   console.log('Match:', text.match(/Wordle\s+([\d,]+)\s+([1-6X])\/6/i));
   ```

### Wrong Game Detected (Statpad)

1. **Check what was parsed:**
   ```javascript
   const parsed = parseGameResult(text);
   console.log('Detected game:', parsed?.game);
   console.log('Puzzle ID:', parsed?.puzzleId);
   ```

2. **Check today's IDs:**
   ```javascript
   console.log('Today Statpad IDs:', getStatpadGameIdsToday());
   // If parsed.puzzleId matches baseball ID → baseball
   // If matches football ID → football
   ```

3. **Check disambiguation clues:**
   ```javascript
   console.log('Has ⚾:', /⚾/.test(text));
   console.log('Has 🏈:', /🏈/.test(text));
   console.log('Has /NFL:', /\/NFL/i.test(text));
   console.log('Has "BA":', /\bBA\b/i.test(text));
   ```

### Leaderboard Not Showing User

1. **Check if submission exists:**
   ```bash
   cat data/leaderboard.json | jq '.channels["CHANNEL_ID"].wordle.perPuzzle["PUZZLE_ID"].submissions'
   ```

2. **Check user data:**
   ```bash
   cat data/leaderboard.json | jq '.channels["CHANNEL_ID"].wordle.perUser["USER_ID"]'
   ```

3. **Debug leaderboard builder:**
   ```javascript
   const ch = getChannelData('C0AKX14F6L8');
   console.log('Wordle data:', JSON.stringify(ch.wordle, null, 2));
   const lb = buildWordleOverallLeaderboard(ch.wordle);
   console.log('Leaderboard:', lb);
   ```

### Daily Posts Missing Channel

1. **Check registered channels:**
   ```bash
   cat data/leaderboard.json | jq '.dailyChannels'
   ```

2. **Check env var:**
   ```bash
   echo $DAILY_GAMES_CHANNEL_ID
   ```

3. **Debug getDailyChannelsList:**
   ```javascript
   console.log('Daily channels:', getDailyChannelsList());
   ```

## Railway Debugging

### View Logs

Railway dashboard → Service → Logs

Or CLI:
```bash
railway logs
```

### Check Environment

Railway dashboard → Service → Variables

### SSH into Container

Not directly supported. Use logs or:

```bash
# Add debug endpoint temporarily
app.command('/debug', async ({ ack, respond }) => {
  await ack();
  await respond({
    text: `
Channels: ${getDailyChannelsList().join(', ')}
Data file: ${DATA_FILE}
Data exists: ${fs.existsSync(DATA_FILE)}
    `
  });
});
```

### Check Volume

1. Create a debug command that reads file
2. Or check volume in Railway dashboard
3. Volume should show `leaderboard.json`

## Slack API Debugging

### Check API Response

```javascript
try {
  const result = await client.chat.postMessage({ ... });
  console.log('API success:', result.ok, result.ts);
} catch (err) {
  console.error('API error:', {
    code: err.code,
    message: err.message,
    data: err.data,
  });
}
```

### Test Scopes

```javascript
// Try to call an API method
try {
  await client.auth.test();
  console.log('Auth OK');
} catch (err) {
  console.error('Auth failed:', err.message);
}
```

### Inspect Event

```javascript
app.event('app_mention', async ({ event, context, body }) => {
  console.log('Event:', event);
  console.log('Context:', context);
  console.log('Body:', body);
});
```

## Memory Debugging

### Check Memory Usage

```javascript
const used = process.memoryUsage();
console.log('Memory:', {
  rss: Math.round(used.rss / 1024 / 1024) + ' MB',
  heapTotal: Math.round(used.heapTotal / 1024 / 1024) + ' MB',
  heapUsed: Math.round(used.heapUsed / 1024 / 1024) + ' MB',
});
```

### Heap Snapshot

```javascript
// Requires --inspect flag
const v8 = require('v8');
v8.writeHeapSnapshot();
```

## Quick Fixes

### Force Data Reload

Restart the bot. `loadData()` runs on startup.

### Clear Stuck State

Delete `leaderboard.json` and restart (loses all data).

### Reset Channel Registration

```javascript
// In data file, clear dailyChannels
{
  "channels": { ... },
  "dailyChannels": []
}
```

### Fix Corrupted JSON

```bash
# Validate JSON
cat data/leaderboard.json | jq . > /dev/null

# If error, use online JSON validator to find issue
# Common: trailing comma, missing quote, wrong brackets
```

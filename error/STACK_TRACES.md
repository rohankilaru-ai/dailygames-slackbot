# Stack Trace Analysis Guide

## Common Stack Traces

### 1. Maximum Call Stack Size Exceeded

```
RangeError: Maximum call stack size exceeded
    at replyToUser (/app/src/app.js:...)
    at replyToUser (/app/src/app.js:...)
    at replyToUser (/app/src/app.js:...)
```

**Cause:** Infinite recursion in `replyToUser()`.

**Root Cause:** The else branch (ephemeral path) was calling `replyToUser()` again instead of `sendEphemeral()`.

**Fix:** Ensure ephemeral branch calls `sendEphemeral()` directly:
```javascript
} else {
  await sendEphemeral(client, event, msg);  // NOT replyToUser()
}
```

### 2. Invalid Auth

```
Error: An API error occurred: invalid_auth
    at Object.platformErrorFromResult (/app/node_modules/@slack/web-api/...)
    at WebClient.apiCall (/app/node_modules/@slack/web-api/...)
```

**Cause:** Bot token is invalid.

**Fix:**
1. Regenerate token in Slack app settings
2. Update `SLACK_BOT_TOKEN` env var
3. Restart bot

### 3. Channel Not Found

```
Error: An API error occurred: channel_not_found
    at Object.platformErrorFromResult (...)
    at WebClient.apiCall (...)
    at postDailyGames (/app/src/app.js:...)
```

**Cause:** Channel ID in `DAILY_GAMES_CHANNEL_ID` doesn't exist or bot can't see it.

**Fix:**
1. Verify channel ID is correct
2. Ensure bot is invited to channel
3. Check channel isn't private without bot access

### 4. Cannot Read Properties of Undefined

```
TypeError: Cannot read properties of undefined (reading 'submissions')
    at recordWordleResult (/app/src/app.js:...)
```

**Cause:** Data structure not initialized properly.

**Fix:** Check `getChannelData()` returns valid structure:
```javascript
const ch = getChannelData(channelId);
if (!ch) return { error: 'NO_CHANNEL' };
if (!ch.wordle) ch.wordle = { perPuzzle: {}, perUser: {} };
```

### 5. JSON Parse Error

```
SyntaxError: Unexpected token < in JSON at position 0
    at JSON.parse (<anonymous>)
    at loadData (/app/src/app.js:...)
```

**Cause:** `leaderboard.json` contains invalid JSON (possibly HTML error page).

**Fix:**
1. Check file contents manually
2. Restore from backup
3. Delete and let bot create fresh file

### 6. ENOENT File Not Found

```
Error: ENOENT: no such file or directory, open '/data/leaderboard.json'
    at Object.openSync (node:fs:...)
    at Object.readFileSync (node:fs:...)
    at loadData (/app/src/app.js:...)
```

**Note:** This is handled gracefully - returns empty structure.

**If problematic:**
1. Check `LEADERBOARD_FILE` path
2. Ensure volume is mounted (Railway)
3. Check directory exists

### 7. Socket Mode Disconnection

```
Error: server explicit disconnect
    at SocketModeClient.<anonymous> (...)
```

**Handling:** Ignored by global exception handler, auto-reconnects.

**If persistent:**
1. Check Slack status (status.slack.com)
2. Verify app token is valid
3. Check Socket Mode is enabled

### 8. Rate Limited

```
Error: An API error occurred: rate_limited
    at Object.platformErrorFromResult (...)
    at WebClient.apiCall (...)
```

**Cause:** Too many API calls too fast.

**Fix:**
1. Implement backoff
2. Check Retry-After header
3. Reduce API call frequency

## Reading Stack Traces

### Anatomy

```
Error: Something went wrong           ← Error type and message
    at functionName (file:line:col)   ← Where error occurred
    at callingFunction (file:line)    ← Who called that function
    at anotherFunction (file:line)    ← Further up the call stack
    ...
```

### Key Files

| File | Contains |
|------|----------|
| `/app/src/app.js` | Main bot logic |
| `/app/src/puzzleDates.js` | Date calculations |
| `/app/node_modules/@slack/bolt/...` | Slack Bolt framework |
| `/app/node_modules/@slack/web-api/...` | Slack API client |

### Common Patterns

**Internal error (our code):**
```
    at someFunction (/app/src/app.js:123:45)
```

**Slack API error:**
```
    at WebClient.apiCall (/app/node_modules/@slack/web-api/...)
    at Object.platformErrorFromResult (...)
```

**Node.js internal:**
```
    at Object.openSync (node:fs:...)
    at JSON.parse (<anonymous>)
```

## Extracting Information

### From Error Object

```javascript
try {
  // ...
} catch (err) {
  console.error({
    name: err.name,           // 'Error', 'TypeError', etc.
    message: err.message,     // Human-readable message
    code: err.code,           // 'ENOENT', 'invalid_auth', etc.
    stack: err.stack,         // Full stack trace
    data: err.data,           // Slack-specific error data
  });
}
```

### Slack Error Details

```javascript
catch (err) {
  if (err.code === 'slack_webapi_platform_error') {
    console.error('Slack API error:', err.data?.error);
    // err.data might contain:
    // { ok: false, error: 'channel_not_found', ... }
  }
}
```

## Logging Stack Traces

### Current Pattern

```javascript
console.error('someFunction failed:', err?.message || err);
```

### With Full Stack

```javascript
console.error('someFunction failed:', err?.message || err, err?.stack);
```

### Structured Logging

```javascript
console.error(JSON.stringify({
  timestamp: new Date().toISOString(),
  function: 'someFunction',
  error: err?.message,
  stack: err?.stack,
  code: err?.code,
}));
```

## Reproducing Issues

### From Stack Trace Location

1. Find line number in stack trace
2. Look at that line in `app.js`
3. Understand what data/state caused issue
4. Create test case

### With Test Data

```javascript
// Add to runTests()
function testEdgeCase() {
  const badInput = "...";
  const result = parseGameResult(badInput);
  // Should not throw
}
```

## Common Fixes

| Error Pattern | Likely Fix |
|---------------|------------|
| `undefined is not a function` | Missing method on object |
| `Cannot read property X of undefined` | Null check needed |
| `Maximum call stack size exceeded` | Infinite recursion |
| `invalid_auth` | Refresh tokens |
| `channel_not_found` | Check channel ID |
| `rate_limited` | Add backoff |
| `ENOENT` | Create file/dir |
| `Unexpected token` | Fix JSON syntax |

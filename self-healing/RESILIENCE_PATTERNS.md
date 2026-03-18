# Resilience Patterns

## Defense in Depth

### 1. Input Validation

**Pattern:** Validate all inputs before processing.

```javascript
function parseGameResult(text) {
  // Null/type check
  if (text == null || typeof text !== 'string') return null;
  
  // Empty check
  text = text.trim();
  if (!text) return null;
  
  // Now safe to process
}
```

```javascript
async function sendEphemeral(client, event, text) {
  // Required fields check
  if (!event || !event.channel || !event.user) return;
  
  // Ensure text is valid
  const msg = (text && String(text).trim()) ? String(text).trim() : ' ';
  // ...
}
```

### 2. Null-Safe Property Access

**Pattern:** Use optional chaining and nullish coalescing.

```javascript
// Instead of: data.channels[channelId].wordle.perPuzzle
// Use:
const puzzle = data?.channels?.[channelId]?.wordle?.perPuzzle?.[puzzleId];

// Instead of: err.message
// Use:
console.error('Error:', err?.message || err);
```

### 3. Safe Defaults

**Pattern:** Always have fallback values.

```javascript
// Percentile defaults to 0
const pct = typeof stats?.percentile === 'number' ? stats.percentile : 0;

// Attempts default to null
const attempts = solved ? parseInt(scoreToken, 10) : null;

// User stats default to empty object
const perUser = ch.wordle.perUser[userId] || { solvedCount: 0 };
```

## Isolation

### 1. Channel Isolation

**Pattern:** Each channel has independent data and failures.

```javascript
// Failure in one channel doesn't affect others
for (const channelId of channelIds) {
  try {
    await app.client.chat.postMessage({ channel: channelId, ... });
  } catch (err) {
    console.error(`Failed for ${channelId}:`, err);
    // Continue to next channel
  }
}
```

### 2. Game Isolation

**Pattern:** Each game's data is independent.

```javascript
// Games don't share state
{
  wordle: { perPuzzle: {}, perUser: {} },      // Independent
  connections: { perPuzzle: {}, perUser: {} }, // Independent
  // ...
}
```

### 3. User Isolation

**Pattern:** One user's data doesn't affect others.

```javascript
// Each user has own submission
perPuzzle.submissions[userId] = { solved, attempts };
```

## Idempotency

### 1. Duplicate Submission Prevention

**Pattern:** Same action twice has same result.

```javascript
// Check already submitted
if (perPuzzle.submissions[userId]) {
  return { alreadySubmitted: true };  // Same result every time
}

// Check already submitted today
if (perUser.lastSubmissionDate === today) {
  return { alreadySubmittedToday: true };
}
```

### 2. Data Migration Idempotency

**Pattern:** Running migration multiple times is safe.

```javascript
function removeStatpadFootballPuzzle25(payload) {
  // Only deletes if exists - running twice is safe
  const puzzle25 = ch.statpadFootball?.perPuzzle?.['25'];
  if (!puzzle25?.submissions) return;  // Already clean
  // ...
}
```

### 3. Channel Registration Idempotency

**Pattern:** Re-registering channel is harmless.

```javascript
if (!data.dailyChannels.includes(channelId)) {
  data.dailyChannels.push(channelId);  // Only adds if missing
}
```

## Fail-Safe Defaults

### 1. Parse Failure Returns Null

```javascript
function parseGameResult(text) {
  // Try all patterns
  const wordleMatch = text.match(/Wordle.../i);
  if (wordleMatch) return { game: 'wordle', ... };
  
  // No match = null (not error)
  return null;
}
```

### 2. Record Failure Returns Object

```javascript
function recordWordleResult(channelId, userId, info) {
  if (!puzzleId) return { error: 'NO_PUZZLE' };
  if (!ch) return { error: 'NO_CHANNEL' };
  if (!saveData(data)) return { saveError: true };
  return { alreadySubmitted: false, solved };
}
```

### 3. API Failure Logs and Continues

```javascript
async function sendEphemeral(client, event, text) {
  try {
    await client.chat.postEphemeral({ ... });
  } catch (err) {
    console.error('sendEphemeral failed:', err?.message || err);
    // Don't throw - let caller continue
  }
}
```

## Circuit Breaker (Future Enhancement)

**Pattern:** Stop calling failing service temporarily.

```javascript
class CircuitBreaker {
  constructor(threshold = 5, resetTimeout = 60000) {
    this.failures = 0;
    this.threshold = threshold;
    this.resetTimeout = resetTimeout;
    this.state = 'CLOSED';  // CLOSED, OPEN, HALF_OPEN
    this.nextRetry = 0;
  }

  async call(fn) {
    if (this.state === 'OPEN') {
      if (Date.now() > this.nextRetry) {
        this.state = 'HALF_OPEN';
      } else {
        throw new Error('Circuit breaker is OPEN');
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (err) {
      this.onFailure();
      throw err;
    }
  }

  onSuccess() {
    this.failures = 0;
    this.state = 'CLOSED';
  }

  onFailure() {
    this.failures++;
    if (this.failures >= this.threshold) {
      this.state = 'OPEN';
      this.nextRetry = Date.now() + this.resetTimeout;
    }
  }
}
```

## Retry with Backoff (Future Enhancement)

**Pattern:** Retry failed operations with increasing delays.

```javascript
async function retryWithBackoff(fn, maxRetries = 3, baseDelay = 1000) {
  let lastError;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      
      // Don't retry on certain errors
      if (err.code === 'invalid_auth') throw err;
      
      // Exponential backoff
      const delay = baseDelay * Math.pow(2, attempt);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
  
  throw lastError;
}

// Usage
await retryWithBackoff(() => client.chat.postMessage({ ... }));
```

## Health Checks (Future Enhancement)

**Pattern:** Expose health status endpoint.

```javascript
// Add HTTP server for health checks
const http = require('http');

const healthServer = http.createServer((req, res) => {
  if (req.url === '/health') {
    const healthy = data !== null && app.client !== null;
    res.statusCode = healthy ? 200 : 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({
      status: healthy ? 'healthy' : 'unhealthy',
      uptime: process.uptime(),
      memory: process.memoryUsage(),
      channels: (data?.dailyChannels || []).length,
    }));
  } else {
    res.statusCode = 404;
    res.end();
  }
});

healthServer.listen(3000, () => {
  console.log('Health check server on :3000');
});
```

## Graceful Shutdown (Future Enhancement)

**Pattern:** Clean shutdown preserves data integrity.

```javascript
let isShuttingDown = false;

process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully');
  isShuttingDown = true;
  
  // Stop accepting new work
  // Wait for in-flight operations
  // Save any pending data
  saveData(data);
  
  // Close connections
  await app.stop();
  
  process.exit(0);
});

// Check in handlers
app.event('app_mention', async ({ ... }) => {
  if (isShuttingDown) {
    await replyToUser(client, event, 'Bot is restarting, please try again shortly.');
    return;
  }
  // ...
});
```

## Timeouts (Future Enhancement)

**Pattern:** Don't wait forever for operations.

```javascript
function withTimeout(promise, ms, message = 'Operation timed out') {
  const timeout = new Promise((_, reject) => {
    setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timeout]);
}

// Usage
await withTimeout(
  client.conversations.replies({ ... }),
  5000,
  'Thread fetch timed out'
);
```

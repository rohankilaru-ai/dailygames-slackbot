# Monitoring Guide

## Current Logging

### Log Levels Used

| Level | Purpose | Example |
|-------|---------|---------|
| `console.log` | Normal operations | `Daily Games Slack bot is running.` |
| `console.warn` | Expected issues, handled gracefully | `Ignoring Slack Socket Mode disconnect` |
| `console.error` | Failures requiring attention | `saveData failed: ENOSPC` |

### Key Log Messages

#### Startup

```
Daily Games Slack bot is running.
```
- **Meaning:** Bot started successfully
- **Action if missing:** Check startup errors

```
Migrated: removed mistaken Statpad Football #25 entries.
```
- **Meaning:** One-time data cleanup ran
- **Action:** None needed

```
Puzzle date is pinned to PUZZLE_FALLBACK_DATE=2026-03-15...
```
- **Meaning:** Testing override is active
- **Action:** Remove `PUZZLE_FALLBACK_DATE` for production

#### Runtime

```
[app_mention] received C0AKX14F6L8, U0AJZA0BMEZ, "leaderboa..."
```
- **Meaning:** Mention event being processed
- **Action:** None (informational)

```
Posting daily game messages for new day (3 AM PT).
```
- **Meaning:** Cron job triggered
- **Action:** None (expected at 3 AM PT)

```
Posted daily game threads for today to 2 channel(s).
```
- **Meaning:** Daily posts completed
- **Action:** None (success)

#### Errors

```
saveData failed: ENOSPC
```
- **Meaning:** Disk full
- **Action:** Clear disk space, check volume

```
postDailyGames failed for channel C0AKX14F6L8: channel_not_found
```
- **Meaning:** Channel doesn't exist or bot removed
- **Action:** Remove from `dailyChannels` or fix channel ID

```
sendEphemeral failed: not_in_channel
```
- **Meaning:** Bot not invited to channel
- **Action:** `/invite @BotName`

```
app_mention handler error: TypeError: Cannot read properties of undefined...
```
- **Meaning:** Bug in code
- **Action:** Check stack trace, fix code

## Manual Health Checks

### Via Slack Commands

| Command | Expected Response | Indicates |
|---------|-------------------|-----------|
| `/dailygame` | Puzzle links | Bot responding to commands |
| `@BotName help` | Help text | Bot processing mentions |
| `@BotName post today` | Success message | Channel registration working |
| `@BotName leaderboard wordle` | Leaderboard or "no results" | Data access working |

### Via File System

```bash
# Check data file exists
ls -la data/leaderboard.json

# Check data is valid JSON
cat data/leaderboard.json | jq . > /dev/null && echo "Valid"

# Check data size
du -h data/leaderboard.json

# Check channel count
cat data/leaderboard.json | jq '.dailyChannels | length'
```

### Via Railway

1. Dashboard → Service → Logs
2. Look for "Daily Games Slack bot is running."
3. Check for error messages

## Metrics to Track (Future Enhancement)

### Application Metrics

| Metric | Description | Threshold |
|--------|-------------|-----------|
| `mentions_processed` | @mentions handled | Should increase daily |
| `results_recorded` | Game results saved | Should increase daily |
| `leaderboard_requests` | Leaderboard queries | Variable |
| `daily_posts_sent` | Daily thread posts | Should be >0 at 3 AM PT |
| `api_errors` | Slack API failures | Should be low |
| `save_failures` | Data write failures | Should be 0 |

### System Metrics

| Metric | Description | Threshold |
|--------|-------------|-----------|
| `memory_rss` | Process memory | < 512 MB |
| `uptime` | Time since start | > 24 hours (stable) |
| `event_loop_lag` | Node.js responsiveness | < 100ms |

## Implementing Metrics (Future Enhancement)

### Simple Counter Pattern

```javascript
const metrics = {
  mentionsProcessed: 0,
  resultsRecorded: 0,
  apiErrors: 0,
  saveFailures: 0,
};

// Increment in handlers
app.event('app_mention', async ({ ... }) => {
  metrics.mentionsProcessed++;
  // ...
});

// Log periodically
setInterval(() => {
  console.log('[METRICS]', JSON.stringify(metrics));
}, 60000);
```

### Prometheus Format (Future)

```javascript
const http = require('http');

http.createServer((req, res) => {
  if (req.url === '/metrics') {
    res.setHeader('Content-Type', 'text/plain');
    res.end(`
# HELP mentions_processed Total @mentions processed
# TYPE mentions_processed counter
mentions_processed ${metrics.mentionsProcessed}

# HELP results_recorded Total game results recorded
# TYPE results_recorded counter
results_recorded ${metrics.resultsRecorded}

# HELP api_errors Total Slack API errors
# TYPE api_errors counter
api_errors ${metrics.apiErrors}
    `);
  }
}).listen(9090);
```

## Alerting (Future Enhancement)

### Conditions to Alert On

| Condition | Severity | Action |
|-----------|----------|--------|
| Bot not running | Critical | Restart service |
| No daily posts by 4 AM PT | High | Check cron, channels |
| High API error rate | Medium | Check tokens, Slack status |
| Disk > 90% full | High | Clear space |
| Memory > 80% | Medium | Restart, investigate leaks |
| No mentions in 24h | Low | Check bot still in channels |

### Simple Alert Script

```javascript
// Check daily posts happened
const { DateTime } = require('luxon');

function checkDailyPostsHappened() {
  const now = DateTime.now().setZone('America/Los_Angeles');
  
  // If it's after 4 AM, check posts happened
  if (now.hour >= 4) {
    // Read logs or check for success indicator
    // Alert if no daily posts found
  }
}

// Run hourly
setInterval(checkDailyPostsHappened, 3600000);
```

## Log Aggregation (Future Enhancement)

### Structured Logging

```javascript
function log(level, message, data = {}) {
  console.log(JSON.stringify({
    timestamp: new Date().toISOString(),
    level,
    message,
    ...data,
  }));
}

// Usage
log('info', 'Result recorded', { 
  game: 'wordle', 
  userId: 'U0AJZ...', 
  puzzleId: '1718' 
});
```

### Log to External Service

```javascript
// Example: Send errors to webhook
async function sendAlert(error) {
  const webhook = process.env.ALERT_WEBHOOK;
  if (!webhook) return;
  
  await fetch(webhook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: `Error: ${error.message}`,
      timestamp: new Date().toISOString(),
    }),
  });
}
```

## Dashboard Ideas (Future Enhancement)

### Key Visualizations

1. **Activity Timeline**
   - Mentions per hour
   - Results recorded per day
   - Daily posts success/failure

2. **Error Rate**
   - API errors over time
   - Save failures
   - Parse failures

3. **User Engagement**
   - Active users per day
   - Games played per user
   - Leaderboard queries

4. **System Health**
   - Memory usage
   - Uptime
   - Response latency

### Simple Status Page

```javascript
app.command('/botstatus', async ({ ack, respond }) => {
  await ack();
  
  const uptime = process.uptime();
  const memory = process.memoryUsage();
  const channels = (data?.dailyChannels || []).length;
  
  await respond({
    text: `
*Bot Status*
• Uptime: ${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m
• Memory: ${Math.round(memory.heapUsed / 1024 / 1024)} MB
• Channels: ${channels}
• Last save: ${lastSaveTime || 'unknown'}
    `
  });
});
```

## Railway Monitoring

### Built-in Features

1. **Logs:** Real-time log streaming
2. **Metrics:** CPU, memory charts
3. **Deployments:** Deploy history, rollback

### Checking Service Health

1. Go to Railway dashboard
2. Select service
3. Check "Deployments" tab - green = running
4. Check "Logs" tab - recent activity
5. Check "Metrics" tab - resource usage

### Setting Up Alerts

Railway supports webhook integrations:
1. Settings → Integrations
2. Add webhook for deploy failures
3. Configure notification channel

# Operational Runbooks

## Runbook 1: Bot Not Responding

### Symptoms
- `/dailygame` command doesn't respond
- `@BotName` mentions ignored
- No daily posts at 3 AM

### Diagnosis

```bash
# Check Railway
# Dashboard → Service → Check status (green = running)
# Check Logs tab for errors

# Local
ps aux | grep "node src/app.js"
npm start  # Check startup errors
```

### Resolution

**If not running:**
1. Check Railway deployment status
2. Check for crash loops in logs
3. Fix error and redeploy

**If running but not responding:**
1. Check Slack app configuration
2. Verify Socket Mode is enabled
3. Verify bot token is valid
4. Check event subscriptions (`app_mention`)

**Quick fix:**
```bash
# Restart service
railway service restart  # or redeploy
```

---

## Runbook 2: Invalid Auth Error

### Symptoms
```
Error: An API error occurred: invalid_auth
```

### Diagnosis
Token is invalid or expired.

### Resolution

1. Go to [api.slack.com/apps](https://api.slack.com/apps)
2. Select your app
3. **OAuth & Permissions** → **Reinstall to Workspace**
4. Copy new **Bot User OAuth Token**
5. Update Railway variable `SLACK_BOT_TOKEN`
6. Redeploy

---

## Runbook 3: Daily Posts Not Appearing

### Symptoms
- No puzzle threads at 3 AM PT
- `@BotName post today` says "0 channels"

### Diagnosis

```bash
# Check registered channels
cat data/leaderboard.json | jq '.dailyChannels'

# Check env var
echo $DAILY_GAMES_CHANNEL_ID
```

### Resolution

**If no channels registered:**
1. Get channel ID: Right-click channel → View channel details → Copy ID
2. Set `DAILY_GAMES_CHANNEL_ID=C0AKX14F6L8` in Railway
3. Redeploy
4. Test: `@BotName post today`

**If channels registered but posts fail:**
1. Check bot is in channel: `/invite @BotName`
2. Check channel exists and isn't archived
3. Check logs for specific error

---

## Runbook 4: "Couldn't detect supported game result"

### Symptoms
User shares game result but bot doesn't recognize it.

### Diagnosis

1. What game is user trying to log?
2. Is share text modified or truncated?
3. Is it a supported game?

### Resolution

**Supported games:**
- Wordle
- Connections: Sports Edition (not regular Connections!)
- Statpad Baseball
- Statpad NFL
- Immaculate Grid (Baseball, Basketball, Football, Footy)

**If supported game not parsing:**
1. Ask user to share unmodified result
2. Check for Slack link unfurling issues
3. Check `parseGameResult()` regex matches share format

**If game not supported:**
1. Inform user
2. Consider adding game (see GAMES.md)

---

## Runbook 5: Wrong Game Detected (Statpad)

### Symptoms
- Baseball result logged as NFL
- NFL result logged as Baseball

### Diagnosis
Disambiguation failed between Statpad variants.

### Resolution

**Immediate (for user):**
- Include emoji: ⚾ for baseball, 🏈 for NFL
- Include URL in share

**If already logged wrong:**
1. Stop bot
2. Edit `data/leaderboard.json`:
   - Move submission from wrong game to correct game
   - Update both `perPuzzle` and `perUser`
3. Restart bot

**Permanent fix:**
- Check `parseGameResult()` disambiguation logic
- Compare puzzle ID to today's IDs first

---

## Runbook 6: Data File Corrupted

### Symptoms
```
SyntaxError: Unexpected token in JSON
```

### Diagnosis

```bash
# Check JSON validity
cat data/leaderboard.json | jq . 2>&1

# See raw content
head -50 data/leaderboard.json
tail -50 data/leaderboard.json
```

### Resolution

**Option 1: Fix JSON**
1. Use online JSON validator to find error
2. Edit file to fix syntax
3. Validate again: `cat data/leaderboard.json | jq .`

**Option 2: Restore from backup**
```bash
cp backups/leaderboard.YYYYMMDD.json data/leaderboard.json
```

**Option 3: Start fresh (data loss)**
```bash
rm data/leaderboard.json
npm start
```

---

## Runbook 7: Disk Full

### Symptoms
```
Error: ENOSPC: no space left on device
```

### Diagnosis

```bash
df -h  # Check disk usage
du -sh data/  # Check data directory
ls -lh data/leaderboard.json  # Check file size
```

### Resolution

1. **Clear old backups:**
   ```bash
   rm backups/leaderboard.*.json
   ```

2. **Clear npm cache:**
   ```bash
   npm cache clean --force
   ```

3. **Check for log files:**
   ```bash
   find . -name "*.log" -size +10M
   ```

4. **Railway:** Increase volume size or clear old data

---

## Runbook 8: Rate Limited

### Symptoms
```
Error: An API error occurred: rate_limited
```

### Diagnosis
Too many Slack API calls too fast.

### Resolution

**Immediate:**
1. Wait for `Retry-After` seconds
2. Reduce concurrent operations

**Long-term:**
1. Add rate limiting to API calls
2. Batch operations where possible
3. Cache user info

---

## Runbook 9: Memory Issues

### Symptoms
- Slow responses
- Node.js heap warnings
- Process crashes

### Diagnosis

```javascript
// Add to bot temporarily
setInterval(() => {
  const used = process.memoryUsage();
  console.log('Memory:', Math.round(used.heapUsed / 1024 / 1024), 'MB');
}, 60000);
```

### Resolution

1. **Restart service** (immediate fix)
2. **Check data size:** Large `leaderboard.json`?
3. **Check for leaks:** Unbounded arrays/objects?
4. **Increase memory:** Railway service settings

---

## Runbook 10: Add New Channel

### Steps

1. **Invite bot:**
   ```
   /invite @SAGBDailyPuzzles
   ```

2. **Verify registration:**
   ```
   @SAGBDailyPuzzles post today
   ```
   Should say "Posted daily game threads for today to N channel(s)."

3. **For Railway persistence:**
   Add channel to `DAILY_GAMES_CHANNEL_ID`:
   ```
   DAILY_GAMES_CHANNEL_ID=C123,C456,C789
   ```
   Redeploy.

---

## Runbook 11: Remove Channel

### Steps

1. **Remove bot from channel:**
   - Channel settings → Integrations → Remove app

2. **Clean up data (optional):**
   ```javascript
   // Edit leaderboard.json
   delete data.channels['C_REMOVED'];
   data.dailyChannels = data.dailyChannels.filter(id => id !== 'C_REMOVED');
   ```

3. **Update env var:**
   Remove from `DAILY_GAMES_CHANNEL_ID`

---

## Runbook 12: Deploy New Version

### Pre-Deploy

1. **Backup data:**
   ```bash
   cp data/leaderboard.json backups/pre-deploy-$(date +%Y%m%d).json
   ```

2. **Run tests:**
   ```bash
   npm test
   RUN_TESTS=1 node src/app.js
   ```

### Deploy

**Railway (auto-deploy):**
```bash
git push origin main
```

**Railway (manual):**
Dashboard → Service → Deployments → Deploy Now

### Post-Deploy

1. **Check logs** for startup success
2. **Test commands:**
   - `/dailygame`
   - `@BotName help`
3. **Verify data intact:**
   - `@BotName leaderboard wordle`

### Rollback

```bash
# Railway: Dashboard → Deployments → Select previous → Rollback

# Or revert code:
git revert HEAD
git push origin main
```

---

## Quick Reference

| Issue | First Step |
|-------|------------|
| Bot not responding | Check Railway logs |
| Invalid auth | Reinstall Slack app |
| No daily posts | Check `DAILY_GAMES_CHANNEL_ID` |
| Can't parse result | Check share format, game support |
| Wrong game detected | Add emoji to share |
| Data corrupted | Restore from backup |
| Disk full | Clear backups, cache |
| Rate limited | Wait, reduce API calls |
| Memory issues | Restart service |

| Emergency Contact | Action |
|-------------------|--------|
| Slack down | Check status.slack.com |
| Railway down | Check status.railway.app |
| Need rollback | Railway → Deployments → Rollback |

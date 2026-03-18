# Common Issues & Solutions

## Startup Issues

### Bot Won't Start

**Symptom:** `npm start` exits immediately or shows token errors.

**Causes & Solutions:**

1. **Missing environment variables**
   ```bash
   # Check .env exists and has all required vars
   cat .env | grep -E '^SLACK_'
   ```
   - Must have: `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET`, `SLACK_APP_TOKEN`

2. **Invalid token format**
   - Bot token must start with `xoxb-`
   - App token must start with `xapp-`
   - Check for extra whitespace or quotes

3. **Socket Mode not enabled**
   - Go to Slack app → Settings → Socket Mode → Enable
   - Create App-Level Token with `connections:write` scope

4. **Missing scopes**
   - OAuth & Permissions → Bot Token Scopes
   - Required: `app_mentions:read`, `chat:write`, `channels:history`, `im:history`, `users:read`, `commands`

### `invalid_auth` Error

**Symptom:** `Error: An API error occurred: invalid_auth`

**Causes:**
- Token was regenerated in Slack settings
- Token copied incorrectly
- Wrong token type used

**Solution:**
1. Go to Slack app → OAuth & Permissions
2. Reinstall to Workspace
3. Copy fresh Bot User OAuth Token
4. Update `.env` or Railway variables
5. Restart bot

## Daily Posts Issues

### Posts Not Appearing at 3 AM

**Symptom:** No daily puzzle posts in channel.

**Causes & Solutions:**

1. **Bot not in channel**
   ```
   /invite @SAGBDailyPuzzles
   ```

2. **Channel not registered**
   - On Railway: Set `DAILY_GAMES_CHANNEL_ID` env var
   - Locally: Add bot to channel (auto-registers)
   - Check: `@SAGBDailyPuzzles post today` - shows registered channel count

3. **Timezone confusion**
   - Posts at 3:00 AM Pacific (PT/PDT)
   - UTC offset: -8 (PST) or -7 (PDT)
   - Example: 3 AM Pacific = 10 AM UTC (winter) or 11 AM UTC (summer)

4. **Railway sleeping**
   - Free tier may pause. Upgrade or use always-on service.

5. **Cron not running**
   - Check bot is actually running: Railway logs
   - Look for: `Posting daily game messages for new day (3 AM PT).`

### `post today` Shows 0 Channels

**Symptom:** `@SAGBDailyPuzzles post today` says "Posted daily game threads for today to 0 channel(s)."

**Solution:**
1. Set `DAILY_GAMES_CHANNEL_ID` in Railway/env
2. Value should be channel ID (e.g., `C0AKX14F6L8`)
3. Find channel ID: Right-click channel → View channel details → Copy ID
4. Redeploy

## Result Logging Issues

### "Couldn't detect supported game result"

**Symptom:** Bot says it can't parse the result.

**Causes:**

1. **No share text in message**
   - Must include the actual game share, not just "@bot log"
   - Either: paste share + mention in same message
   - Or: paste share first, then `@bot log` in same thread

2. **Modified share text**
   - Share must be unmodified copy-paste
   - Extra text OK, but share pattern must be intact

3. **Unsupported game**
   - Only: Wordle, Connections: Sports Edition, Statpad Baseball/NFL, Immaculate Grid variants
   - Not: NYT Connections (regular), Spelling Bee, etc.

### "That doesn't look like today's puzzle"

**Symptom:** Bot rejects a valid-looking result.

**Causes:**

1. **Sharing yesterday's puzzle**
   - Wordle/Connections reset at midnight Pacific
   - Statpad/Immaculate reset at 3 AM Pacific

2. **`PUZZLE_FALLBACK_DATE` is set**
   - Check env vars for `PUZZLE_FALLBACK_DATE`
   - Should be unset in production
   - If set, bot thinks "today" is that date

3. **Wrong game variant detected**
   - Statpad Baseball vs NFL confusion
   - Immaculate grid variant confusion
   - Add emoji (⚾ or 🏈) to help disambiguation

### "Already submitted today"

**Symptom:** Can't log a different puzzle.

**Cause:** One submission per game per day (Pacific time).

**Clarification:**
- This is per game type, not per puzzle
- Example: Can't submit both Wordle #1718 and #1719 on same day
- Date resets at midnight Pacific

### "Already submitted for puzzle #X"

**Symptom:** Can't re-log the same puzzle.

**Cause:** Already logged that specific puzzle earlier.

**Note:** Only first submission counts. No edits/updates.

## Leaderboard Issues

### "No results recorded yet"

**Symptom:** Leaderboard shows no data.

**Causes:**

1. **Per-channel isolation**
   - Leaderboards are per-channel
   - Results in #channel-A don't appear in #channel-B leaderboard

2. **No submissions yet**
   - Actually no one has logged results in this channel

3. **Wrong leaderboard command**
   - `leaderboard wordle` - not `leaderboard nyt wordle`
   - `leaderboard sports connections` - not `leaderboard connections`
   - `leaderboard statpad` - baseball
   - `leaderboard statpad nfl` - football

### Leaderboard Pings Everyone

**Symptom:** Leaderboard message @mentions and pings all users.

**Shouldn't happen:** Bot replaces `<@USER>` with display names.

**If it does:**
- Bug in `replaceMentionPingsWithNames()`
- Check `users.info` API access
- Fallback should be "User" not `<@...>`

## Data Issues

### Data Lost After Redeploy

**Symptom:** Leaderboards empty after Railway redeploy.

**Cause:** Data stored in ephemeral filesystem.

**Solution:**
1. Create Railway volume
2. Mount at `/data`
3. Set `LEADERBOARD_FILE=/data/leaderboard.json`
4. Redeploy

### Corrupted leaderboard.json

**Symptom:** Bot crashes on startup with JSON parse error.

**Solution:**
1. Back up current file (even if broken)
2. Either:
   - Fix JSON manually (use JSON validator)
   - Delete file (lose data, starts fresh)
   - Restore from backup

### Wrong Game Logged (Statpad)

**Symptom:** Baseball result logged as NFL or vice versa.

**Cause:** Disambiguation failed.

**Prevention:**
- Include emoji: ⚾ for baseball, 🏈 for NFL
- Include URL in share
- Share full unmodified result

**Fix (if already logged wrong):**
- Run one-time migration script
- Or manually edit `leaderboard.json`

## Permission Issues

### "not_in_channel"

**Symptom:** Bot can't post to channel.

**Solution:**
```
/invite @SAGBDailyPuzzles
```

### Can't Read Thread History

**Symptom:** `@bot log` in thread doesn't find earlier results.

**Cause:** Missing `channels:history` scope.

**Solution:**
1. Add scope in Slack app settings
2. Reinstall app to workspace
3. Update bot token

### DM Commands Don't Work

**Symptom:** Bot doesn't respond in DMs.

**Cause:** Missing `im:history` scope or message pattern not matched.

**Solution:**
1. Ensure `im:history` scope
2. Try `help` or `leaderboard wordle` (without @mention)

## Performance Issues

### Slow Response

**Symptom:** Bot takes several seconds to respond.

**Causes:**

1. **Cold start (Railway)**
   - First request after idle wakes service
   - Solution: Pay for always-on

2. **Many users.info calls**
   - Leaderboard fetches display names
   - Each unique user = 1 API call
   - Bolt caches, but first build is slow

### Memory Warnings

**Symptom:** Node.js memory warnings in logs.

**Causes:**
- Very large `leaderboard.json` (unlikely)
- Memory leak (check for unbounded arrays/objects)

**Solution:**
- Restart service
- Monitor memory usage
- Set `NODE_OPTIONS=--max-old-space-size=512` if needed

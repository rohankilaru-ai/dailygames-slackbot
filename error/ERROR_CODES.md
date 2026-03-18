# Error Code Reference

## Application Error Codes

### Record Function Returns

These are returned by `recordXxxResult()` functions:

| Return Object | Meaning | User Message |
|--------------|---------|--------------|
| `{ alreadySubmittedToday: true }` | User already submitted this game type today | "You already submitted a result for [Game] today. Only one submission per game per day (Pacific time) is allowed." |
| `{ alreadySubmitted: true }` | User already submitted this specific puzzle | "You already submitted a [Game] result for puzzle [ID]. I only count your first @mention." |
| `{ error: 'NO_PUZZLE' }` | Couldn't extract puzzle ID from message | "I could not find a [Game] puzzle number in that message." |
| `{ error: 'NO_GRID' }` | Couldn't extract grid ID from message | "I could not find an Immaculate [Sport] grid number in that message." |
| `{ error: 'NO_CHANNEL' }` | Channel data couldn't be loaded | "I couldn't load this channel's data. Try again." |
| `{ saveError: true }` | File system write failed | "Your result was recorded but failed to save. Please try again in a moment." |
| `{ alreadySubmitted: false, solved: true }` | Success, puzzle solved | "Recorded your [Game] result. Nice solve!" |
| `{ alreadySubmitted: false, solved: false }` | Success, puzzle not solved | "Recorded your [Game] attempt. This one didn't get solved, but it still counts." |

### Puzzle Validation Returns

From `ensurePuzzleIsFromToday()`:

| Return Object | Meaning |
|--------------|---------|
| `{ allowed: true }` | Puzzle ID matches today's |
| `{ allowed: false, message: "..." }` | Puzzle ID doesn't match today's |

Example messages:
- `"That doesn't look like today's Wordle. Today's is #1722 (Pacific)."`
- `"That doesn't look like today's Statpad Baseball. Today's is game #25 (Pacific)."`

## Slack API Error Codes

### Authentication Errors

| Code | Description | Fix |
|------|-------------|-----|
| `invalid_auth` | Token is invalid or expired | Regenerate token, reinstall app |
| `token_revoked` | Token was explicitly revoked | Reinstall app |
| `account_inactive` | Workspace/user deactivated | Contact workspace admin |
| `missing_scope` | Token lacks required scope | Add scope, reinstall app |

### Channel Errors

| Code | Description | Fix |
|------|-------------|-----|
| `channel_not_found` | Channel doesn't exist | Check channel ID |
| `not_in_channel` | Bot not member of channel | `/invite @BotName` |
| `is_archived` | Channel is archived | Unarchive channel |
| `restricted_action` | Workspace policy blocks action | Contact workspace admin |

### Message Errors

| Code | Description | Fix |
|------|-------------|-----|
| `no_text` | Message has no text | Provide text (even with blocks) |
| `msg_too_long` | Message exceeds 40,000 chars | Truncate message |
| `cannot_post_user_messages` | Posting as user not allowed | Use bot token |
| `thread_not_found` | Thread doesn't exist | Check thread_ts |

### Rate Limit Errors

| Code | Description | Fix |
|------|-------------|-----|
| `rate_limited` | Too many requests | Wait for Retry-After header |
| `ratelimited` | Alternate spelling | Same as above |

### User Errors

| Code | Description | Fix |
|------|-------------|-----|
| `user_not_found` | User ID doesn't exist | Verify user ID |
| `user_is_bot` | Can't perform action on bot | N/A |
| `user_not_visible` | User not visible to bot | Workspace visibility settings |

## File System Error Codes

### Node.js errno

| Code | Description | Fix |
|------|-------------|-----|
| `ENOENT` | File/directory not found | Create file/directory |
| `EACCES` | Permission denied | Fix file permissions |
| `EEXIST` | File already exists | Check before creating |
| `EISDIR` | Expected file, got directory | Use correct path |
| `ENOTDIR` | Expected directory, got file | Use correct path |
| `EMFILE` | Too many open files | Close file handles |
| `ENOSPC` | No space left on device | Clear disk space |
| `EROFS` | Read-only file system | Use writable volume |

## Socket Mode Error Codes

### Connection Errors

| Error | Description | Handling |
|-------|-------------|----------|
| `server explicit disconnect` | Slack server disconnected | Ignored, auto-reconnect |
| `ECONNRESET` | Connection reset | Auto-reconnect |
| `ETIMEDOUT` | Connection timed out | Retry |
| `ENOTFOUND` | DNS lookup failed | Check network |

## JSON Parse Errors

| Error | Cause | Fix |
|-------|-------|-----|
| `Unexpected token` | Invalid JSON syntax | Validate and fix JSON |
| `Unexpected end of JSON input` | Truncated file | Restore from backup |
| `Invalid character` | Non-JSON characters | Check encoding |

## HTTP Status Codes (Slack API)

| Status | Meaning | Action |
|--------|---------|--------|
| 200 | Success | N/A |
| 400 | Bad request | Fix request format |
| 401 | Unauthorized | Check token |
| 403 | Forbidden | Check scopes |
| 404 | Not found | Check endpoint/IDs |
| 429 | Rate limited | Back off, retry |
| 500 | Server error | Retry later |
| 503 | Service unavailable | Retry later |

## Internal State Codes

### Parse Result Game Types

| `game` value | Game |
|--------------|------|
| `wordle` | NYT Wordle |
| `connections` | Sports Connections |
| `statpadBaseball` | Statpad Baseball |
| `statpadFootball` | Statpad NFL |
| `immaculateBaseball` | Immaculate Grid (Baseball) |
| `immaculateBasketball` | Immaculate Grid (Men's Basketball) |
| `immaculateFootball` | Immaculate Grid (Football) |
| `immaculateFooty` | Immaculate Footy (Soccer) |

### Channel Data Keys

| Key | Data Type |
|-----|-----------|
| `wordle` | Puzzle-based (`perPuzzle`, `perUser`) |
| `connections` | Puzzle-based |
| `statpadBaseball` | Puzzle-based |
| `statpadFootball` | Puzzle-based |
| `immaculateBaseball` | Grid-based (`perGrid`, `perUser`) |
| `immaculateBasketball` | Grid-based |
| `immaculateFootball` | Grid-based |
| `immaculateFooty` | Grid-based |

## Exit Codes

| Code | Meaning |
|------|---------|
| 0 | Normal exit (tests passed) |
| 1 | Error (tests failed or startup error) |

## Debug Environment Variables

| Variable | Effect |
|----------|--------|
| `RUN_TESTS=1` | Run tests instead of starting bot |
| `DEBUG=*` | Enable debug logging (not built-in, but Bolt respects) |
| `NODE_DEBUG=*` | Node.js internal debug logging |

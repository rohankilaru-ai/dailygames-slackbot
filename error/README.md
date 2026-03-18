# Error Documentation

Comprehensive error handling, debugging, and troubleshooting documentation.

## Contents

| Document | Description |
|----------|-------------|
| [ERROR_HANDLING.md](./ERROR_HANDLING.md) | Error handling patterns, try/catch strategies, user feedback |
| [COMMON_ISSUES.md](./COMMON_ISSUES.md) | Frequently encountered problems and solutions |
| [DEBUGGING.md](./DEBUGGING.md) | How to diagnose issues, log analysis, testing |
| [ERROR_CODES.md](./ERROR_CODES.md) | Reference for all error codes (app, Slack, filesystem) |
| [STACK_TRACES.md](./STACK_TRACES.md) | How to read and analyze stack traces |

## Quick Troubleshooting

### Bot Won't Start
→ [COMMON_ISSUES.md → Startup Issues](./COMMON_ISSUES.md#startup-issues)

### Results Not Being Logged
→ [COMMON_ISSUES.md → Result Logging Issues](./COMMON_ISSUES.md#result-logging-issues)

### Daily Posts Missing
→ [COMMON_ISSUES.md → Daily Posts Issues](./COMMON_ISSUES.md#daily-posts-issues)

### Slack API Errors
→ [ERROR_CODES.md → Slack API Error Codes](./ERROR_CODES.md#slack-api-error-codes)

### Data Corruption
→ [COMMON_ISSUES.md → Data Issues](./COMMON_ISSUES.md#data-issues)

## Error Response Patterns

```javascript
// Function errors return objects, not exceptions
{ alreadySubmitted: true }
{ error: 'NO_PUZZLE' }
{ saveError: true }

// Slack errors are caught and logged
try { await client.chat.postMessage(...); }
catch (err) { console.error('API failed:', err?.message); }

// Global handler prevents crashes
process.on('uncaughtException', (err) => { ... });
```

## Key Principles

1. **Don't crash:** Catch errors, log, continue
2. **Inform users:** Always provide feedback on failures
3. **Isolate failures:** One channel/user failure doesn't affect others
4. **Safe defaults:** Return null/empty on parse failures

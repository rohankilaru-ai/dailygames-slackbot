#!/usr/bin/env node
/**
 * Fix Kian's Statpad Baseball #36 submission
 * Updates the incorrectly parsed percentile (0% or n/a) to the correct value (70.9%)
 * 
 * Usage:
 *   LEADERBOARD_FILE=/path/to/leaderboard.json node scripts/fix-kian-statpad.js
 * 
 * Or for Railway:
 *   railway run node scripts/fix-kian-statpad.js
 */

const fs = require('fs');
const path = require('path');

// Configuration
const KIAN_USER_ID = process.env.KIAN_USER_ID || 'U05SYSNPJ1E'; // Kian's Slack user ID
const PUZZLE_ID = '36';
const CORRECT_PERCENTILE = 70.9;
const CORRECT_GUESSES = 7;
const CORRECT_TOTAL_SCORE = 155; // SBs (stolen bases metric for this variant)

// Data file location
const DATA_FILE = process.env.LEADERBOARD_FILE || path.join(__dirname, '..', 'data', 'leaderboard.json');

console.log('=== Fix Kian Statpad Baseball #36 ===');
console.log('Data file:', DATA_FILE);

// Load data
let data;
try {
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  data = JSON.parse(raw);
} catch (err) {
  console.error('Failed to load data file:', err.message);
  process.exit(1);
}

// Find Kian's submission
let found = false;
let foundUserId = null;

Object.keys(data.channels || {}).forEach((channelId) => {
  const ch = data.channels[channelId];
  const puzzle36 = ch?.statpadBaseball?.perPuzzle?.[PUZZLE_ID];
  
  if (puzzle36?.submissions) {
    console.log(`\nChannel ${channelId} - Puzzle #${PUZZLE_ID} submissions:`);
    
    Object.entries(puzzle36.submissions).forEach(([userId, sub]) => {
      console.log(`  User ${userId}:`, JSON.stringify(sub));
      
      // If we have a specific user ID, check for match
      if (KIAN_USER_ID && userId === KIAN_USER_ID) {
        found = true;
        foundUserId = userId;
      }
      
      // If no user ID specified, look for the bad entry (0% or null percentile)
      if (!KIAN_USER_ID && (sub.percentile === 0 || sub.percentile === null || sub.percentile === undefined)) {
        console.log(`  ^ This looks like the bad entry (percentile: ${sub.percentile})`);
        foundUserId = userId;
        found = true;
      }
    });
  }
});

if (!found && !foundUserId) {
  console.log('\n❌ Could not find Kian\'s submission.');
  console.log('   Either:');
  console.log('   1. Set KIAN_USER_ID environment variable with Kian\'s Slack user ID');
  console.log('   2. The submission is in a different data file (check Railway volume)');
  console.log('   3. The puzzle ID is different from #36');
  
  // Show all statpadBaseball data for debugging
  console.log('\n=== Current statpadBaseball data ===');
  Object.keys(data.channels || {}).forEach((channelId) => {
    const ch = data.channels[channelId];
    console.log(`Channel ${channelId}:`, JSON.stringify(ch?.statpadBaseball, null, 2));
  });
  
  process.exit(1);
}

console.log(`\n✓ Found submission for user ${foundUserId}`);

// Update the submission
Object.keys(data.channels || {}).forEach((channelId) => {
  const ch = data.channels[channelId];
  const puzzle36 = ch?.statpadBaseball?.perPuzzle?.[PUZZLE_ID];
  
  if (puzzle36?.submissions?.[foundUserId]) {
    const oldSub = { ...puzzle36.submissions[foundUserId] };
    
    // Update with correct values
    puzzle36.submissions[foundUserId] = {
      ...puzzle36.submissions[foundUserId],
      percentile: CORRECT_PERCENTILE,
      guesses: CORRECT_GUESSES,
      totalScore: CORRECT_TOTAL_SCORE, // Adding this in case it's used
    };
    
    console.log(`\nUpdated submission in channel ${channelId}:`);
    console.log('  Before:', JSON.stringify(oldSub));
    console.log('  After:', JSON.stringify(puzzle36.submissions[foundUserId]));
  }
});

// Save data
try {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
  console.log('\n✅ Data saved successfully!');
} catch (err) {
  console.error('\n❌ Failed to save data:', err.message);
  process.exit(1);
}

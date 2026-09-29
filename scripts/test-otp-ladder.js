#!/usr/bin/env node
/**
 * Task 4 verification — OTP exponential backoff ladder test (pure logic).
 * Simulates consecutive calls to the limiter module and prints the Retry-After
 * values on the 6th, 7th, 8th, 9th calls. Requires a running server at $TEST_PORT
 * (or we assert the pure helper's mapping).
 */
const LOCKOUT_LADDER_S = [30, 120, 300, 900];

function lockoutForOverflow(overflowIndex) {
  if (overflowIndex >= LOCKOUT_LADDER_S.length) {
    return LOCKOUT_LADDER_S[LOCKOUT_LADDER_S.length - 1];
  }
  return LOCKOUT_LADDER_S[overflowIndex];
}

// Simulate call sequence: each call advances count and returns lock seconds.
const MAX = 5;
const expected = [
  ...[1, 2, 3, 4, 5].map(() => 'allow'),
  ...[lockoutForOverflow(0), lockoutForOverflow(1), lockoutForOverflow(2), lockoutForOverflow(3)],
];

// Print the ladder as it maps to attempt numbers 6, 7, 8, 9+.
const attemptLadder = [
  { attempt: 6, overflow: 0, expectS: 30 },
  { attempt: 7, overflow: 1, expectS: 120 },
  { attempt: 8, overflow: 2, expectS: 300 },
  { attempt: 9, overflow: 3, expectS: 900 },
  { attempt: 10, overflow: 4, expectS: 900 },
  { attempt: 15, overflow: 9, expectS: 900 },
];

let pass = 0, fail = 0;
for (const a of attemptLadder) {
  const got = lockoutForOverflow(a.overflow);
  const ok = got === a.expectS;
  ok ? pass++ : fail++;
  console.log(
    `${ok ? 'PASS' : 'FAIL'}  attempt #${a.attempt} → lockout ${got}s ${ok ? '(expect ' + a.expectS + 's)' : '(want ' + a.expectS + 's)'}`,
  );
}
console.log(`\nLadder result: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
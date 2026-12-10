/**
 * Phase 0 Security Rules Verification Specification
 * Tests the Dirty Dozen payloads against firestore.rules invariants.
 * Run with Firebase Emulator Suite when available.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated write to candidates', path: 'candidates/c1', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email admin spoof', path: 'desa_config/main', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Self-assigned super_admin role on user create', path: 'users/u1', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Privilege escalation on user update', path: 'users/u1', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Cross-user PII read on users/private', path: 'users/u2/private/info', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow ghost field injection on candidate', path: 'candidates/c1', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Oversized 500-char path ID poisoning', path: 'tps/' + 'a'.repeat(500), expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Operator update on locked verified vote_result', path: 'vote_results/tps1', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Negative or over-DPT vote count injection', path: 'vote_results/tps1', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Cross-TPS operator write attempt', path: 'vote_results/tps2', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Public read attempt on draft vote_result', path: 'vote_results/tps1', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Tampering/deleting immutable activity_log', path: 'activity_logs/log1', expected: 'PERMISSION_DENIED' },
] as const;

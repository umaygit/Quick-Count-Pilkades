# Security Specification — Quick Count Pilkades 2027

## 1. Data Invariants
1. **Master Source of Truth**: Only verified Admins (`isAdmin()`) or the bootstrapped Super Admin (`mahral.kusuma40@guru.smk.belajar.id` with `email_verified == true`) can create/modify Pilkades configuration, candidates, TPS assignments, and approve/lock vote results.
2. **PII Isolation**: User emails and phone numbers reside strictly in `/users/{userId}/private/{docId}` and are readable only by `isOwner(userId)` or `isAdmin()`. Public collections (`desa_config`, `candidates`, `tps`, `public_quick_count`) never contain operator credentials, emails, or phone numbers.
3. **1-to-1 TPS Result Uniqueness & Terminal Lock**: Each `vote_results/{resultId}` uses `resultId == tpsId`. Once `status == 'terverifikasi'` and `isLocked == true`, an Operator TPS cannot overwrite or alter the document (`!existing().isLocked` required for non-admin updates).
4. **Prevent Self-Assigned Roles**: Users creating their own `/users/{userId}` document cannot assign themselves `super_admin` or `admin_panitia`.
5. **Immutable Audit Logs**: `verification_logs` and `activity_logs` are append-only (`allow update, delete: if false;`), with `actorUid == request.auth.uid` and `createdAt == request.time`.
6. **Temporal & Length Integrity**: Every string validates `.size() <= MAX`, every document ID validates `^[a-zA-Z0-9_\-]+$`, and server timestamps (`request.time`) are mandatory on `createdAt`/`updatedAt`.

## 2. Dirty Dozen Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/candidates/c1`.
2. Unverified email admin spoof (`email == mahral.kusuma40@guru.smk.belajar.id`, `email_verified == false`) attempting write to `/desa_config/main`.
3. Non-admin user creating `/users/{uid}` with `role: "super_admin"`.
4. Non-admin user updating own `/users/{uid}` to elevate `role` from `"operator_tps"` to `"admin_panitia"`.
5. Non-owner reading `/users/otherUid/private/info` (PII leak test).
6. Shadow update injecting ghost field `extraAdminFlag: true` on `/candidates/c1`.
7. Resource poisoning injecting a 500-char document ID `/tps/{longId}`.
8. Operator modifying a `vote_results/{resultId}` whose `isLocked == true` or `status == 'terverifikasi'`.
9. Operator submitting a `vote_results` payload with negative votes (`suaraSah: -5`) or `pemilihHadir > jumlahDpt`.
10. Operator modifying `vote_results` belonging to another operator (`operatorUid != request.auth.uid`).
11. Unauthenticated or non-admin client reading unverified/draft `vote_results` (`status == 'draft'`, `isPublic == false`).
12. Client attempting to delete or update an existing `/activity_logs/{logId}` entry.

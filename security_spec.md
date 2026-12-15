# Security Specification — Caixinha Oeste RJ4

## 1. Data Invariants
1. **Identity Integrity**: Every document in `/caixinhas`, `/members`, `/monthSummaries`, and `/expenses` MUST carry `ownerId == request.auth.uid` on creation, and `ownerId` is immutable on update.
2. **Master Gate Relational Sync**: Every subcollection document (`members`, `monthSummaries`, `expenses`) MUST verify via `get()` that the parent `/caixinhas/{caixinhaId}` exists and belongs to `request.auth.uid` (or the caller is a verified admin).
3. **Strict Path IDs**: All document IDs (`caixinhaId`, `memberId`, `monthKey`, `expenseId`) must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
4. **Verified Auth Only**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
5. **No Blanket List**: Every `allow list` explicitly checks `resource.data.ownerId == request.auth.uid || isAdmin()`.
6. **Temporal Integrity**: `createdAt == request.time` on create (immutable thereafter); `updatedAt == request.time` on create and update.
7. **Strict Key Allowlists**: Every create checks `hasAll` and `hasOnly`; every update checks `diff().affectedKeys().hasOnly(...)` alongside the full `isValid[Entity](incoming())` blueprint validator.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Missing `request.auth` on `/caixinhas/c1`.
2. **Unverified email**: `email_verified: false` attempting to write to `/caixinhas/c1`.
3. **Identity Spoofing on create**: `ownerId: "victim_uid"` while authenticated as `"attacker_uid"`.
4. **Ghost/Shadow Field**: Extra field `isAdmin: true` or `shadowFlag: 1` on `Member` create or update.
5. **OwnerId Mutation**: Attempting to update `ownerId` on an existing `Member` or `Expense`.
6. **CreatedAt Forgery**: Sending a client-forged `createdAt` timestamp instead of `request.time`.
7. **UpdatedAt Forgery**: Updating an `Expense` without setting `updatedAt == request.time`.
8. **Orphan Subcollection Write**: Creating an `Expense` under a non-existent `caixinhaId`.
9. **Cross-Tenant Subcollection Access**: User B trying to read or write User A's `members` subcollection.
10. **Path Variable Poisoning**: Using a 200-char or special-char ID like `../../etc/passwd` as `memberId`.
11. **Oversized String / Denial of Wallet**: Sending a 5,000-char `description` on `Expense` or 500-char `name` on `Member`.
12. **Blanket List Scraping**: Running `collection('caixinhas')` list query without `where('ownerId', '==', uid)`.

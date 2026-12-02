# Little Kerala 3D — Firestore Security Specification

## 1. Data Invariants
1. **PII Isolation**: Private account fields (`email`, `blockedUsers`, `mutedUsers`, `privacy`, `transactions`) live exclusively in `/players_private/{uid}` and are readable/writable only by the verified owner (`request.auth.uid == uid`). Public avatars in `/players_public/{uid}` never contain email or sensitive PII.
2. **Identity Integrity**: Every document created or updated enforces that its ownership field (`uid`, `ownerUid`, `fromUid`, `senderUid`, `reporterUid`) equals `request.auth.uid` and cannot be reassigned on update.
3. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps must match `request.time`; `createdAt` is immutable after creation.
4. **Strict Keys & Bounded Sizes**: All strings and arrays enforce `.size()` bounds and `keys().hasAll(...)` / `keys().hasOnly(...)` guards to prevent shadow fields and oversized payloads.
5. **Terminal & State Transitions**: `friend_requests` can only be created with `status == 'pending'`, and only the recipient (`toUid`) may transition `pending` to `accepted` or `rejected` (no further changes once terminal).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection** on `/players_public/{uid}`: `{ ..., isAdmin: true }` -> Blocked by `hasOnly(...)`.
2. **Identity Spoofing** on `/players_public/{uid}`: `{ uid: "otherUser" }` -> Blocked by `data.uid == request.auth.uid`.
3. **PII Cross-Read** on `/players_private/{otherUid}`: `get` as non-owner -> Blocked by `isOwner(uid)`.
4. **Unverified Email Write**: Any write when `request.auth.token.email_verified == false` -> Blocked by `isVerified()`.
5. **Timestamp Spoofing**: `createdAt: "2020-01-01T00:00:00Z"` -> Blocked by `data.createdAt == request.time`.
6. **ID Poisoning**: Document ID longer than 128 chars or containing `/` or `$` -> Blocked by `isValidId()`.
7. **Oversized Chat Payload**: `/chat_messages/{id}` with `text` > 280 chars -> Blocked by `data.text.size() <= 280`.
8. **Friend Request Status Shortcut**: Creating `/friend_requests/{id}` with `status: 'accepted'` -> Blocked by `data.status == 'pending'`.
9. **Friend Request Self-Approval**: Sender `fromUid` updating `status` to `'accepted'` -> Blocked by `existing().toUid == request.auth.uid`.
10. **Terminal State Mutation**: Updating an already `'accepted'` friend request back to `'pending'` -> Blocked by `existing().status == 'pending'`.
11. **Private Home Snooping**: Reading `/player_homes/{otherUid}` when `isPublic == false` -> Blocked by `resource.data.isPublic == true`.
12. **Blanket Report Scrape**: Listing `/player_reports` of other users -> Blocked by `resource.data.reporterUid == request.auth.uid`.

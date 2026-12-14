# Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. Normal players can only read (`get`/`list`) documents in `/characters/{characterId}` where `status == 'published'`. Draft and incompatible character records are strictly private to the Owner Admin (`anilshawshaw24@gmail.com` with `email_verified == true`).
2. Only the verified Owner Admin can create, update, or delete `/characters/{characterId}` records.
3. Every `CharacterRecord` must pass strict key allowlisting (`hasAll` + `hasOnly`), bounded string sizes, valid enum statuses, valid `/api/models/...` URL format, and server-timestamp integrity (`request.time`).
4. `authorUid` and `createdAt` are immutable after creation.
5. Incompatible characters (`compatibilityStatus == 'incompatible'`) cannot be published (`status == 'published'`).
6. `/playerProfiles/{userId}` can only be read or written by the authenticated user whose `uid == userId`.

## 2. Adversarial Payloads (Dirty Dozen)
1. Unauthenticated create on `/characters/char_1` -> PERMISSION_DENIED
2. Non-owner signed-in user create on `/characters/char_1` -> PERMISSION_DENIED
3. Unverified email spoof of owner email (`email_verified: false`) -> PERMISSION_DENIED
4. Unauthenticated read of a `draft` character -> PERMISSION_DENIED
5. Unauthenticated `list` query on `/characters` without `status == 'published'` filter -> PERMISSION_DENIED
6. Shadow field injection (`extraAdminFlag: true`) on `/characters/char_1` -> PERMISSION_DENIED
7. Oversized `name` (> 64 chars) or `description` (> 320 chars) -> PERMISSION_DENIED
8. Client-forged `createdAt` timestamp != `request.time` -> PERMISSION_DENIED
9. Publishing an `incompatible` character (`compatibilityStatus: 'incompatible', status: 'published'`) -> PERMISSION_DENIED
10. Invalid `modelUrl` (`https://evil.com/x.glb` instead of `/api/models/...`) -> PERMISSION_DENIED
11. Mutating `authorUid` or `createdAt` during an update -> PERMISSION_DENIED
12. Reading or writing another user's `/playerProfiles/{otherUid}` -> PERMISSION_DENIED

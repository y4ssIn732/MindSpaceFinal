# MindSpace

[Open MindSpace](https://y4ssin732.github.io/MindSpaceFinal/)

MindSpace is a browser-first notes prototype. Sign in with a verified account to create and open MindSpaces, edit and format their text, search and favorite them, and protect individual spaces. Changes are saved locally in the current browser; they are not yet synced between devices. Clearing browser data can remove saved MindSpaces.

MindSpace persistence is accessed through an asynchronous repository boundary. The local adapter keeps MindSpaces, recent items, and vault metadata in separate browser storage namespaces per account; existing unscoped prototype data is not deleted or imported. Signing out hides that account's data, but does not erase it from the browser. Account namespaces are not encryption or a security boundary against other software or people with access to the browser. Private content is encrypted in the browser and stays local; private names are not yet encrypted.

## Local development

- Run `npm run dev` to serve the website locally.
- Run `npm install --prefix functions` once to install the Cloud Functions dependencies.
- Run `npm run emulators` in a second terminal to start local Auth, Firestore, and Functions emulators.
- Run `npm test` for the unit tests.
- Run `npm run test:passkey` for the local passkey endpoint tests.
- Run `npm run build` to create the deployable website in `dist/`.
- Run `npm run preview` to serve the production build locally.

Use Vite rather than a static Live Server when testing account features: the browser cannot resolve the Firebase package imports directly. Browser storage is separate for different origins, including `localhost:5173` and `127.0.0.1:5500`.

To preview the conflict comparison using fictional versions, open `http://localhost:5173/MindSpaceFinal/?preview=conflict` in Vite development. Use `?preview=conflict-deletion` to preview a deletion conflict or `?preview=conflict-changed` to show earlier versions alongside current ones. Choose a version as the starting point and optionally edit its name and text; its favorite setting and icon are retained. The previews never write the result.

Email-based account access now uses a six-digit one-time code sent through Resend; the code is entered in MindSpace and verifies the email while signing in. The message contains no sign-in link. A passkey can be registered after the first code sign-in and used for subsequent sign-ins. Passkey registration requires a signed-in, email-verified account. In Vite development, Firebase Auth and the passkey Cloud Function use local emulators; the production client targets the MindSpace Firebase project.
Account authentication does not automatically sync MindSpaces. The website continues to use the local repository for editing.
The Firebase Email Link provider is no longer used by the local client. Disable it in Firebase Authentication only after deploying this code, so the currently published site is not broken during the transition.
Email codes are sent by Resend. Verify the sender domain with Resend, then set `RESEND_API_KEY`, `EMAIL_FROM`, and a generated `EMAIL_OTP_HMAC_SECRET` using Firebase Secret Manager before deploying. The code expires after 10 minutes, is stored only as a keyed digest, and allows at most five guesses; send and verify routes are rate-limited. Never commit or share these secrets. The GitHub Pages origin must remain authorized. The GitHub Pages workflow builds and deploys `dist/` under `/MindSpaceFinal/`; the current beta origin is `https://y4ssin732.github.io`. Passkeys registered there will need to be registered again if the site later moves to a different domain.
For local emulator-only passkey tests, put non-working placeholder values for these three variables in `functions/.secret.local` to prevent the emulator from trying to fetch production secrets. This ignored file must never contain production secrets. Placeholder values do not send email; use an emulator-only verified test account instead. Emulator accounts are temporary unless explicitly exported.
Cloud Functions are configured for Node.js 22 in `europe-west3`, but have not been deployed. Deploying them requires the Firebase Blaze plan and production IAM configuration. Before deployment, configure Firestore TTL for the `expiresAt` field in `webauthnChallenges`, `webauthnRateLimits`, and `emailVerificationCodes`, and review the auth protocol and rate limits. No Firebase data has been deployed or changed by these local tests.
The Firebase Web SDK configuration is public client configuration. Firebase Analytics is not initialized by the website, and server credentials must never be placed in browser files.

## Backend preparation

The planned account model gives each user's MindSpaces their own data scope. Private MindSpaces now use a random vault key wrapped by WebAuthn PRF output when the account passkey and authenticator support it, plus a separate recovery-key wrapper. The key and private content stay in the browser; this prototype does not sync private data. Cloud Functions are not deployed, and this cryptographic flow has not completed real-authenticator testing or a security audit.

### Private-content security design draft

1. **Sign-in:** Use a one-time email code for initial verification and any email-based sign-in or account recovery; MindSpace sends no email sign-in links. The user can then register a WebAuthn passkey for subsequent sign-ins. The server verifies passkey challenges, origin, and credentials and supplies the account ID. A passkey assertion is an authentication proof; it is not automatically a general-purpose encryption key.
2. **Content key:** The browser prototype generates a random 256-bit vault key. Private content uses AES-GCM with a unique nonce and the MindSpace ID as authenticated data. Old PIN-protected formats are not supported; existing browser data is not deleted automatically.
3. **Per-device unlock:** The prototype uses a verified account's server-verified passkey assertion with WebAuthn PRF output to wrap the vault key. Each credential has its own wrapper because PRF output is credential-specific. The PRF output is stripped from the request sent to the server and is not persisted. PRF support varies by browser, operating system, and authenticator; it must be detected rather than assumed.
4. **Recovery:** The browser generates a high-entropy recovery key when a vault is first set up, displays it once, and requires confirmation that it was saved. It wraps a separate copy of the vault key. The raw recovery key is never sent to the backend or included in backups; backups contain only its encrypted wrapper. Replacing the key requires unlocking the vault and confirming the new key; older backups may still contain the prior wrapper. Recovery-key-based Firebase account recovery and passkey enrollment are not implemented. Losing all usable passkeys and the current recovery key makes private content inaccessible.
5. **Loss behavior:** If the user loses all usable passkeys and the recovery key, a previously verified email may restore account access, but not access to private content without another usable vault key. The product must explain this before enabling private-content sync.
6. **Device without PRF support:** The prototype requires account passkey authentication followed by explicit recovery-key entry on every unlock. It does not silently weaken protection or persist an unwrapped key. Account sign-in alone does not unlock private content.
7. **Email account recovery while the vault is locked:** One-time email-code sign-in restores account access, not the vault key. The current website keeps MindSpaces local and still stores private MindSpace names as plaintext metadata; it must not enable private-content sync until names are encrypted and the locked-vault UI is complete. For future sync, show private entries only as locked ciphertext after email recovery and explain that the recovery key is required to unlock them.
8. **Vault and individual MindSpace locks:** The current prototype requests device authentication when opening a private MindSpace and locks an open space after 60 seconds. A manually locked vault and a configurable timeout are not implemented yet.

The WebAuthn PRF wrapping and recovery-key wrapping are implemented in the browser prototype but are not an audited cryptographic protocol. Key derivation, wrapper rotation, backup restoration, credential removal, account recovery, and real authenticator behavior need security review and further testing before private-content sync or production use.

Reference: [W3C WebAuthn PRF explainer](https://github.com/w3c/webauthn/blob/main/explainers/prf-extension.md), [MDN WebAuthn API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API).

### Passkey-to-Firebase sign-in implementation

Firebase Auth web providers do not include a native WebAuthn passkey provider. MindSpace therefore uses an HTTPS Cloud Function as the WebAuthn relying party and Firebase custom tokens for passkey sign-in:

1. The user signs in with a six-digit email code. The Cloud Function sends it through Resend, verifies it once, marks the Firebase account email as verified, and returns a custom token. No email link is sent. Only a verified Firebase ID token can begin or finish passkey enrollment.
2. The browser requests registration or sign-in options from the server. The server creates a cryptographically random, operation-bound challenge with a five-minute expiry; successful verification consumes it once.
3. The browser calls WebAuthn in a secure context and requires user verification. The server uses `@simplewebauthn/server` to check the ceremony, challenge, exact origin, RP ID, credential, and signature. Registration requires discoverable passkeys. The endpoint limits attempts by email and request IP and returns generic failures.
4. The credential registry (credential ID, public key, Firebase `uid`, opaque WebAuthn user handle, and authenticator metadata) is server-controlled in Firestore. The client cannot read or write it. The Firebase Admin SDK mints custom tokens only after a passkey assertion verifies; Admin credentials never enter browser code. Firestore rules additionally require a verified email.
5. Keep the WebAuthn PRF output and vault-key wrapping on the client. The private-content unlock flow strips PRF output before sending the passkey assertion to the server. Never send or store the raw recovery key. On a device without PRF, require explicit recovery-key entry for every unlock; do not persist an unwrapped vault key.

`functions/index.js` accepts only `http://localhost:5173` and `https://y4ssin732.github.io`, with `localhost` and `y4ssin732.github.io` as their RP IDs. Select and keep the production origin/RP ID before enrolling real passkeys; changing domains later makes existing credentials unusable.
The emulator tests check origin restrictions, verified-email enrollment, passkey options, and one-time challenges. They do not execute a real WebAuthn ceremony or validate production token signatures. Browser tests with a virtual authenticator and server-side tests for invalid signatures, wrong origin/RP ID, expired/replayed challenges, and user-verification failures are still required before real users enroll.

A one-off local browser smoke test with a virtual authenticator completed passkey registration, sign-out, and sign-in against the emulators. It used an emulator-only verified account rather than the email-code flow; it does not replace automated coverage, real-device tests, or production-token verification.

A separate isolated browser smoke test covered private-space setup and opening with PRF, and recovery-key rejection and unlock without PRF. It used virtual authenticators and emulator-only test data; real authenticators, backup restoration, and end-to-end account recovery still need testing.

**Recovery behavior chosen:** The recovery key must also restore account access after every passkey is lost, in addition to unlocking the private vault. This requires a separate challenge-response protocol; the raw key must never be sent to or stored by the backend. The user keeps the same key until explicitly rotating it; each recovery attempt uses a new one-time challenge. This is a product requirement, not an implemented or audited protocol.

References: [W3C WebAuthn Level 3](https://www.w3.org/TR/webauthn-3/), [Firebase custom tokens](https://firebase.google.com/docs/auth/admin/create-custom-tokens), [Firebase Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth).

### Planned data model

- Store versioned public synchronization records under `users/{uid}/mindspaceSync/{mindspaceId}`. The authenticated account ID (`uid`) scopes ownership; do not duplicate it in every MindSpace record. The earlier, unconnected prototype adapter uses the separate `users/{uid}/mindspaces/{mindspaceId}` path; it is not the sync source.
- A MindSpace's stable ID is the document ID in the backend; use opaque IDs that are not derived from names. Public records may contain `name`, `favorite`, `private: false`, optional `favoriteIcon`, and optional editable HTML `content`.
- A private record must not store a plaintext `name`, `content`, favorite, or favorite icon. The version-1 encrypted payload contains all four fields; the document stores only a revision and the ciphertext envelope. The UI may show only an opaque ciphertext/locked representation until the vault is unlocked.
- Keep account preferences separate from MindSpaces, for example under `users/{uid}/settings/preferences`: `theme`, `recentMindspaceIds`, and the planned individual MindSpace inactivity-lock interval belong to a user, not to an individual note.
- The backend can add server-managed `createdAt` and `updatedAt` metadata for synchronization. These fields are not present in the current website data and should not be fabricated during this modeling step.
- Private content uses version 3 vault encryption in the browser; old PIN formats are not supported. Version-1 encrypted private sync envelopes and owner-only Firestore storage for the recovery wrapper are implemented. Private sync reconciliation and locked-placeholder hydration are connected in the optional website sync controller, but the sync flag remains disabled and private conflict review is not yet available in the UI.

### Initial Firestore rules

`firestore.rules` denies access unless the signed-in user owns the path and has a verified email. The public versioned sync path permits only public MindSpaces with supported fields or deletion markers, each with a UUID revision. The separate `privateMindspaceSync` path permits only a versioned ciphertext envelope or deletion marker; rules reject plaintext metadata and physical deletion. The `privateVaults/main` record contains only a revision, the public PRF salt and a recovery-key-wrapped vault key; rules reject a raw recovery key and passkey wrappers. A sync query must constrain public results to `private == false`; Firestore rules authorize queries but do not filter their results. The current rules have emulator coverage but are not deployed to a Firebase project.

### Firebase adapter and authentication test

`mindspace-firestore-repository.js` implements repository operations for public MindSpaces, encrypted private envelopes, and the versioned private-vault recovery wrapper. Private payload encryption binds the ciphertext to the MindSpace ID and includes the name, content, favorite state, and favorite icon. The local app creates or refreshes that payload on private-space creation, editing, and metadata changes. The private reconciliation engine is connected to the optional website controller; remote pulls remain encrypted placeholders until the user unlocks the vault, when the client decrypts and materializes them locally. A new device can retrieve the wrapped-key record and use the user's recovery key to restore the vault; device-specific passkey wrappers remain local. Editing still uses the local adapter; the prepared website sync connection remains disabled.

Conflict resolution can save a selected or merged public version only if the account and local versions still match those displayed. The disabled website sync controller connects saved edit and deletion conflicts to the comparison dialog; review is user-initiated and cancellation leaves the conflict intact. When Web Locks are available, local writes from current tabs reject stale snapshots rather than silently overwrite them; preserve unsaved text before reloading after such an error.

The versioned Firestore adapter reads directly from the server and uses a transaction to compare the expected revision before writing. Each accepted change gets a new random UUID; deletion writes a content-free marker instead of removing the record. Consequently, an intervening edit, deletion or restoration can be detected even when the contents become identical again. All future sync writers must use this transactional operation: rules enforce valid and changed revisions, but cannot ensure that a client compared its expected revision or never reuses an older one. The earlier unversioned adapter's compare-and-set and `replaceAll` are not suitable for synchronization. Neither adapter provides an offline queue or conflict resolution.

The local adapter atomically stores MindSpaces, their versioned public sync base, pending-write markers and conflict snapshots under the same account-scoped storage key. Base entries contain an ID, a revision and either a public MindSpace or a deletion marker. Local writes reject making a synced, pending or conflicting public MindSpace private. Sync-state operations require Web Locks, reject stale state and serialize sync runs while allowing local editing during cloud requests.

`mindspace-sync.js` reconciles a local account-scoped repository with the public versioned Firestore repository when explicitly called. It pulls unchanged local records, pushes local changes conditionally, persists divergent edits and deletion conflict snapshots, and reports unexpected missing account records. Its conflict-resolution operation checks the stored conflict and local version, conditionally writes against the displayed account revision, and checks the local version again before replacing it. If either side changed or local persistence fails, the conflict remains. The inspection operation returns the original conflict and current versions without discarding either, allowing the UI to show all versions before confirmation. `mindspace-private-sync.js` performs the corresponding reconciliation using encrypted payloads only; it preserves divergent ciphertext versions and encrypted deletion snapshots, but private conflict review is not yet wired to the comparison dialog. An interrupted write leaves a durable pending marker; if its outcome is ambiguous, conflicting versions are preserved rather than overwritten. Sync runs must be triggered again after local edits, reconnects or a reported retry.

The website holds an account- and MindSpace-specific shared Web Lock while a document is open, including its locked private view. It refreshes the stored record after acquiring the lock and releases the lock only after saving and leaving the document. An incoming sync pull requests the same lock exclusively without waiting, and is deferred while any editor holds it. If an open editor's saved record changed in another tab, switching documents fails rather than silently replacing its snapshot. A browser without Web Locks can still edit locally, but cannot run sync. The browser warns before leaving when editor changes are not yet saved; abruptly closing a tab or device cannot guarantee saving.

The website has a session-bound sync controller wired to both versioned Firestore repositories, but `websiteSyncEnabled` is hard-coded to `false`: it does not initialize Firestore for synchronization or transfer data. When enabled, it listens for server-side changes to public and private records and requests reconciliation; listener failures are surfaced and retried on a later sync trigger. It queues requests on sign-in, local saves, tab changes, reconnects and editor release; it coalesces overlapping requests and stops listeners when the account session changes. Home and recent lists refresh only when no editor, dialog, rename or search interaction is active. Sync-state writes retain an open editor's previous local snapshot so a change from another tab cannot silently replace its baseline. Public conflicts can be reviewed from the status area; an exclusive editor lock prevents confirmation while that MindSpace is open in any tab. If either version changes before confirmation, the dialog displays the updated and earlier versions while retaining edited drafts. Private conflicts are preserved but currently reported as awaiting review support. Drafts are not persisted if the dialog is cancelled or the tab closes. An in-flight cloud write cannot be cancelled simply by changing the session.

This is preparation, not a feature flag to turn on: cloud-change notifications, safe general UI refresh, privacy-error messaging and comprehensive end-to-end testing remain necessary. Attempts to make an already-synced public MindSpace private must be explained. Shared MindSpace collaboration is not implemented. Do not use the Firestore `replaceAll` operation for synchronization: a stale collection can overwrite or delete newer account records.

`npm run test:auth` starts the Auth and Firestore emulators and tests sign-in using an emulator-only custom token, sign-out, repeat sign-in, and repository access. The fake token has an invalid signature and is accepted only because the emulator skips signature/expiry validation; it must never be used in production. This tests the Firebase UID handoff, not WebAuthn verification or passkeys.

### Testing plan

- `npm test` checks the local repository contract and private-vault cryptography, including passkey/recovery wrappers and authenticated content encryption.
- `npm run test:rules` starts the local Firestore Emulator and runs `firestore-rules.spec.js`. The tests use simulated signed-in and unauthenticated contexts; they verify owner-only access, public-only queries, private-data rejection, and default-deny paths. They do not create a real Firebase project or test the future sign-in flow. The emulator requires a supported local Java runtime.
- `npm run test:auth` covers custom-token sign-in in the emulator and the Firebase repository adapter. It also requires a supported local Java runtime for Firestore.
- `npm run test:passkey` covers the Cloud Function API using local Auth, Firestore, and Functions emulators. The test only submits an invalid credential; it does not prove a real passkey ceremony succeeds.
- Add browser-level tests for real PRF-capable and unsupported authenticators, recovery-key unlock, backup restore, and offline/reconnection behavior before enabling sync for users.

Animations use GSAP from jsDelivr. If it cannot be loaded, transitions are skipped so the site remains usable.

On the home page, MindSpaces are grouped into collapsible Favorites, Private, and Other sections. A private favorite appears only in Favorites, with its private indicator. Section state lasts until the page is reloaded; adding a MindSpace expands Other.

When a MindSpace is open, the logo shows a home icon; select it to return to the overview.

Favorites use a star by default. Choose **Change icon** from a favorite's actions to select another icon; the choice is saved with the MindSpace and included in backups.

MindSpace names that do not fit are truncated with an ellipsis; their full names remain saved.

A disabled **Add friends** button is a design placeholder in the sidebar. It is intended to let users add friends in a future collaboration feature; it does not have any functionality yet.

Use **Backup → Download backup** to save a JSON copy. **Restore backup** replaces the MindSpaces and preferences in this browser after confirmation. Regular MindSpace text is readable in the backup; protected spaces retain encrypted content and wrapped vault metadata. The raw recovery key is never included. Keep backup files private.

## Linting

Run `npm install` once, then `npm run lint` to check the JavaScript, HTML, and CSS. Run `npm test` for the repository contract tests. The individual lint checks are also available as `npm run lint:js`, `npm run lint:html`, and `npm run lint:css`.

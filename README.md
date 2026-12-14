# MindSpace

[Open MindSpace](https://y4ssin732.github.io/MindSpaceFinal/)

MindSpace is a browser-first notes prototype. Create MindSpaces, edit and format their text, search and favorite them, and protect individual spaces. Changes are saved locally in the current browser. After signing in, a user can explicitly copy non-private MindSpaces to their account once; later changes are not automatically synced, and account-only MindSpaces are not yet loaded on other devices. Clearing browser data can remove saved MindSpaces.

MindSpace persistence is accessed through an asynchronous repository boundary. The local adapter uses browser storage and keeps a loaded in-memory snapshot for rendering; the one-time public import also uses the Firestore adapter. Private content is encrypted in the browser and stays local; private names are not yet encrypted.

## Local development

- Run `npm run dev` to serve the website locally.
- Run `npm install --prefix functions` once to install the Cloud Functions dependencies.
- Run `npm run emulators` in a second terminal to start local Auth, Firestore, and Functions emulators.
- Run `npm test` for the unit tests.
- Run `npm run test:passkey` for the local passkey endpoint tests.
- Run `npm run build` to create the deployable website in `dist/`.
- Run `npm run preview` to serve the production build locally.

Use Vite rather than a static Live Server when testing account features: the browser cannot resolve the Firebase package imports directly. Browser storage is separate for different origins, including `localhost:5173` and `127.0.0.1:5500`.

To preview the local-import confirmation without copying data, open `http://localhost:5173/MindSpaceFinal/?preview=import-confirmation` while Vite is running. This preview is available only in development.

To preview the conflict comparison using fictional versions, open `http://localhost:5173/MindSpaceFinal/?preview=conflict` in Vite development. Choose either version as the starting point and optionally edit its name and text; its favorite setting and icon are retained. The preview never writes the result.

Email-based account access now uses a six-digit one-time code sent through Resend; the code is entered in MindSpace and verifies the email while signing in. The message contains no sign-in link. A passkey can be registered after the first code sign-in and used for subsequent sign-ins. Passkey registration requires a signed-in, email-verified account. In Vite development, Firebase Auth and the passkey Cloud Function use local emulators; the production client targets the MindSpace Firebase project.
Account authentication does not automatically sync MindSpaces. The website continues to use the local repository for editing, and the optional one-time copy stores non-private records in Firestore without client-side encryption.
The Firebase Email Link provider is no longer used by the local client. Disable it in Firebase Authentication only after deploying this code, so the currently published site is not broken during the transition.
Email codes are sent by Resend. Verify the sender domain with Resend, then set `RESEND_API_KEY`, `EMAIL_FROM`, and a generated `EMAIL_OTP_HMAC_SECRET` using Firebase Secret Manager before deploying. The code expires after 10 minutes, is stored only as a keyed digest, and allows at most five guesses; send and verify routes are rate-limited. Never commit or share these secrets. The GitHub Pages origin must remain authorized. The GitHub Pages workflow builds and deploys `dist/` under `/MindSpaceFinal/`; the current beta origin is `https://y4ssin732.github.io`. Passkeys registered there will need to be registered again if the site later moves to a different domain.
For local emulator-only passkey tests, put non-working placeholder values for these three variables in `functions/.secret.local` to prevent the emulator from trying to fetch production secrets. This ignored file must never contain production secrets. Placeholder values do not send email; use an emulator-only verified test account instead. Emulator accounts are temporary unless explicitly exported.
Cloud Functions are configured for Node.js 22 in `europe-west3`, but have not been deployed. Deploying them requires the Firebase Blaze plan and production IAM configuration. Before deployment, configure Firestore TTL for the `expiresAt` field in `webauthnChallenges`, `webauthnRateLimits`, and `emailVerificationCodes`, and review the auth protocol and rate limits. No Firebase data has been deployed or changed by these local tests.
The Firebase Web SDK configuration is public client configuration. Firebase Analytics is not initialized by the website, and server credentials must never be placed in browser files.

## Backend preparation

The planned account model gives each user's MindSpaces their own data scope. Private MindSpaces now use a random vault key wrapped by WebAuthn PRF output when the account passkey and authenticator support it, plus a separate recovery-key wrapper. The key and private content stay in the browser; this prototype does not sync private data. Cloud Functions are not deployed, and this cryptographic flow has not completed real-authenticator testing or a security audit.

### Private-content security design draft

1. **Sign-in:** Use a one-time email code for initial verification and any email-based sign-in or account recovery; MindSpace sends no email sign-in links. The user can then register a WebAuthn passkey for subsequent sign-ins. The server verifies passkey challenges, origin, and credentials and supplies the account ID. A passkey assertion is an authentication proof; it is not automatically a general-purpose encryption key.
2. **Content key:** The browser prototype generates a random 256-bit vault key. New private content uses AES-GCM with a unique nonce and the MindSpace ID as authenticated data. Existing PIN-encrypted content is migrated the first time it is opened: the old four-digit PIN is requested once, used only in memory to decrypt, and is not saved. If migration is cancelled or the old PIN is unavailable, the original ciphertext remains unchanged.
3. **Per-device unlock:** The prototype uses a verified account's server-verified passkey assertion with WebAuthn PRF output to wrap the vault key. Each credential has its own wrapper because PRF output is credential-specific. The PRF output is stripped from the request sent to the server and is not persisted. PRF support varies by browser, operating system, and authenticator; it must be detected rather than assumed.
4. **Recovery:** The browser generates a high-entropy recovery key when a vault is first set up, displays it once, and requires confirmation that it was saved. It wraps a separate copy of the vault key. The raw recovery key is never sent to the backend or included in backups; backups contain only its encrypted wrapper. Replacing the key requires unlocking the vault and confirming the new key; older backups may still contain the prior wrapper. Recovery-key-based Firebase account recovery and passkey enrollment are not implemented. Losing all usable passkeys and the current recovery key makes private content inaccessible.
5. **Loss behavior:** If the user loses all usable passkeys and the recovery key, a previously verified email may restore account access, but not access to private content without another usable vault key. The product must explain this before enabling private-content sync.
6. **Device without PRF support:** The prototype requires account passkey authentication followed by explicit recovery-key entry on every unlock. It does not silently weaken protection or persist an unwrapped key. Account sign-in alone does not unlock private content.
7. **Email account recovery while the vault is locked:** One-time email-code sign-in restores account access, not the vault key. The current website keeps MindSpaces local and still stores private MindSpace names as plaintext metadata; it must not enable private-content sync until names are encrypted and the locked-vault UI is complete. For future sync, show private entries only as locked ciphertext after email recovery and explain that the recovery key is required to unlock them.
8. **Vault and individual MindSpace locks:** The current prototype requests device authentication when opening a private MindSpace and locks an open space after 60 seconds. The old PIN is retained only for one-time migration of old ciphertext. A manually locked vault and a configurable timeout are not implemented yet.

The WebAuthn PRF wrapping and recovery-key wrapping are implemented in the browser prototype but are not an audited cryptographic protocol. Key derivation, wrapper rotation, backup restoration, credential removal, account recovery, real authenticator behavior, and migration edge cases need security review and further testing before private-content sync or production use.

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

A separate isolated browser smoke test covered private-space setup and opening with PRF, recovery-key rejection and unlock without PRF, and legacy PIN migration including cancellation and reopening after migration. It used virtual authenticators and emulator-only test data; real authenticators, backup restoration, and end-to-end account recovery still need testing.

**Recovery behavior chosen:** The recovery key must also restore account access after every passkey is lost, in addition to unlocking the private vault. This requires a separate challenge-response protocol; the raw key must never be sent to or stored by the backend. The user keeps the same key until explicitly rotating it; each recovery attempt uses a new one-time challenge. This is a product requirement, not an implemented or audited protocol.

References: [W3C WebAuthn Level 3](https://www.w3.org/TR/webauthn-3/), [Firebase custom tokens](https://firebase.google.com/docs/auth/admin/create-custom-tokens), [Firebase Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth).

### Planned data model

- Store each MindSpace under `users/{uid}/mindspaces/{mindspaceId}`. The authenticated account ID (`uid`) scopes ownership; do not duplicate it in every MindSpace record. Backend security rules must enforce that the signed-in user can access only their own path.
- A MindSpace's stable ID is the document ID in the backend; use opaque IDs that are not derived from names. Public records may contain `name`, `favorite`, `private: false`, optional `favoriteIcon`, and optional editable HTML `content`.
- A private record must not store a plaintext `name` or `content`. Its encrypted payload must contain at least the name and body, with its encryption format version; decide separately whether favorite/icon metadata also needs encryption. The UI may show only an opaque ciphertext/locked representation until the vault is unlocked.
- Keep account preferences separate from MindSpaces, for example under `users/{uid}/settings/preferences`: `theme`, `recentMindspaceIds`, and the planned individual MindSpace inactivity-lock interval belong to a user, not to an individual note.
- The backend can add server-managed `createdAt` and `updatedAt` metadata for synchronization. These fields are not present in the current website data and should not be fabricated during this modeling step.
- Legacy PIN fields and older private-content formats are migration inputs only. New private content uses version 3 vault encryption in the browser; private sync, encrypted names, and recovery-key-based Firebase account recovery remain unimplemented.

### Initial Firestore rules

`firestore.rules` denies access unless the signed-in user owns the path, has a verified email, and the document is a public MindSpace with supported fields; the ID is the document ID. Private records, PIN fields, encrypted private content, preferences, timestamps, and all other paths are denied for now. A future rules update must explicitly allow owner-only ciphertext reads for private records while rejecting plaintext private names/content and legacy previews. A sync query must constrain public results to `private == false`; Firestore rules authorize queries but do not filter their results. The current rules have emulator coverage but are not deployed to a Firebase project.

### Firebase adapter and authentication test

`mindspace-firestore-repository.js` implements the same repository operations as the local adapter and maps each `id` to its Firestore document ID. It currently accepts public MindSpaces only; private ciphertext syncing and the locked-vault UI described above are not implemented. Editing still uses the local adapter; the account dialog can initiate a one-time copy using the Firestore adapter.

The one-time import asks for confirmation and displays the verified account email. Missing public records are created, identical records are left unchanged, and different records with the same ID are presented for selection or manual merging. Private records are excluded. The account version is checked transactionally and the local version is rechecked under a Web Lock before a resolution is applied; changing either version stops the affected resolution. Web Locks are required for importing. Close other MindSpace tabs before copying: older versions or other code that do not honor the lock cannot be made atomic with Firestore. The cloud and browser writes are separate, so interruption or a storage error can leave a partially completed copy; the originals are not discarded without confirmation, and retrying may present the conflict again. When Web Locks are available, local writes from current tabs reject stale snapshots rather than silently overwrite them; preserve unsaved text before reloading after such an error.

Automatic or offline synchronization, loading account-only MindSpaces on another device, and deletion handling are not implemented. Do not use the Firestore `replaceAll` operation for synchronization: a stale collection can overwrite or delete newer account records.

`npm run test:auth` starts the Auth and Firestore emulators and tests sign-in using an emulator-only custom token, sign-out, repeat sign-in, and repository access. The fake token has an invalid signature and is accepted only because the emulator skips signature/expiry validation; it must never be used in production. This tests the Firebase UID handoff, not WebAuthn verification or passkeys.

### Testing plan

- `npm test` checks the local repository contract and private-vault cryptography, including legacy-PIN migration, passkey/recovery wrappers, and authenticated content encryption.
- `npm run test:rules` starts the local Firestore Emulator and runs `firestore-rules.spec.js`. The tests use simulated signed-in and unauthenticated contexts; they verify owner-only access, public-only queries, private-data rejection, and default-deny paths. They do not create a real Firebase project or test the future sign-in flow. The emulator requires a supported local Java runtime.
- `npm run test:auth` covers custom-token sign-in in the emulator and the Firebase repository adapter. It also requires a supported local Java runtime for Firestore.
- `npm run test:passkey` covers the Cloud Function API using local Auth, Firestore, and Functions emulators. The test only submits an invalid credential; it does not prove a real passkey ceremony succeeds.
- Add browser-level tests for real PRF-capable and unsupported authenticators, recovery-key unlock, old-PIN migration, backup restore, and offline/reconnection behavior before enabling sync for users.

Animations use GSAP from jsDelivr. If it cannot be loaded, transitions are skipped so the site remains usable.

On the home page, MindSpaces are grouped into collapsible Favorites, Private, and Other sections. A private favorite appears only in Favorites, with its private indicator. Section state lasts until the page is reloaded; adding a MindSpace expands Other.

When a MindSpace is open, the logo shows a home icon; select it to return to the overview.

Favorites use a star by default. Choose **Change icon** from a favorite's actions to select another icon; the choice is saved with the MindSpace and included in backups.

MindSpace names that do not fit are truncated with an ellipsis; their full names remain saved.

A disabled **Add friends** button is a design placeholder in the sidebar. It is intended to let users add friends in a future collaboration feature; it does not have any functionality yet.

Use **Backup → Download backup** to save a JSON copy. **Restore backup** replaces the MindSpaces and preferences in this browser after confirmation. Regular MindSpace text is readable in the backup; protected spaces retain encrypted content and wrapped vault metadata. The raw recovery key is never included. Keep backup files private.

## Linting

Run `npm install` once, then `npm run lint` to check the JavaScript, HTML, and CSS. Run `npm test` for the repository contract tests. The individual lint checks are also available as `npm run lint:js`, `npm run lint:html`, and `npm run lint:css`.

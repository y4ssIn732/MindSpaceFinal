# MindSpace

[Open MindSpace](https://y4ssin732.github.io/MindSpaceFinal/)

MindSpace is a browser-first notes prototype. Create MindSpaces, edit and format their text, search and favorite them, and protect individual spaces. Changes are saved locally in the current browser; they are not synced between devices. Clearing browser data can remove saved MindSpaces.

MindSpace persistence is accessed through an asynchronous repository boundary. The local adapter still uses browser storage and keeps a loaded in-memory snapshot for rendering; this boundary is preparation for changing the persistence layer, not a backend connection.

## Local development

- Run `npm run dev` to serve the website locally.
- Run `npm install --prefix functions` once to install the Cloud Functions dependencies.
- Run `npm run emulators` in a second terminal to start local Auth, Firestore, and Functions emulators.
- Run `npm test` for the unit tests.
- Run `npm run test:passkey` for the local passkey endpoint tests.
- Run `npm run build` to create the deployable website in `dist/`.
- Run `npm run preview` to serve the production build locally.

Account sign-in now uses Firebase email-link authentication to verify the email, then WebAuthn passkeys for subsequent sign-ins. Passkey registration requires a signed-in, email-verified account. In Vite development, Firebase Auth and the passkey Cloud Function use local emulators; the production client targets the MindSpace Firebase project.
Account authentication does not sync MindSpaces yet: the website still uses the local repository, and all notes remain in the current browser.
Enable **Email link (passwordless sign-in)** in Firebase Authentication before using this flow. The GitHub Pages origin must remain authorized. The GitHub Pages workflow builds and deploys `dist/` under `/MindSpaceFinal/`; the current beta origin is `https://y4ssin732.github.io`. Passkeys registered there will need to be registered again if the site later moves to a different domain.
Cloud Functions are configured for Node.js 22 in `europe-west3`, but have not been deployed. Deploying them requires the Firebase Blaze plan and production IAM configuration. Before deployment, configure Firestore TTL for the `expiresAt` field in `webauthnChallenges` and `webauthnRateLimits`, and review the auth protocol and rate limits. No Firebase data has been deployed or changed by these local tests.
The Firebase Web SDK configuration is public client configuration. Firebase Analytics is not initialized by the website, and server credentials must never be placed in browser files.

## Backend preparation

The planned account model gives each user's MindSpaces their own data scope. For private MindSpaces, the intended direction is device authentication with a passkey plus a separately stored recovery key for new or replacement devices. This is a product direction, not an implemented security design: authentication and encryption-key recovery must be designed separately, and browser/platform limitations must be explained before enabling sync for private content.

### Private-content security design draft

1. **Sign-in:** Use WebAuthn passkeys to authenticate the account. The server verifies the challenge, origin, and credential and supplies the account ID. A passkey assertion is an authentication proof; it is not automatically a general-purpose encryption key.
2. **Content key:** Generate a random account vault key on the client. Private content remains encrypted on the client, and the backend stores ciphertext rather than plaintext. The current PIN-derived encryption remains in place until a separately planned migration.
3. **Per-device unlock:** Where a registered credential and its browser/platform support the optional WebAuthn PRF extension, derive device-specific wrapping material and use it to protect the vault key. Each passkey credential needs its own key wrapper because PRF output is credential-specific. Feature-detect support; never assume that every passkey provider supports PRF.
4. **Recovery:** Generate one high-entropy recovery key on the client and show it once for the user to store safely. Before activation, explicitly warn that losing all passkeys and the recovery key can make private content permanently inaccessible, and require confirmation that the key was stored safely. Do not email it, send it to the backend, or include it in backups. It protects a separate copy of the vault key. It also permits account recovery when all passkeys are lost: the client proves possession through a server challenge-response flow, and the server can then issue a Firebase custom token and allow enrollment of a new passkey. Use a fresh, short-lived, single-use challenge for each attempt; the recovery key itself does not change or get resent on every use. Support replacing the recovery key with secure confirmation; the old key must no longer authorize future recovery. Rotation cannot undo access or copies already obtained using the old key. Derive separate cryptographic material for vault wrapping and account recovery, and review the exact protocol before implementation.
5. **Loss behavior:** If the user loses all usable passkeys and the recovery key, a previously verified email may restore account access, but not access to private content without another usable vault key. The product must explain this before enabling private-content sync.
6. **Device without PRF support (updated choice):** An authenticated user may sync and display private MindSpaces as ciphertext, but must not see plaintext names or content until unlocking the vault. The user may explicitly enter the recovery key to unlock on a device without PRF; this is an intentional recovery path, not an automatic or unprotected fallback. Do not persist an unwrapped vault key on that device unless it can be protected by a supported secure wrapper.
7. **Email account recovery while the vault is locked:** Email-link sign-in verifies the address and can restore account access, not the vault key. Private MindSpaces must appear only as locked entries/ciphertext; their names and contents remain encrypted. Opening one must not ask for the old PIN or reveal plaintext; show its encrypted representation and a persistent in-app Notifications message explaining that the recovery key is needed to unlock the vault. Changing the recovery email or adding a passkey requires renewed security verification. The account flow is implemented, but the vault/recovery-key flow is not.
8. **Vault and individual MindSpace locks:** The vault is manually locked rather than locked solely due to inactivity. While it is locked, show only encrypted private entries and do not prompt for individual MindSpace authentication. Once the vault is unlocked, opening a protected private MindSpace requires device/platform authentication, not an app-managed PIN or collection of the device credential. Lock an open individual MindSpace again after inactivity; the interval must be configurable in Settings and default to 60 seconds. Device-authentication availability and the secure enforcement of this separate lock need design and testing before replacing the current PIN-based behavior.

This draft is not an implemented or audited cryptographic protocol. Key derivation, key wrapping, nonce handling, key rotation, credential removal, recovery-key confirmation, and the migration from the current PIN format must be reviewed and tested before use.

Reference: [W3C WebAuthn PRF explainer](https://github.com/w3c/webauthn/blob/main/explainers/prf-extension.md), [MDN WebAuthn API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API).

### Passkey-to-Firebase sign-in implementation

Firebase Auth web providers do not include a native WebAuthn passkey provider. MindSpace therefore uses an HTTPS Cloud Function as the WebAuthn relying party and Firebase custom tokens for passkey sign-in:

1. The user first signs in with a Firebase email link. This verifies the email without asking for a password. Only a verified Firebase ID token can begin or finish passkey enrollment.
2. The browser requests registration or sign-in options from the server. The server creates a cryptographically random, operation-bound challenge with a five-minute expiry; successful verification consumes it once.
3. The browser calls WebAuthn in a secure context and requires user verification. The server uses `@simplewebauthn/server` to check the ceremony, challenge, exact origin, RP ID, credential, and signature. Registration requires discoverable passkeys. The endpoint limits attempts by email and request IP and returns generic failures.
4. The credential registry (credential ID, public key, Firebase `uid`, opaque WebAuthn user handle, and authenticator metadata) is server-controlled in Firestore. The client cannot read or write it. The Firebase Admin SDK mints custom tokens only after a passkey assertion verifies; Admin credentials never enter browser code. Firestore rules additionally require a verified email.
5. Keep the WebAuthn PRF output and vault-key wrapping on the client. Never return PRF output or the recovery key to the server. A device without PRF may sync ciphertext and display locked private entries; explicit recovery-key entry is allowed to unlock them. Without the recovery key, that device must not reveal plaintext or persist an unwrapped vault key.

`functions/index.js` accepts only `http://localhost:5173` and `https://y4ssin732.github.io`, with `localhost` and `y4ssin732.github.io` as their RP IDs. Select and keep the production origin/RP ID before enrolling real passkeys; changing domains later makes existing credentials unusable.
The emulator tests check origin restrictions, verified-email enrollment, passkey options, and one-time challenges. They do not execute a real WebAuthn ceremony or validate production token signatures. Browser tests with a virtual authenticator and server-side tests for invalid signatures, wrong origin/RP ID, expired/replayed challenges, and user-verification failures are still required before real users enroll.

**Recovery behavior chosen:** The recovery key must also restore account access after every passkey is lost, in addition to unlocking the private vault. This requires a separate challenge-response protocol; the raw key must never be sent to or stored by the backend. The user keeps the same key until explicitly rotating it; each recovery attempt uses a new one-time challenge. This is a product requirement, not an implemented or audited protocol.

References: [W3C WebAuthn Level 3](https://www.w3.org/TR/webauthn-3/), [Firebase custom tokens](https://firebase.google.com/docs/auth/admin/create-custom-tokens), [Firebase Auth Emulator](https://firebase.google.com/docs/emulator-suite/connect_auth).

### Planned data model

- Store each MindSpace under `users/{uid}/mindspaces/{mindspaceId}`. The authenticated account ID (`uid`) scopes ownership; do not duplicate it in every MindSpace record. Backend security rules must enforce that the signed-in user can access only their own path.
- A MindSpace's stable ID is the document ID in the backend; use opaque IDs that are not derived from names. Public records may contain `name`, `favorite`, `private: false`, optional `favoriteIcon`, and optional editable HTML `content`.
- A private record must not store a plaintext `name` or `content`. Its encrypted payload must contain at least the name and body, with its encryption format version; decide separately whether favorite/icon metadata also needs encryption. The UI may show only an opaque ciphertext/locked representation until the vault is unlocked.
- Keep account preferences separate from MindSpaces, for example under `users/{uid}/settings/preferences`: `theme`, `recentMindspaceIds`, and the planned individual MindSpace inactivity-lock interval belong to a user, not to an individual note.
- The backend can add server-managed `createdAt` and `updatedAt` metadata for synchronization. These fields are not present in the current website data and should not be fabricated during this modeling step.
- Legacy PIN fields and older private-content formats are migration inputs only; new records must use the future passkey/recovery-key design, which is not yet specified or implemented.

### Initial Firestore rules

`firestore.rules` denies access unless the signed-in user owns the path, has a verified email, and the document is a public MindSpace with supported fields; the ID is the document ID. Private records, PIN fields, encrypted private content, preferences, timestamps, and all other paths are denied for now. A future rules update must explicitly allow owner-only ciphertext reads for private records while rejecting plaintext private names/content and legacy previews. A sync query must constrain public results to `private == false`; Firestore rules authorize queries but do not filter their results. The current rules have emulator coverage but are not deployed to a Firebase project.

### Firebase adapter and authentication test

`mindspace-firestore-repository.js` implements the same repository operations as the local adapter and maps each `id` to its Firestore document ID. It currently accepts public MindSpaces only; private ciphertext syncing and the locked-vault UI described above are not implemented. The website still selects the local adapter, so this module is not yet connected to the UI or any real account.

`npm run test:auth` starts the Auth and Firestore emulators and tests sign-in using an emulator-only custom token, sign-out, repeat sign-in, and repository access. The fake token has an invalid signature and is accepted only because the emulator skips signature/expiry validation; it must never be used in production. This tests the Firebase UID handoff, not WebAuthn verification or passkeys.

### Testing plan

- `npm test` checks the local repository contract, including CRUD behavior, malformed stored data, and failed writes.
- `npm run test:rules` starts the local Firestore Emulator and runs `firestore-rules.spec.js`. The tests use simulated signed-in and unauthenticated contexts; they verify owner-only access, public-only queries, private-data rejection, and default-deny paths. They do not create a real Firebase project or test the future sign-in flow. The emulator requires a supported local Java runtime.
- `npm run test:auth` covers custom-token sign-in in the emulator and the Firebase repository adapter. It also requires a supported local Java runtime for Firestore.
- `npm run test:passkey` covers the Cloud Function API using local Auth, Firestore, and Functions emulators. The test only submits an invalid credential; it does not prove a real passkey ceremony succeeds.
- Add browser-level tests for encrypted-name leakage, ciphertext-only display after email recovery, recovery-key unlock without PRF, migration, backup restore, and offline/reconnection behavior before enabling sync for users.

Animations use GSAP from jsDelivr. If it cannot be loaded, transitions are skipped so the site remains usable.

On the home page, MindSpaces are grouped into collapsible Favorites, Private, and Other sections. A private favorite appears only in Favorites, with its private indicator. Section state lasts until the page is reloaded; adding a MindSpace expands Other.

When a MindSpace is open, the logo shows a home icon; select it to return to the overview.

Favorites use a star by default. Choose **Change icon** from a favorite's actions to select another icon; the choice is saved with the MindSpace and included in backups.

MindSpace names that do not fit are truncated with an ellipsis; their full names remain saved.

A disabled **Add friends** button is a design placeholder in the sidebar. It is intended to let users add friends in a future collaboration feature; it does not have any functionality yet.

Use **Backup → Download backup** to save a JSON copy. **Restore backup** replaces the MindSpaces and preferences in this browser after confirmation. Regular MindSpace text is readable in the backup; protected spaces retain their encrypted content. Keep backup files private.

## Linting

Run `npm install` once, then `npm run lint` to check the JavaScript, HTML, and CSS. Run `npm test` for the repository contract tests. The individual lint checks are also available as `npm run lint:js`, `npm run lint:html`, and `npm run lint:css`.

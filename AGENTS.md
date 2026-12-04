# MindSpace project direction

- Keep building and testing the website as a frontend prototype first; a later refactor is acceptable.
- The long-term goal is to turn MindSpace into an app; continue developing the website as a frontend prototype until the app phase begins.
- When app development begins, revisit MindSpace privacy and strengthen its protection, including app-appropriate secure storage and key management.
- Make the website usable across phones, tablets, laptops, and desktops, including different screen sizes and orientations; support touch, mouse, and keyboard input without assuming hover, a large viewport, or a physical keyboard.
- Keep the entire site consistent in design and behavior, including typography, colors, spacing, and shared UI patterns.
- Keep the app minimalist and self-explanatory: favor clear labels and focused screens over unnecessary controls or instructions.
- Finish the website's design and core features before integrating a backend.
- Plan for Firebase later: users should be able to create accounts and access their MindSpaces from any device.
- Plan for MindSpace collaboration: users should be able to add friends and invite them to a MindSpace.
- Replace the custom PIN lock with device/platform authentication, allowing the device's supported authentication method (such as biometrics or its screen-lock credential) to verify the user. Never ask for or store the device account password in the app; use an appropriate platform authenticator, such as WebAuthn in the browser, and explain platform limitations rather than silently weakening protection.
- Keep MindSpace data structured so it can later be stored per user in a database.
- When changing storage-related code, prefer an approach that can be moved from local browser storage to Firebase Authentication and Firestore without coupling persistence to the UI.
- Do not add Firebase integration until requested.
- On the Home page, pressing Tab should not trigger any page behavior.
- Do not add custom keyboard-navigation indicators that outline or highlight elements to show the current location; these visual cues can be omitted.
- Keep typography consistent within related UI components: peer navigation actions such as Home and Edit should share a font size, while secondary labels and recently opened items should remain smaller. New text added to popups or other UI groups should follow the typography hierarchy of its surrounding component.
- Keep spacing between related elements consistent across screen sizes; do not increase gaps or padding solely to enlarge touch targets.
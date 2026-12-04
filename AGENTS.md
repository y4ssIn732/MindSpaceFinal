# MindSpace project direction

- Keep building and testing the website as a frontend prototype first; a later refactor is acceptable.
- The long-term goal is to turn MindSpace into an app; continue developing the website as a frontend prototype until the app phase begins.
- When app development begins, revisit MindSpace privacy and strengthen its protection, including app-appropriate secure storage and key management.
- Make the website usable across phones, tablets, laptops, and desktops, including different screen sizes and orientations; support touch, mouse, and keyboard input without assuming hover, a large viewport, or a physical keyboard.
- Keep the entire site consistent in design and behavior, including typography, colors, spacing, and shared UI patterns. Preserve intentional visual differences, such as the distinct typography of the PIN dots, even during broader CSS consistency work unless the user specifically asks to change that difference.
- Finish the website's design and core features before integrating a backend.
- Plan for Firebase later: users should be able to create accounts and access their MindSpaces from any device.
- Plan for MindSpace collaboration: users should be able to add and invite members to a MindSpace.
- Keep MindSpace data structured so it can later be stored per user in a database.
- When changing storage-related code, prefer an approach that can be moved from local browser storage to Firebase Authentication and Firestore without coupling persistence to the UI.
- Do not add Firebase integration until requested.
- On the Home page, pressing Tab should not trigger any page behavior.
- Do not add custom keyboard-navigation indicators that outline or highlight elements to show the current location; these visual cues can be omitted.
- In the MindSpace PIN-entry popup, do not highlight the individual input field where the next digit will be entered.
- Keep typography consistent within related UI components: peer navigation actions such as Home and Edit should share a font size, while secondary labels and recently opened items should remain smaller. New text added to popups or other UI groups should follow the typography hierarchy of its surrounding component.
- Keep spacing between related elements consistent across screen sizes; do not increase gaps or padding solely to enlarge touch targets.
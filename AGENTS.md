# MindSpace project direction

- Keep building and testing the website as a frontend prototype first; a later refactor is acceptable.
- Finish the website's design and core features before integrating a backend.
- Plan for Firebase later: users should be able to create accounts and access their MindSpaces from any device.
- Plan for MindSpace collaboration: users should be able to add and invite members to a MindSpace.
- Keep MindSpace data structured so it can later be stored per user in a database.
- When changing storage-related code, prefer an approach that can be moved from local browser storage to Firebase Authentication and Firestore without coupling persistence to the UI.
- Do not add Firebase integration until requested.

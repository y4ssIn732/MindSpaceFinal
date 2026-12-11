# MindSpace

[Open MindSpace](https://y4ssin732.github.io/MindSpaceFinal/)

MindSpace is a browser-first notes prototype. Create MindSpaces, edit and format their text, search and favorite them, and protect individual spaces. Changes are saved locally in the current browser; they are not synced between devices. Clearing browser data can remove saved MindSpaces.

Animations use GSAP from jsDelivr. If it cannot be loaded, transitions are skipped so the site remains usable.

On the home page, MindSpaces are grouped into collapsible Favorites, Private, and Other sections. A private favorite appears only in Favorites, with its private indicator. Section state lasts until the page is reloaded; adding a MindSpace expands Other.

When a MindSpace is open, the logo shows a home icon; select it to return to the overview.

Favorites use a star by default. Choose **Change icon** from a favorite's actions to select another icon; the choice is saved with the MindSpace and included in backups.

MindSpace names that do not fit are truncated with an ellipsis; their full names remain saved.

A disabled **Add friends** button is a design placeholder in the sidebar. It is intended to let users add friends in a future collaboration feature; it does not have any functionality yet.

Use **Backup → Download backup** to save a JSON copy. **Restore backup** replaces the MindSpaces and preferences in this browser after confirmation. Regular MindSpace text is readable in the backup; protected spaces retain their encrypted content. Keep backup files private.

## Linting

Run `npm install` once, then `npm run lint` to check the JavaScript, HTML, and CSS. The individual checks are also available as `npm run lint:js`, `npm run lint:html`, and `npm run lint:css`.

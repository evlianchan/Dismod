# Dismod – Group management dialog UI update

This update replaces the browser-native group management prompts with responsive, theme-aware in-app dialogs.

## Included
- Styled group management action menu (rename, remove member, delete group).
- In-app forms for creating groups, renaming groups, selecting a member to remove, and inviting members.
- Styled confirmation dialogs for destructive actions.
- Dialogs inherit the active Dismod theme through the existing CSS variables and adapt to mobile screens.

## Update
Replace the project files with the contents of this archive. Keep the existing `data` directory so user accounts and chat history are preserved.


## Group picture
The group owner can set or remove a group picture from **إدارة المجموعة**. Images are stored in `data/group_avatars` (PNG/JPG/GIF/WebP, up to 5 MB) and shown in the groups list and the chat header. Existing databases are upgraded automatically (new `avatar_url` column on `chat_groups`).

## Group emojis in private chats
Group emojis can be sent in private chats by users who are members of the group that owns them (the server rejects emoji from groups the sender is not in). Both sides of a private chat can see an emoji that was sent in it, even if the receiver is not in that group.

## Multiple emoji upload
The group owner can now select several emoji images at once (up to 20 per upload, 2 MB each) from **رفع إيموجيات**. They are saved in one request/transaction; the endpoint `POST /api/groups/:id/emojis` accepts repeated `emoji` files with parallel `names` fields and returns `emojis` (the added list) plus the updated `group`.

## Hover reaction toolbar
Hovering a message (or tapping it on touch screens) shows a Discord-style toolbar above it: three quick reactions (🤍 😂 ❤️), an "add reaction" picker, edit (own messages only), reply, and a "more" menu (edit/delete/reply). Works in private chats and groups.

## Login sessions (login required on every visit)
The login token now lives **only in memory** (a JS variable). Nothing is written to `localStorage`/`sessionStorage`, so every time the site is opened, refreshed, or a tab is duplicated, the user must sign in again. The "remember me" option was removed, and any old stored tokens are deleted on load. The login/register fields are cleared on every visit and browser autofill is disabled in the register form.

Server hardening: tokens expire after 12 hours; every request/socket verifies the user still exists; the app shell (`/`, `.html`, `.js`) is sent with `no-store`; and if `JWT_SECRET` is not set, a strong random secret is generated and saved to `data/.jwt_secret` (the old public default secret is gone). Existing tokens are invalidated by this update. Setting `JWT_SECRET` yourself is still recommended.

## Stickers & message time
- Stickers (from the sticker tab) are rendered Discord-style: a 160px image with no frame/zoom. They are recognised by their URL, so stickers already sent display correctly too. Reply previews show `[ملصق]`.
- The sticker picker is a neat 3-column grid of equal tiles.
- Message time appears only next to the author name. For consecutive messages from the same user, the time shows in the avatar column while hovering that message. The duplicate time under each message was removed (the "(معدلة)" tag stays).

## Login stability fix
`boot()` now clears the saved session only when the server rejects it (HTTP 401/404). Any other error (for example while drawing the friends list) no longer logs the user out. Also fixed a bug where the friends list threw an error and caused the logout loop.

## Group settings, leaving a group, and mobile
- The group header now has a back button on mobile (returns to the chats/groups list) and compact icon buttons (invite ＋, settings ⚙).
- **إعدادات المجموعة** is available to every member. Owners get: rename, change/remove picture, **رفع إيموجيات** (moved here, multi-select up to 20), remove member, delete group. Regular members get **مغادرة المجموعة**.
- New endpoint `POST /api/groups/:id/leave` (members only; the owner must delete the group instead).

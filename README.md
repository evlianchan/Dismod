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
The group owner can now select several emoji images at once (any number per upload, no maximum count; 2 MB each) from **رفع إيموجيات**. They are saved in one request/transaction; the endpoint `POST /api/groups/:id/emojis` accepts repeated `emoji` files with parallel `names` fields and returns `emojis` (the added list) plus the updated `group`.

## Hover reaction toolbar
Hovering a message (or tapping it on touch screens) shows a Discord-style toolbar above it: three quick reactions (🤍 😂 ❤️), an "add reaction" picker, edit (own messages only), reply, and a "more" menu (edit/delete/reply). Works in private chats and groups.

## Login sessions (shared-device fix)
The login token is no longer kept permanently by default. It lives in `sessionStorage` (cleared when the tab/browser closes). The login form has a **تذكرني على هذا الجهاز** checkbox that opts in to the old 30‑day persistent login. Old persistent tokens are ignored (everyone logs in once after this update). All `/api` responses are sent with `Cache-Control: no-store` and `Vary: Authorization`.

**Important:** set a strong `JWT_SECRET` environment variable before deploying. The built‑in default is public in the source code, so anyone could forge a login token with it.

## Stickers & message time
- Stickers (from the sticker tab) are rendered Discord-style: a 160px image with no frame/zoom. They are recognised by their URL, so stickers already sent display correctly too. Reply previews show `[ملصق]`.
- The sticker picker is a neat 3-column grid of equal tiles.
- Message time appears only next to the author name. For consecutive messages from the same user, the time shows in the avatar column while hovering that message. The duplicate time under each message was removed (the "(معدلة)" tag stays).

## Login stability fix
`boot()` now clears the saved session only when the server rejects it (HTTP 401/404). Any other error (for example while drawing the friends list) no longer logs the user out. Also fixed a bug where the friends list threw an error and caused the logout loop.

## Group settings, leaving a group, and mobile
- The group header now has a back button on mobile (returns to the chats/groups list) and compact icon buttons (invite ＋, settings ⚙).
- **إعدادات المجموعة** is available to every member. Owners get: rename, change/remove picture, **رفع إيموجيات** (moved here, multi-select any number), remove member, delete group. Regular members get **مغادرة المجموعة**.
- New endpoint `POST /api/groups/:id/leave` (members only; the owner must delete the group instead).

## Hidden site stickers & emojis manager (Ctrl + .)
There is no visible button. A site admin presses **Ctrl + .** (⌘ + . on Mac) to open/close a panel that edits the **site's** stickers and standard emojis. Group emojis are never touched by it.
- Stickers: upload several images (PNG/JPG/GIF/WebP, 5 MB each, no maximum count) or paste a direct image URL; rename; delete.
- Emojis: upload image emojis (2 MB each, no maximum count, sent as `<:name:/site-emojis/file>` tokens), or paste text emojis (e.g. `😎🔥✨`); rename image emojis; delete.
- Changes apply to every connected user instantly (socket event `site-assets-updated`).
- Admin = usernames in the `SITE_ADMINS` environment variable (comma-separated). If unset, the **first registered account** is the admin. The server enforces this on every `/api/admin/*` call; non-admins pressing the shortcut see nothing.
- On first start the existing hard-coded stickers/emojis are copied into the database (`site_stickers`, `site_emojis`); files live in `data/site_stickers` and `data/site_emojis`.

## Emoji preview inside the message box
The message box (private chats and groups) is now a rich editable field: custom/site/group emojis appear as real images while typing, before sending. The text sent to the server is unchanged (`<:name:url>`), so no server changes are needed. Pasted text is inserted as plain text, and Backspace removes an emoji image as one character.


## Mobile long-press reactions & profile on avatar click
- On touch devices the reaction toolbar appears only after **long-pressing** a message (private chats and groups). A single tap anywhere else hides it; a plain tap on a message no longer opens it, and hover styles no longer "stick" on touch screens. The full menu is still available via the ⋯ button.
- Tapping any user's avatar in a private chat or a group opens their profile card (the private chat header avatar too). Group member payloads now include bio, banner and status so the card is complete. Your own avatar opens your card with an edit button.


## Name color & font
In **Profile settings** each user can pick any color for their display name (native color picker, with a reset button) and one of 5 fonts (Cairo, Amiri, Lalezar, Aref Ruqaa, Reem Kufi) or keep the default, with a live preview. The style is shown on the name in messages (private chats and groups), the friends list, the chat header, the profile card and the account menu, and updates live for everyone when changed.
- Stored in two new `users` columns (`name_color` as `#rrggbb`, `name_font` as a whitelisted key); existing databases are upgraded automatically.
- The server validates both values; anything invalid falls back to the default.
- The fonts are loaded from Google Fonts (internet required); the name falls back to the normal font if they can't load.

## Copy message button
Every message (private chats and groups) now has a **📋 نسخ الرسالة** button in the hover/long-press toolbar and in the ⋯ / right-click menu. It copies the message text to the clipboard (custom emojis become `:name:`; stickers/attachment-only messages copy their link) and shows a small confirmation toast. Falls back to `execCommand('copy')` when the Clipboard API is unavailable (e.g. plain HTTP).

## Avatar decorations (frames)
Discord-style animated frames around the profile picture. Choose one in **إعدادات الملف الشخصي → إطار الصورة الشخصية** (live preview, "بدون إطار" to remove). The frame is stored in `users.avatar_decoration` (column added automatically on start) and is shown everywhere the avatar appears: friends list, chat header, messages, groups, profile card and settings. Images live in `public/decorations/<id>.png` (animated PNG, 288×288, drawn at 112% of the avatar size, centered (change `--deco-scale` in `style.css`)). Frames are now managed from the hidden admin panel (see below) — no code edits needed.

### Managing frames from the hidden panel (Ctrl + .)
The admin panel has a third tab, **⭕ إطارات الصور**:
- **Add:** *رفع إطارات* — select one or several images (animated PNG / GIF / WebP, up to 8 MB each, up to 20 per upload; 288×288 with a transparent center is recommended). The file name becomes the frame's name.
- **Rename:** edit the name under a frame and press Enter (shown in **إعدادات الملف الشخصي → إطار الصورة الشخصية**).
- **Delete:** 🗑 then confirm. Anyone using that frame is switched back to "no frame". Uploaded files are removed from disk.
- Changes apply instantly to every connected user (`site-assets-updated`). The 7 built-in frames are copied into the DB once (table `site_decorations`) and can be renamed/deleted like the rest; they don't come back after a restart.
- Uploaded files live in `data/site_decorations` (served from `/site-decorations/…`). API: `POST /api/admin/decorations` (`files` + optional parallel `names`), `PATCH`/`DELETE /api/admin/decorations/:id`; `GET /api/site-assets` now also returns `decorations`.

## Profile settings: frame picker & profile theme
- **Frame picker:** in *إعدادات الملف الشخصي* a round frame button sits to the right of the avatar. It shows the currently selected frame; clicking it opens a popup with every frame on the site (plus "بدون إطار"). Pick one, then save.
- **Profile theme:** choose any two colors (or a ready-made pair); they become a gradient background on your profile card (friend-profile modal) and on your profile dropdown. Text switches between white/dark automatically depending on how light the gradient is. "إزالة الثيم" removes it.
- Stored in `users.theme_color1` / `users.theme_color2` (`#rrggbb`, both or none; added automatically on startup). `POST /api/profile` accepts `themeColor1` + `themeColor2`.

## Favorites (GIFs / emojis / stickers)
Per-user favorites, stored on the server (`user_favorites` table) so they follow the account across devices.
- **GIFs:** a **⭐ المفضلة** chip is the first button in the GIF picker. It lists your saved GIFs in the same picker. Add/remove with the ☆/★ button on a GIF (hover on desktop, always visible on touch), right-click, or long-press.
- **Emojis & stickers:** favoriting one moves it to the front of its list under a **⭐ المفضلة** heading (newest favorite first; the rest follow under **الكل**). Toggle with the hover star (emojis: small star on hover; stickers: star button), right-click, or long-press. Search still works; favorites keep their priority in the results.
- Limit: 300 per type. API: `GET /api/favorites`, `PUT /api/favorites/:kind` (`kind` = `gifs|emojis|stickers`, body `{key, data?}`; for `gifs`, `data` = `{url, preview, width, height, title}`), `DELETE /api/favorites/:kind?key=…`.
- Emoji/sticker favorites are stored as keys (the emoji character / its token, or the sticker URL) and matched against what is currently in the picker, so a removed site sticker simply stops showing.

## Emoji & sticker search
The emoji picker has a search box under the tabs. It filters the active tab (emojis, group emojis, or stickers) by name; default text emojis are searchable by Arabic/English keywords (e.g. `ضحك`, `heart`). Arabic diacritics and alef/ya/ta-marbuta variants are ignored. **Enter** picks the first result, **Esc** clears the text (then closes the picker). Keywords live in `EMOJI_KEYWORDS` at the end of `public/app.js`; add a line there for any new text emoji.

## Group stickers
The group owner (only) can add stickers to a group. They appear in the **same sticker list** as the site stickers, right after them, under a heading with the group's name.
- Add: **إعدادات المجموعة → رفع ملصقات**, or the **＋ إضافة** button in the sticker list while inside your own group (PNG/JPG/GIF/WebP, 5 MB each, no maximum count per upload or per group).
- Remove: owner only — the **×** on a sticker (hover, always visible on touch).
- Inside a group chat the list shows that group's stickers; inside a private chat it shows the stickers of every group you belong to (same rule as group emojis).
- Files live in `data/group_stickers` (served from `/group-stickers/<uuid>.<ext>`); sent as the image URL in the message body, so they render like any sticker. The server only lets a user send a group sticker if they are a member of that group (private chats, group chats and edits). Deleting the group deletes its sticker files.
- API: `POST /api/groups/:id/stickers` (`sticker` files + parallel `names`), `DELETE /api/groups/:id/stickers/:stickerId`; the group payload now includes `stickers`.

## Sessions & security (important)
- **Login is required every time the site is opened.** The token lives only in page memory (never in `localStorage`/`sessionStorage`); a refresh, a new tab, or coming back via the browser's back button asks for login again. The "remember me" option was removed, and any old stored token is wiped on load.
- **Tokens are bound to the exact account.** They now carry the account's creation time and the server checks it against the database on every request and socket connection. A token issued before a database reset / re-deploy (where user ids get reused) can no longer open someone else's account — this was the likely cause of people landing in accounts that weren't theirs. All tokens issued by earlier versions are rejected once, so everyone logs in again after updating.
- Tokens expire after 1 day (was 30).
- If `JWT_SECRET` is not set, a random secret is generated and saved in `data/.jwt_secret` (before, a well-known default secret was used, which allowed forging tokens). Setting `JWT_SECRET` in the environment is still recommended; keep `data/` persistent on your host.

## Profile card, badges, mutual friends & themes
- **Profile card** redesigned (banner + overlapping avatar, badges next to the handle, message / copy buttons, bio, *Member since* / *Friends since*). On phones it opens as a bottom sheet. If the user has a profile theme (two colours) the whole card uses that gradient.
- **Badges**: each user picks up to 6 from **إعدادات الملف الشخصي → الشارات**. Stored in the new `users.badges` column (comma-separated keys; the column is added automatically). The allowed keys are validated server-side (`BADGE_KEYS` in `server.js`); icons/labels live in `BADGES` in `public/app.js`. To add a badge, add the key in both places.
- **Mutual friends**: new endpoint `GET /api/users/:id/profile`. A user who is your friend shows `friendsSince` and `mutualFriends` — only people who are friends with **both** of you (never their full friend list). Non-friends get no friend data. Click a mutual friend to open their profile.
- **Site themes**: one light theme (`light`) and 7 dark ones (`midnight`, `graphite`, `amethyst`, `rose`, `emerald`, `ember`, `amoled`). `public/theme-init.js` applies the saved theme before first paint and sets `data-theme` + `data-mode`. Old saved themes migrate automatically (`dark` → `midnight`, other old colours → `light`).
- General polish: focus rings, themed scrollbars, modal animations, safe-area support, 16px inputs on touch devices (no iOS zoom), bigger touch targets.

### Bulk upload of emojis & stickers (no count limit)
There is no maximum number of emojis/stickers per upload or per group (site admin panel and group settings). Only the per-file size limits remain (emoji 2 MB, sticker 5 MB). The client automatically splits large selections into requests of 20 files each (a technical batch size, not a limit) and shows progress; if a batch fails, already-uploaded items are kept and the error says how many succeeded. Avatar decorations (إطارات الصور) keep their original 20-per-upload limit.

### Favorites for group emojis
Group emojis can now be favorited from the group emoji tab of the picker: hover and click the ☆ (always visible on touch), or right-click / long-press. Favorites move to the top under **⭐ المفضلة** and are stored per user in the existing `user_favorites` table with `kind = emojis` and the emoji token (`<:name:/api/groups/GID/emojis/EID>`) as key, so no server or schema change was needed.

### Avatar decoration groups (filters)
In the hidden admin panel (Ctrl + .) → **إطارات الصور** tab:
- A chip bar filters the list by group (Animals / Anime / Nature …), with counts, a **＋ مجموعة جديدة** button to create a group and an × on each group to delete it (its frames are kept, just ungrouped).
- **Right-click** a frame to get buttons named after the groups; click one to put the frame in it (✓ marks the current group, "إزالة من المجموعة" removes it). The menu also has a field to create a new group and assign the frame to it in one step.
- Each frame belongs to at most one group. In the avatar-frame picker shown to users, a matching filter bar appears (الكل / each non-empty group / أخرى) as soon as at least one group has a frame.

API (admin only): `POST /api/admin/deco-categories` `{name, decorationId?}`, `DELETE /api/admin/deco-categories/:id`, `PUT /api/admin/decorations/:id/category` `{categoryId|null}`. Storage: table `deco_categories` + column `site_decorations.category_id` (created automatically on startup; existing data is untouched).



## Shop & coins (المتجر والعملات)
- **Shop page:** a 🛍️ button next to the add-friend (＋) button opens the shop page (a back button returns to the chats). A coin balance pill (🪙) is also shown in the top bar and opens the shop. Users buy avatar frames with coins, then press **تجهيز الإطار** to wear one (or remove it). Bought frames also appear in the profile frame picker.
- **Earning coins:** every message sent (private chat, group, GIF) counts. Default: **every 5 messages = 2 coins**. The balance and the progress bar update live and a small "+2" toast appears when coins are earned. Coin image: `public/coin.png`.
- **Hidden shop manager (Ctrl + M, ⌘ + M on Mac):** site admins only (same rule as Ctrl + .). Nothing happens for other users.
  - **ربح العملات من الرسائل:** change "every N messages = M coins" (N ≥ 1, M ≥ 0). Applies immediately to everyone; players' current progress is kept.
  - **Add a frame:** name + price + image (PNG / GIF / WebP, up to 8 MB). Appears instantly in every user's shop.
  - **Edit** a frame's name or price in place (Enter / click away), or **delete** it (two clicks). Deleting removes the frame from everyone who wore it and clears its purchases (no refund).
- **Data:** `users.coins` + `users.coin_progress` (columns added automatically), tables `shop_items` and `shop_purchases`, settings in `site_meta` (`coin_msgs_per_reward`, `coin_reward`), frame files in `data/shop_frames` (served from `/shop-frames/…`). Shop frames are locked frames (`site_decorations.shop_only = 1`): the server only lets a user wear one after buying it. Coins are never included in the public user payload.
- **API:** `GET /api/shop`, `POST /api/shop/:id/buy`, `POST /api/shop/:id/equip` (`{equip:false}` to remove); admin: `GET/POST /api/admin/shop`, `PATCH/DELETE /api/admin/shop/:id`, `PUT /api/admin/coin-settings` `{msgsPerReward, reward}`. Purchases are atomic and can never make the balance negative. Socket events: `coins-updated`, `shop-updated`.

### Tasks with coin rewards (مهام بجائزة عملات)
In the achievements tab of the hidden admin menu (Ctrl + .) a task now has a **🪙 coin reward** field. A task's reward can be coins only, a frame only, or both (the frame image is optional when coins are set). Users claim the coins from the 🏆 achievements window and the balance updates live. Delete a task with the 🗑 button (two clicks); users who already claimed keep their coins. Stored in `achievements.reward_coins` (column added automatically).

## Send cooldown (مهلة الإرسال)
Messages have a **0.7 s cooldown** per user (private chats, groups and GIFs). Enforced on the server (`sendCooldown` middleware → HTTP 429) and on the client (`sendAllowed()`, which silently ignores a too-fast send and keeps the text in the box). Change `SEND_COOLDOWN_MS` in both `server.js` and `public/app.js`.


## حفظ البيانات الدائم (الحسابات والدردشات) — مهم
كل الحسابات والرسائل والتعديلات والصور تُحفظ في مجلد البيانات (`data/` افتراضياً): قاعدة `chat.sqlite` + مجلدات الملفات المرفوعة. تحديث الكود لا يمسّها طالما **لا تستبدل مجلد `data`**.
- **اضبط `DATA_DIR`** على مسار دائم خارج مجلد المشروع (مثلاً `/var/dismod-data`، أو القرص الدائم/Volume في خدمة الاستضافة). هكذا لا يمكن أن يُمحى بتحديث الكود. على الاستضافات ذات القرص المؤقت (Render/Railway/Heroku…) بدون Volume ستضيع البيانات عند كل نشر.
- **اضبط `BACKUP_DIR`** على مكان مختلف عن `DATA_DIR` إن أمكن. افتراضياً `data/backups`.
- نسخة احتياطية متسقة من القاعدة تُؤخذ عند التشغيل، كل `BACKUP_INTERVAL_MIN` دقيقة (افتراضي 60)، وعند الإغلاق؛ يُحتفظ بآخر `BACKUP_KEEP` نسخة (افتراضي 48).
- إذا اختفى `chat.sqlite` وتوجد نسخ في `BACKUP_DIR`، تُسترجع آخر نسخة تلقائياً عند التشغيل.
- الإغلاق (SIGINT/SIGTERM) يدمج ملف WAL ويغلق القاعدة بأمان.
- نسخ الملفات المرفوعة (`uploads`, `avatars`…) ليس تلقائياً؛ انسخ `DATA_DIR` كاملاً دورياً.
- ثبّت `JWT_SECRET` في متغيرات البيئة كي لا يُطلب من الجميع تسجيل الدخول بعد فقدان الملف `.jwt_secret`.
- أُضيف `.gitignore` حتى لا تُرفع البيانات إلى GitHub ولا تُستبدل عند السحب.

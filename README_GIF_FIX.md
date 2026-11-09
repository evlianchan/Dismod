# GIF sending fix

GIF picker selections are now downloaded and stored by the server as actual `.gif` attachments rather than posted as URL text. The normal message attachment renderer displays them as animated images in both DMs and groups.

- Added authenticated `/api/gifs/send-group/:id` and `/api/gifs/send-dm/:friendId` endpoints.
- Only HTTPS URLs from Giphy, Klipy, and nekos.best domains are accepted.
- The server verifies `image/gif`, validates the GIF signature, and enforces a 20 MB limit.
- GIF files are stored under the existing uploads directory and linked through the existing attachment tables.


## Group chat display

Single GIF attachments and direct GIF image links in group chats now render as a single 320px-wide preview, preserve the GIF's aspect ratio without cropping, and remain animated. This mirrors the private-chat preview sizing.

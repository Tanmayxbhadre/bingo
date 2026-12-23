# WebSocket API Specification — Bingo.io

This document specifies the Socket.IO event protocol connecting the React client and the Node.js game server.

---

## 📤 Client ➔ Server Events

### Room Management

| Event | Payload | Response Callback | Description |
|---|---|---|---|
| `create_room` | `{ sessionToken, name, avatar, color, options: { turnDurationSec, maxPlayers, isPublic } }` | `{ success: boolean, roomCode, state, resumeKey }` | Creates a new private or public room. |
| `join_room` | `{ roomCode, sessionToken, name, avatar, color, resumeKey?, requireLobby? }` | `{ success: boolean, roomCode, state, resumeKey }` | Joins or reconnects to an existing room. |
| `create_bot_game` | `{ sessionToken, name, avatar, color }` | `{ success: boolean, roomCode, state, resumeKey }` | Instantly spawns a solo room vs AI Bot. |
| `add_bot` | `{}` | `{ success: boolean }` | Host adds an AI bot to fill an empty lobby slot. |
| `game_start` | `{}` | `{ success: boolean }` | Host starts the match. |
| `list_public_rooms` | `{}` | `{ success: boolean, rooms: RoomSummary[] }` | Queries currently open public lobbies. |
| `leave_room` | `{}` | None | Disconnects player from the room. |

**Reconnect privacy:** `sessionToken` is the public player ID; it is not an authentication credential. A room create/join acknowledgement returns a private server-issued `resumeKey`. Keep it in the tab’s session storage and send it only to resume that same room/player. It never appears in public room state. A successful resume revokes the old socket binding. `roundId` changes for each match. When upgrading an existing running game from older builds, refresh both clients; active rooms are in memory.

### Gameplay

| Event | Payload | Response Callback | Description |
|---|---|---|---|
| `call_number` | `{ number: 1..25 }` | `{ success: boolean, ... }` | Active player calls a number on their turn. |
| `mark_number` | `{ number: 1..25 }` | `{ success: boolean, ... }` | Player stamps an opponent's called number. |
| `game_pause` | `{}` | `{ success: boolean }` | Host pauses turn countdown. |
| `game_resume` | `{}` | `{ success: boolean }` | Host resumes paused turn countdown. |
| `play_again` | `{}` | `{ success: boolean }` | Resets card grids for a new match. |

### Social & Chat

| Event | Payload | Response Callback | Description |
|---|---|---|---|
| `update_profile` | `{ name, avatar, color }` | `{ success: boolean }` | Updates player display name, avatar ID, and theme color. |
| `chat_message` | `{ text: string }` | `{ success: boolean }` | Sends sanitized message to room chat. |
| `reaction_emoji` | `{ emoji: string }` | None | Spawns floating reaction bubble. |

---

## 📥 Server ➔ Client Broadcasts

| Event | Payload | Description |
|---|---|---|
| `room_updated` | `RoomState` | Full authoritative public room state broadcast on changes. |
| `game_start` | `{ roomCode }` | Fired when cards are scrambled and round begins. |
| `turn_tick` | `{ timeRemaining: number }` | Fired every second with countdown timer. |
| `number_called` | `{ number, callerName, nextTurnSessionToken }` | Fired when a valid number is called. |
| `cell_marked` | `{ number, sessionToken, playerName, completedCount }` | Fired when a player marks a called number. |
| `game_over` | `{ winner: PlayerSummary }` | Fired when the first player completes 5 lines. |
| `chat_message` | `ChatMessage` | Broadcasts new chat message to all room players. |
| `reaction_emoji` | `{ id, emoji, senderName, senderColor, xPos }` | Broadcasts floating emoji to all room clients. |
| `player_joined` | `{ sessionToken, name, avatar }` | Announcement when a new player connects. |
| `player_reconnected` | `{ sessionToken, name }` | Fired when a disconnected player restores socket. |

## Validation and lifecycle

- Event payloads are objects; optional acknowledgements must be functions. Invalid payloads return `success: false` without changing room membership.
- Player names are strings up to 64 input characters (displayed at most 16); avatars use IDs from the shared avatar catalogue and colours are six-digit hex values. Room-option numbers must be numeric, and `isPublic` must be a boolean.
- Inbound Socket.IO packets are limited to 16 KiB. Chat inputs accept at most 2,000 characters, store at most 150, and retain the existing 500 ms chat cooldown. Reactions accept nonempty strings up to 16 UTF-16 units, with a 250 ms burst guard per socket. Gameplay calls/marks are not rate-throttled.
- A socket cannot change player identity inside its current room. Leave explicitly first. Taking over with the correct private resume key revokes the old socket; later disconnects from that socket cannot affect the resumed player.
- Disconnects have a 45-second reconnect grace period. Fallback cleanup measures five minutes without online humans, not time since room creation; bots do not keep abandoned rooms alive. Rooms are in-memory and do not survive server restarts.
- Temporary `/room/:roomCode` pages have `X-Robots-Tag: noindex`, while social preview crawlers can still read their OpenGraph metadata. No room URL contains a resume key.

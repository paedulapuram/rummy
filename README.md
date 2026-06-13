# Rummy Friends — Full Stack Web App

A realtime 2–4 player Rummy game built with:

- Frontend: React + Vite + Socket.IO Client
- Backend: Node.js + Express + Socket.IO
- Deployment: Netlify frontend + Render backend

## Features

- Create or join private room with room code
- Supports 2, 3, or 4 players
- 13-card distribution from two decks with printed jokers
- Wild joker rank selection
- Turn-based gameplay
- Draw from stock pile
- Pick from discard pile
- Discard selected card
- Recycle discard pile when stock is empty
- Declare/finish game
- Rummy validation basics:
  - Uses all cards exactly once
  - At least one pure sequence
  - At least two sequences total
  - Valid sets
  - Printed jokers and wild jokers
- Winner and points scoring
- Responsive UI for desktop and mobile

> Note: This is a strong educational/friends-play version. For real-money/cash gaming, add legal compliance, KYC, anti-fraud, responsible gaming, secure auth, payments, and jurisdiction checks.

---

## Project Structure

```text
rummy-fullstack/
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   └── styles.css
│   ├── index.html
│   ├── netlify.toml
│   ├── package.json
│   └── .env.example
├── server/
│   ├── src/
│   │   ├── index.js
│   │   └── rummyLogic.js
│   ├── package.json
│   └── .env.example
└── README.md
```

---

## Run Locally

### 1. Install Node.js

Install Node.js 18 or higher from nodejs.org.

Check:

```bash
node -v
npm -v
```

### 2. Start Backend

```bash
cd server
npm install
npm run dev
```

Backend runs at:

```text
http://localhost:4000
```

### 3. Start Frontend

Open a second terminal:

```bash
cd client
npm install
npm run dev
```

Frontend runs at:

```text
http://localhost:5173
```

---

## Deploy Backend on Render

1. Push this project to GitHub.
2. Go to Render.
3. Create **New Web Service**.
4. Connect your GitHub repo.
5. Use these settings:

```text
Root Directory: server
Build Command: npm install
Start Command: npm start
```

6. Add environment variable:

```text
CLIENT_URL=https://your-netlify-site.netlify.app
```

7. Deploy and copy the Render URL, for example:

```text
https://rummy-server.onrender.com
```

---

## Deploy Frontend on Netlify

1. Go to Netlify.
2. Add new site from GitHub.
3. Use these settings:

```text
Base directory: client
Build command: npm run build
Publish directory: client/dist
```

4. Add environment variable:

```text
VITE_SERVER_URL=https://your-render-backend-url.onrender.com
```

5. Deploy.

---

## GitHub Upload Commands

From the `rummy-fullstack` folder:

```bash
git init
git add .
git commit -m "Initial full-stack rummy game"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/rummy-fullstack.git
git push -u origin main
```

Replace `YOUR_USERNAME` with your GitHub username.

---

## How to Play

1. Player 1 creates a room.
2. Share the room code with friends.
3. Other players join using the room code.
4. Host clicks **Start Game**.
5. On your turn:
   - Draw from stock, or pick the top discard.
   - Then discard one card.
6. To finish:
   - Arrange all cards into groups.
   - Click **Declare Rummy**.
   - App validates declaration and shows winner/scoring.

---

## Important Game Rules Implemented

### Valid Pure Sequence

Same suit, consecutive ranks, no joker.

Example:

```text
5♥ 6♥ 7♥
```

### Valid Impure Sequence

Same suit, consecutive ranks, joker can fill missing card.

Example:

```text
5♣ Joker 7♣
```

### Valid Set

Same rank, different suits, jokers allowed.

Example:

```text
9♠ 9♥ 9♦
```

### Declaration

The app checks:

```text
1 pure sequence required
2 total sequences required
All cards must be grouped
Invalid cards score against player
```

---

## Future Enhancements

- Email/password login
- MongoDB game history
- Rejoin with same player identity after refresh
- Drag-and-drop card grouping
- Chat inside room
- Spectator mode
- Tournament tables
- Full points pool/deals Rummy modes
- Admin dashboard

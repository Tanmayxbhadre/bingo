import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { roomManager } from './services/RoomManager.js';
import { setupSocketHandlers } from './socket/socketHandler.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 4000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// Middleware
app.use(
  cors({
    origin: '*', // Allow all origins for dev / Render deployment simplicity
    methods: ['GET', 'POST'],
  })
);
app.use(express.json());

// Standard security & frame embedding headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Health check endpoint used by Render uptime monitors and tests
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    game: 'Bingo.io',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Setup Socket.IO
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
  maxHttpBufferSize: 16 * 1024, // Gameplay payloads are tiny; reject oversized inbound packets.
  pingInterval: 25000,
  pingTimeout: 30000, // 30s so background browser tabs never get dropped
});

setupSocketHandlers(io);
const cleanupTimer = setInterval(() => roomManager.cleanupEmptyRooms(), 60000);
cleanupTimer.unref();
server.on('close', () => clearInterval(cleanupTimer));

// In production, serve the built client if dist exists with optimized caching headers
const clientDistPath = path.resolve(__dirname, '../../client/dist');
const clientAssetsPath = path.join(clientDistPath, 'assets');

// Defensive: alias nested route assets (e.g. /room/assets/*) to client assets
app.use('/room/assets', express.static(clientAssetsPath, {
  maxAge: '1y',
  immutable: true,
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  },
}));

app.use(
  express.static(clientDistPath, {
    maxAge: '1h',
    setHeaders: (res, filePath) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        // Vite hashed asset bundles are immutable
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
        // HTML files revalidate to ensure new deployments load immediately
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      }
    },
  })
);

// Dynamic OpenGraph previews for shared room links (/room/:roomCode)
app.get('/room/:roomCode', (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex');
  const roomCode = (req.params.roomCode || '').toUpperCase().trim();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) return next();
  const indexPath = path.join(clientDistPath, 'index.html');

  if (fs.existsSync(indexPath)) {
    try {
      let html = fs.readFileSync(indexPath, 'utf8');
      const dynamicTitle = `🎮 Join Bingo Room #${roomCode} on Bingo.io!`;
      const dynamicDesc = `I'm waiting in room #${roomCode}! Tap here to join my live 5x5 Bingo match. No app install needed!`;

      html = html
        .replace(/<title>.*?<\/title>/, `<title>${dynamicTitle}</title>`)
        .replace(/<meta property="og:title" content=".*?" \/>/, `<meta property="og:title" content="${dynamicTitle}" />`)
        .replace(/<meta property="og:description" content=".*?" \/>/, `<meta property="og:description" content="${dynamicDesc}" />`)
        .replace(/<meta name="twitter:title" content=".*?" \/>/, `<meta name="twitter:title" content="${dynamicTitle}" />`)
        .replace(/<meta name="twitter:description" content=".*?" \/>/, `<meta name="twitter:description" content="${dynamicDesc}" />`);

      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      return res.status(200).send(html);
    } catch (e) {
      return next();
    }
  }
  next();
});

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/health') || req.path.startsWith('/socket.io')) {
    return next();
  }
  res.sendFile(path.join(clientDistPath, 'index.html'), (err) => {
    if (err) {
      // If client not built yet, return informative dev status
      res.status(200).send('Bingo.io Server is running! Connect client at ' + CLIENT_URL);
    }
  });
});

server.listen(PORT, () => {
  console.log(`🎯 Bingo.io server listening on port ${PORT}`);
  console.log(`🌐 Health check at http://localhost:${PORT}/health`);
});

export { app, server, io };


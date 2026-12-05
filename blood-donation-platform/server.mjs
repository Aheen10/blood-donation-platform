// Custom server: runs Next.js and Socket.io in one process.
//   npm run dev      -> http://localhost:3000 (development)
//   npm start        -> production (used on Render)
// If this server is not used (for example on Vercel), the app still works: the browser falls back to polling.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import next from "next";
import { Server } from "socket.io";

const require = createRequire(import.meta.url);
const { getToken } = require("next-auth/jwt");

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT || 3000);

const app = next({ dev, hostname: "localhost", port });
const handle = app.getRequestHandler();
await app.prepare(); // also loads the .env files

const httpServer = createServer((req, res) => handle(req, res));

// The browser connects from the same address as the website, so no CORS is needed.
const io = new Server(httpServer, { path: "/socket.io" });

function parseCookies(header = "") {
  const out = {};
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const name = part.slice(0, i).trim();
    try {
      out[name] = decodeURIComponent(part.slice(i + 1).trim());
    } catch {
      out[name] = part.slice(i + 1).trim();
    }
  }
  return out;
}

// Only logged-in users may connect. The user is read from the same login cookie NextAuth uses.
io.use(async (socket, nextFn) => {
  try {
    const headers = socket.handshake.headers;
    const token = await getToken({
      req: { headers, cookies: parseCookies(headers.cookie) },
      secret: process.env.NEXTAUTH_SECRET,
    });
    if (!token?.id) return nextFn(new Error("unauthorized"));
    socket.data.userId = String(token.id);
    nextFn();
  } catch {
    nextFn(new Error("unauthorized"));
  }
});

io.on("connection", (socket) => {
  // One private room per user. The server sends small "something changed" signals only;
  // the browser then loads the real data through the normal, permission-checked API.
  socket.join(`user:${socket.data.userId}`);
});

// API routes and server code use this to send signals (see src/lib/realtime.ts)
globalThis.__io = io;

httpServer.listen(port, () => {
  console.log(`> BloodConnect ready on http://localhost:${port} (${dev ? "development" : "production"}, Socket.io on)`);
});

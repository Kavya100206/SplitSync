import http from 'http';
import { env } from './env';
import { createApp } from './app';
import { attachSockets } from './sockets';

const app = createApp();
const server = http.createServer(app);

// Socket.IO shares the same HTTP server; handlers + JWT handshake live in sockets/index.ts.
attachSockets(server);

server.listen(env.PORT, () => {
  console.log(`SplitSync backend listening on http://localhost:${env.PORT}`);
});

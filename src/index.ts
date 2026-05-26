import 'dotenv/config';
import express from 'express';
import {createServer} from 'http';
import {Server} from 'socket.io';
import cors from 'cors';
import {config} from './config';
import {setupSocket} from './socket';
import authRouter from './routes/auth';
import conversationsRouter from './routes/conversations';
import messagesRouter from './routes/messages';
import {redis} from './db/redis';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {origin: '*', methods: ['GET', 'POST']},
  pingTimeout: 30000,
  pingInterval: 25000,
});

app.use(cors());
app.use(express.json());

app.get('/health', (_req, res) => res.json({ok: true}));
app.use('/auth', authRouter);
app.use('/conversations', conversationsRouter);
app.use('/messages', messagesRouter);

async function main() {
  await redis.connect();
  await setupSocket(io);
  httpServer.listen(config.port, () => {
    console.log(`Server listening on port ${config.port}`);
  });
}

main().catch(err => {
  console.error('Startup error:', err);
  process.exit(1);
});

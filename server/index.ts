import 'dotenv/config';
import express from 'express';
import { createServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import connectDB from './config/db';
import { readConfig } from './config/security.mjs';
import { setIO } from './lib/socket';
import userRoutes from './routes/userRoutes';
import authRoutes from './routes/authRoutes';
import matchRoutes from './routes/matchRoutes';
import verificationRoutes from './routes/verificationRoutes';
import premiumRoutes from './routes/premiumRoutes';

const config = readConfig();
const app = express();
app.disable('x-powered-by');
const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, { cors: { origin: config.clientOrigin, methods: ['GET','POST'] }, maxHttpBufferSize: 16384 });
// Fail closed until Stage 5 integrates participant checks, block status, token expiry and abuse controls.
io.use((_socket, next) => next(new Error('Realtime messaging is not available')));
setIO(io);
app.use(helmet());
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: '64kb' }));
// Temporary single-process limiter; do not enable public traffic until shared edge rate limits are configured.
const requests = new Map<string, { count: number; until: number }>();
app.use('/api', (req, res, next) => {
  const now = Date.now();
  const key = req.ip || 'unknown';
  if (requests.size >= 10000 && !requests.has(key)) return res.status(503).json({ message: 'Try again later' });
  const bucket = requests.get(key);
  const current = !bucket || bucket.until <= now ? {count: 0, until: now + 60000} : bucket;
  current.count++;
  requests.set(key, current);
  if (current.count > 30) return res.status(429).json({ message: 'Too many requests' });
  next();
});
const sweep = setInterval(() => { const now = Date.now(); for (const [k,v] of requests) if (v.until <= now) requests.delete(k); }, 60000);
sweep.unref();
app.get('/health/live', (_req,res) => res.json({ status: 'ok' }));
app.get('/health/ready', (_req,res) => { const ready = mongoose.connection.readyState === 1; res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'not_ready' }); });
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/matches', matchRoutes);
// REST messaging is disabled during migration; its participant checks are hardened for later integration.
app.use('/api/messages', (_req,res) => res.status(503).json({ message: 'Messaging is not yet available' }));
app.use('/api/verify', verificationRoutes);
app.use('/api/premium', premiumRoutes);
app.use((_req,res) => res.status(404).json({ message: 'Not found' }));
app.use((err: any, _req: any, res: any, _next: any) => { const status = err?.type === 'entity.too.large' ? 413 : err?.type === 'entity.parse.failed' ? 400 : 500; res.status(status).json({ message: 'Request failed' }); });
async function start() {
  await connectDB();
  httpServer.listen(config.port, config.production ? '0.0.0.0' : '127.0.0.1', () => console.log('Virgins API listening'));
}
start().catch(() => { console.error('API startup failed; check configuration and database connectivity'); process.exit(1); });
export { io };

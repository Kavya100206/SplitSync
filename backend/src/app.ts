import express, { type Express } from 'express';
import cors from 'cors';
import { env } from './env';
import authRouter from './routes/auth';
import groupsRouter from './routes/groups';
import invitesRouter from './routes/invites';
import expensesRouter from './routes/expenses';
import settlementsRouter from './routes/settlements';
import messagesRouter from './routes/messages';
import { errorHandler } from './middleware/errorHandler';

export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: env.CLIENT_ORIGIN }));
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/groups', groupsRouter);
  app.use('/api/invites', invitesRouter);
  // Expense, settlement, and message routes declare their full path prefixes internally
  // (e.g. `/groups/:id/expenses`, `/expenses/:id`, `/expenses/:id/messages`).
  app.use('/api', expensesRouter);
  app.use('/api', settlementsRouter);
  app.use('/api', messagesRouter);

  app.use(errorHandler);

  return app;
}

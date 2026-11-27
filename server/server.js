require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const connectDB = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const budgetRoutes = require('./routes/budgetRoutes');
const recurringRoutes = require('./routes/recurringRoutes');
const { processDueRecurringTransactions } = require('./utils/processRecurringTransactions');

const app = express();
const trustProxyHopsValue = process.env.TRUST_PROXY_HOPS;
let trustProxyHops = false;
if (trustProxyHopsValue !== undefined) {
  if (!/^\d+$/.test(trustProxyHopsValue) || !Number.isSafeInteger(Number(trustProxyHopsValue))) {
    throw new Error('TRUST_PROXY_HOPS must be a non-negative integer');
  }
  trustProxyHops = Number(trustProxyHopsValue);
}
app.set('trust proxy', trustProxyHops);

const allowedOrigins = new Set(
  (process.env.CLIENT_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600,
}));
app.use(express.json({ limit: '1mb' }));
app.use((req, res, next) => {
  if (req.body === undefined) {
    req.body = {};
  }
  next();
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ message: 'Too many requests; try again later' }),
});
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ message: 'Too many authentication attempts; try again later' }),
});

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api', apiLimiter);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/recurring', recurringRoutes);

app.use((req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: error.message });
  }
  if (error.statusCode) {
    return res.status(error.statusCode).json({ message: error.message });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request body exceeds the 1 MB limit' });
  }
  if (error.code === 11000) {
    return res.status(409).json({ message: 'A record with that value already exists' });
  }

  console.error(error);
  return res.status(500).json({ message: 'Internal server error' });
});

const port = process.env.PORT || 5000;

async function startServer() {
  if (
    !process.env.JWT_SECRET ||
    process.env.JWT_SECRET.length < 32 ||
    process.env.JWT_SECRET.includes('replace-with')
  ) {
    throw new Error('Set JWT_SECRET to a unique random value of at least 32 characters in .env');
  }

  await connectDB();
  app.listen(port, () => console.log(`Server listening on port ${port}`));

  const runRecurringTransactions = () => {
    processDueRecurringTransactions().catch((error) => {
      console.error('Recurring transaction processing failed:', error);
    });
  };
  runRecurringTransactions();
  const scheduler = setInterval(runRecurringTransactions, 60 * 1000);
  scheduler.unref();
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Failed to start server:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { app, startServer };

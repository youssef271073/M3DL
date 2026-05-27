const http = require('http');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

const routes = require('./routes');
const errorHandler = require('./middlewares/errorHandler');
const { apiLimiter, authLimiter } = require('./middlewares/rateLimiter');
const { initSocket } = require('./socket');

dotenv.config();

const app = express();
const httpServer = http.createServer(app);
const PORT = process.env.PORT || 5000;

// Validate JWT_SECRET in production
if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  console.error('❌ JWT_SECRET is required in production');
  process.exit(1);
}

// Security middleware
const corsOrigin = process.env.NODE_ENV === 'production'
  ? (process.env.CLIENT_URL || 'http://localhost:3000')
  : true;

app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting - auth endpoints stricter
app.use('/api/auth/register', authLimiter);
app.use('/api/auth/login', authLimiter);

// General API rate limiting
app.use('/api/', apiLimiter);

// API routes
app.use('/api', routes);

// Root
app.get('/', (req, res) => {
  res.json({
    message: 'GymBro Backend Running',
    status: 'ok',
    version: '2.0.0',
  });
});

// 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
    path: req.originalUrl,
  });
});

// Global error handler
app.use(errorHandler);

initSocket(httpServer, app);

httpServer.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📍 API: http://localhost:${PORT}/api`);
  console.log(`🔌 Socket.IO: ws://localhost:${PORT}/socket.io`);
  console.log(`🔧 Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
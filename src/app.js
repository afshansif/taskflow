const path = require('node:path');
const express = require('express');

function createApp(store, config = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '50kb' }));

  if (config.logRequests) {
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => {
        console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - start}ms`);
      });
      next();
    });
  }

  // Used by the Docker health check, Azure, and the verification stage of both pipelines.
  app.get('/health', (req, res) => {
    res.set('Cache-Control', 'no-store').json({
      status: 'ok',
      commit: config.commit || 'local',
      builtBy: config.builtBy || 'local',
      uptimeSeconds: Math.round(process.uptime()),
    });
  });

  // Express 5 leaves req.body undefined when a request has no JSON body.
  app.use('/api', (req, res, next) => {
    if (req.body === undefined || req.body === null || typeof req.body !== 'object') req.body = {};
    next();
  });
  app.use('/api/projects', require('./routes/projects')(store));
  app.use('/api/members', require('./routes/members')(store));
  app.use('/api/tasks', require('./routes/tasks')(store));
  app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

  app.use(express.static(path.join(__dirname, '..', 'public')));

  // Express identifies error handlers by their four parameters.
  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message });
  });

  return app;
}

module.exports = { createApp };

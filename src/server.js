const path = require('node:path');
const { createApp } = require('./app');
const { Store } = require('./store');

const port = Number(process.env.PORT) || 8080;
const dataFile = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'taskflow.json');

const app = createApp(new Store(dataFile), {
  logRequests: true,
  commit: process.env.GIT_COMMIT,
  builtBy: process.env.BUILT_BY,
});

const server = app.listen(port, (err) => {
  if (err) throw err;
  console.log(`TaskFlow listening on port ${port}, data file ${dataFile}`);
});

// Containers receive SIGTERM when they are stopped or replaced.
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.on(signal, () => {
    console.log(`${signal} received, shutting down`);
    server.close(() => process.exit(0));
    server.closeIdleConnections();
  });
}

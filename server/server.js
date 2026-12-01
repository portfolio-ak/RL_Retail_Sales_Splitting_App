/**
 * server/server.js — entry point (`npm start`)
 * ----------------------------------------------------------------------------
 * PSEUDOCODE
 *   load config (exits early if secrets are missing in production)
 *   connect to MongoDB
 *   IF connection fails → print reason, exit with error code
 *   start listening on PORT
 *   on Ctrl+C / platform shutdown → stop accepting requests, close DB, exit
 * ----------------------------------------------------------------------------
 */
const config = require('./config');
const { connectDB, mongoose } = require('./config/db');
const app = require('./app');

async function start() {
  try {
    await connectDB(config.mongoUri);
  } catch (err) {
    console.error('Could not connect to MongoDB:', err.message);
    process.exit(1);
  }

  const server = app.listen(config.port, () => {
    console.log(`Raltherin checkout running at http://localhost:${config.port} (${config.env})`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down…`);
    server.close(() => mongoose.connection.close(false).then(() => process.exit(0)));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start();

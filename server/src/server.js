import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

if (!process.env.VERCEL) {
  const server = app.listen(env.port, () => {
    console.log(
      `DuesDesk API server listening on http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
      console.error(
        `Port ${env.port} is already in use. Stop the other process or set a different PORT in server/.env.`
      );
    } else {
      console.error('Failed to start DuesDesk API server:', error);
    }
    process.exit(1);
  });
}

export default app;

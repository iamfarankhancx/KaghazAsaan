import 'dotenv/config';
import { createApp } from './app.js';
import { configuredProviders } from './ai.js';

const port = Number(process.env.PORT) || 5000;
createApp().listen(port, () => {
  const p = configuredProviders();
  console.log(`KaghazAsaan API running on http://localhost:${port}`);
  console.log(p.length ? `AI providers: ${p.join(' -> ')}` : 'No AI key found in server/.env - the app will run in Demo / offline mode.');
});

import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createDropRouter } from './router.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 80;
const DATA_DIR = process.env.DROP_DATA_DIR || path.join(__dirname, 'data');

app.use('/', createDropRouter({
  dataDir: DATA_DIR,
  publicDir: path.join(__dirname, 'public'),
}));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Drop] Temporary Text & File Drop running on port ${PORT}`);
});

import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { createPortalApiRouter } from './portalRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 8006;
const DATA_FILE = path.join(__dirname, 'guestbook.json');

app.use(cors());
app.use(createPortalApiRouter({
  dataFile: DATA_FILE,
  isDocker: true,
}));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Portal Hub] Portal API running on port ${PORT} (KST Timezone Configured)`);
});

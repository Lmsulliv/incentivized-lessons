import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { router } from './src/routes.js';
import { seed } from './src/seed.js';
import { store } from './src/store.js';

const PORT = Number(process.env.PORT) || 3000;
// BASE_URL lets the QR code point at a LAN address (e.g. http://192.168.1.20:3000) for phones.
store.baseUrl = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
seed();

const app = express();
const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');

app.use(express.json());
app.use('/api', router);
// Session.joinUrl target: open the student page with the code pre-filled.
app.get('/join', (req, res) => {
  res.redirect(`/student.html?code=${encodeURIComponent(req.query.code ?? '')}`);
});
app.use(express.static(publicDir));

app.listen(PORT, () => {
  console.log(`Gamified Assignment Dashboard running at http://localhost:${PORT}`);
});

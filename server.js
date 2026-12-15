import express from 'express';
import Database from 'better-sqlite3';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(process.env.DATA_DIR || path.join(here, 'data'));
mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, 'nextstep.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS workspaces (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, data TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '256kb' }));
const hash = value => createHash('sha256').update(value).digest('hex');
const COOKIE = 'nextstep_session';
const secureCookie = process.env.NODE_ENV === 'production' ? '; Secure' : '';
const setCookie = (res, token, maxAge) => res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secureCookie}`);
const clearCookie = res => res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secureCookie}`);
const sessions = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?');
function requireAuth(req, res, next) {
  const token = req.headers.cookie?.split(';').map(v => v.trim()).find(v => v.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!token) return res.status(401).json({ error: 'Please sign in to continue.' });
  const session = sessions.get(hash(token));
  if (!session || session.expires_at < Date.now()) {
    if (session) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hash(token));
    clearCookie(res); return res.status(401).json({ error: 'Your session expired. Please sign in again.' });
  }
  req.userId = session.user_id;
  next();
}
const issueSession = (res, userId) => {
  const token = randomBytes(32).toString('base64url');
  const ttl = 1000 * 60 * 60 * 24 * 14;
  db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)').run(hash(token), userId, Date.now() + ttl);
  setCookie(res, token, ttl / 1000);
};
const emailOk = email => typeof email === 'string' && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const limiter = new Map();
function authLimit(req, res, next) {
  const key = req.ip; const now = Date.now(); const entry = limiter.get(key) || { start: now, count: 0 };
  if (now - entry.start > 15 * 60 * 1000) { entry.start = now; entry.count = 0; }
  entry.count++; limiter.set(key, entry);
  if (entry.count > 30) return res.status(429).json({ error: 'Too many attempts. Please wait a little and try again.' });
  next();
}
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.post('/api/auth/register', authLimit, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = req.body?.password;
  if (!emailOk(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
  if (typeof password !== 'string' || password.length < 10 || password.length > 200) return res.status(400).json({ error: 'Choose a password between 10 and 200 characters.' });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) return res.status(409).json({ error: 'An account with that email already exists.' });
  const id = randomBytes(16).toString('hex');
  const salt = randomBytes(16).toString('hex');
  const passwordHash = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
  db.prepare('INSERT INTO users(id,email,password_hash) VALUES(?,?,?)').run(id, email, passwordHash);
  db.prepare('INSERT INTO workspaces(user_id,data) VALUES(?,?)').run(id, JSON.stringify({ projects: [], tasks: [], dark: false }));
  issueSession(res, id); res.status(201).json({ user: { id, email } });
});
app.post('/api/auth/login', authLimit, (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const user = db.prepare('SELECT id,email,password_hash FROM users WHERE email=?').get(email);
  let valid = false;
  if (user && password.length <= 200) {
    const [salt, stored] = user.password_hash.split(':');
    const computed = scryptSync(password, salt, 64);
    valid = timingSafeEqual(computed, Buffer.from(stored, 'hex'));
  }
  if (!valid) return res.status(401).json({ error: 'Email or password is incorrect.' });
  issueSession(res, user.id); res.json({ user: { id: user.id, email: user.email } });
});
app.post('/api/auth/logout', requireAuth, (req, res) => {
  const token = req.headers.cookie?.split(';').map(v => v.trim()).find(v => v.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(token));
  clearCookie(res); res.status(204).end();
});
app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id,email FROM users WHERE id=?').get(req.userId);
  res.json({ user });
});
app.get('/api/workspace', requireAuth, (req, res) => {
  const row = db.prepare('SELECT data FROM workspaces WHERE user_id=?').get(req.userId);
  res.json(row ? JSON.parse(row.data) : { projects: [], tasks: [], dark: false });
});
app.put('/api/workspace', requireAuth, (req, res) => {
  const data = req.body;
  if (!data || !Array.isArray(data.projects) || !Array.isArray(data.tasks) || typeof data.dark !== 'boolean') return res.status(400).json({ error: 'Invalid workspace data.' });
  if (data.projects.length > 500 || data.tasks.length > 5000) return res.status(413).json({ error: 'Workspace limit reached.' });
  const projectIds = new Set();
  for (const p of data.projects) {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || p.name.length > 160 || typeof p.description !== 'string' || p.description.length > 2000) return res.status(400).json({ error: 'Invalid project data.' });
    if (projectIds.has(p.id)) return res.status(400).json({ error: 'Duplicate project.' });
    projectIds.add(p.id);
  }
  for (const t of data.tasks) {
    if (!t || typeof t.id !== 'string' || typeof t.title !== 'string' || !t.title.trim() || t.title.length > 500 || typeof t.due !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(t.due) || !['Low','Medium','High'].includes(t.priority) || typeof t.done !== 'boolean' || !projectIds.has(t.projectId)) return res.status(400).json({ error: 'Invalid task data.' });
  }
  db.prepare(`INSERT INTO workspaces(user_id,data,updated_at) VALUES(?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data, updated_at=CURRENT_TIMESTAMP`).run(req.userId, JSON.stringify(data));
  res.json({ ok: true });
});
app.post('/api/plan', requireAuth, async (req, res) => {
  const goal = typeof req.body?.goal === 'string' ? req.body.goal.trim().slice(0, 1000) : '';
  if (!goal) return res.status(400).json({ error: 'Describe what you want to accomplish.' });
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'AI planning is not configured yet. Set AI_API_KEY on the server to enable it.' });
  const base = (process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.AI_MODEL || 'gpt-4o-mini';
  try {
    const response = await fetch(`${base}/chat/completions`, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model, temperature: 0.4, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: 'Turn goals into exactly five specific, achievable next steps. Respond only with JSON object: {"steps":[{"title":"...","offsetDays":0,"priority":"High|Medium|Low"}]}. Offsets should be integers from 0 to 30. No markdown.' }, { role: 'user', content: goal }] }), signal: AbortSignal.timeout(30000) });
    if (!response.ok) { const status = response.status; return res.status(status === 429 ? 429 : 502).json({ error: 'The AI planner could not complete this request. Try again shortly.' }); }
    const payload = await response.json(); const parsed = JSON.parse(payload.choices?.[0]?.message?.content || '{}');
    if (!Array.isArray(parsed.steps) || parsed.steps.length < 1 || parsed.steps.length > 8) throw new Error('Invalid response');
    const steps = parsed.steps.map(s => ({ title: String(s.title || '').trim().slice(0, 240), offsetDays: Math.max(0, Math.min(30, Number.isInteger(s.offsetDays) ? s.offsetDays : 0)), priority: ['Low','Medium','High'].includes(s.priority) ? s.priority : 'Medium' })).filter(s => s.title);
    if (!steps.length) throw new Error('Empty response');
    res.json({ steps, model });
  } catch (error) { console.error('AI planner error:', error.message); res.status(502).json({ error: 'The AI planner is temporarily unavailable. Try again later.' }); }
});
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(here, 'dist')));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(here, 'dist', 'index.html')));
}
const port = Number(process.env.PORT || 3000);
app.listen(port, '0.0.0.0', () => console.log(`NextStep server listening on 0.0.0.0:${port}`));

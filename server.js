'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const DEMO_EMAIL = 'qa@example.test';
const DEMO_PASSWORD = 'DemoPass123!';
const MAX_ATTEMPTS = 5;
const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_SESSIONS = 5000;
const assets = {
  '/': ['login.html', 'text/html; charset=utf-8'],
  '/dashboard': ['dashboard.html', 'text/html; charset=utf-8'],
  '/login.js': ['login.js', 'text/javascript; charset=utf-8'],
  '/dashboard.js': ['dashboard.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
};

function createServer() {
  const sessions = new Map();
  function session(req, res) {
    const now = Date.now();
    for (const [id, item] of sessions) {
      if (now - item.lastSeen > SESSION_TTL_MS) sessions.delete(id);
    }
    const id = /(?:^|;\s*)qa_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    if (id && sessions.has(id)) {
      const item = sessions.get(id);
      item.lastSeen = now;
      return item;
    }
    if (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value);
    const newId = crypto.randomBytes(32).toString('hex');
    const item = { authenticated: false, attempts: 0, locked: false, lastSeen: now };
    sessions.set(newId, item);
    const secure = req.socket.encrypted || req.headers['x-forwarded-proto'] === 'https';
    res.setHeader('Set-Cookie', 'qa_session=' + newId + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=1800' + (secure ? '; Secure' : ''));
    return item;
  }
  function json(res, status, body) {
    res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
    res.end(JSON.stringify(body));
  }
  function redirect(res, location) {
    res.writeHead(303, {Location: location});
    res.end();
  }
  async function readJson(req) {
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) throw Object.assign(new Error('Use application/json.'), {status: 415});
    let length = 0;
    const chunks = [];
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 8192) throw Object.assign(new Error('Request is too large.'), {status: 413});
      chunks.push(chunk);
    }
    let body;
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { throw Object.assign(new Error('Invalid JSON body.'), {status: 400}); }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('Expected a JSON object.'), {status: 400});
    return body;
  }
  return http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const route = new URL(req.url, 'http://localhost').pathname;
    try {
      if (route === '/health' && req.method === 'GET') return json(res, 200, {status: 'ok', service: 'ado-login-qa'});
      if (route === '/api/login' && req.method === 'POST') {
        const body = await readJson(req);
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        const errors = {};
        if (!email) errors.email = 'Email is required.';
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Enter a valid email address.';
        if (!password) errors.password = 'Password is required.';
        if (Object.keys(errors).length) return json(res, 400, {message: 'Please correct the highlighted fields.', errors});
        const state = session(req, res);
        if (state.locked) return json(res, 423, {message: 'Account locked after 5 failed login attempts.', locked: true});
        if (email !== DEMO_EMAIL || password !== DEMO_PASSWORD) {
          state.authenticated = false;
          if (email === DEMO_EMAIL) {
            state.attempts++;
            if (state.attempts >= MAX_ATTEMPTS) {
              state.locked = true;
              return json(res, 423, {message: 'Account locked after 5 failed login attempts.', locked: true});
            }
          }
          return json(res, 401, {message: 'Invalid email or password.', locked: false});
        }
        state.authenticated = true;
        state.attempts = 0;
        return json(res, 200, {message: 'Login successful.', redirect: '/dashboard'});
      }
      if (route === '/api/session' && req.method === 'GET') {
        const state = session(req, res);
        return json(res, 200, {authenticated: state.authenticated, email: state.authenticated ? DEMO_EMAIL : null, locked: state.locked});
      }
      if (route === '/api/logout' && req.method === 'POST') {
        session(req, res).authenticated = false;
        return json(res, 200, {message: 'Logged out.'});
      }
      if (req.method === 'GET' && assets[route]) {
        if (route === '/dashboard' && !session(req, res).authenticated) return redirect(res, '/');
        if (route === '/' && session(req, res).authenticated) return redirect(res, '/dashboard');
        const [file, type] = assets[route];
        res.writeHead(200, {'Content-Type': type});
        res.end(fs.readFileSync(path.join(__dirname, 'public', file)));
        return;
      }
      return json(res, 404, {message: 'Not found.'});
    } catch (err) {
      if (!res.headersSent && !res.destroyed) json(res, err.status || 500, {message: err.status ? err.message : 'Unexpected server error.'});
    }
  });
}
if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  createServer().listen(port, '0.0.0.0', () => console.log('QA login fixture listening on port ' + port));
}
module.exports = {createServer};

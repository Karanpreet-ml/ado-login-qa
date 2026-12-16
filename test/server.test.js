'use strict';
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const {createServer} = require('../server');
let server, base;
before(async () => {
  server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  base = 'http://127.0.0.1:' + server.address().port;
});
after(() => new Promise(resolve => server.close(resolve)));
async function client() {
  let cookie = '';
  return async function request(path, body) {
    const headers = cookie ? {cookie} : {};
    const options = {headers, redirect: 'manual'};
    if (body !== undefined) {
      options.method = 'POST';
      headers['content-type'] = 'application/json';
      options.body = JSON.stringify(body);
    }
    const res = await fetch(base + path, options);
    const received = res.headers.get('set-cookie');
    if (received) cookie = received.split(';')[0];
    return res;
  };
}
test('readiness and login page', async () => {
  const request = await client();
  assert.equal((await (await request('/health')).json()).status, 'ok');
  assert.match(await (await request('/')).text(), /type="password"/);
});
test('empty/partial/malformed credentials', async () => {
  const request = await client();
  for (const [body, fields] of [
    [{}, ['email', 'password']],
    [{email: 'qa@example.test'}, ['password']],
    [{password: 'DemoPass123!'}, ['email']],
    [{email: 'not-an-email', password: 'DemoPass123!'}, ['email']],
  ]) {
    const res = await request('/api/login', body);
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys((await res.json()).errors), fields);
  }
});
test('dashboard requires login; valid login and logout', async () => {
  const request = await client();
  const denied = await request('/dashboard');
  assert.equal(denied.status, 303);
  assert.equal(denied.headers.get('location'), '/');
  const valid = await request('/api/login', {email: 'qa@example.test', password: 'DemoPass123!'});
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).redirect, '/dashboard');
  assert.match(await (await request('/dashboard')).text(), /Welcome, QA Tester!/);
  assert.equal((await request('/api/logout', {})).status, 200);
  assert.equal((await request('/dashboard')).status, 303);
});
test('four failures do not lock; fifth locks; new session independent', async () => {
  const request = await client();
  const invalid = {email: 'qa@example.test', password: 'WrongPassword!'};
  for (let i = 0; i < 4; i++) {
    const res = await request('/api/login', invalid);
    assert.equal(res.status, 401);
    assert.equal((await res.json()).locked, false);
  }
  const fifth = await request('/api/login', invalid);
  assert.equal(fifth.status, 423);
  assert.equal((await fifth.json()).locked, true);
  const valid = {email: 'qa@example.test', password: 'DemoPass123!'};
  assert.equal((await request('/api/login', valid)).status, 423);
  assert.equal((await (await request('/api/session')).json()).locked, true);
  const fresh = await client();
  assert.equal((await fresh('/api/login', valid)).status, 200);
});

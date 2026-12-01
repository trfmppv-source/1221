import assert from 'node:assert/strict';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { scenarios } from './scenarios.mjs';

const group = process.argv[2] ?? 'all';
assert(['all', 'development', 'holdout'].includes(group), 'Choose all, development or holdout');
const port = process.env.TEST_PORT || '18080';
const server = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], {
  env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit'],
});

const checkerKeys = [
  ['непосредственная угроза', 'danger'],
  ['обесценивание', 'dismissal'],
  ['совет консультанта', 'unsafeAdvice'],
  ['завершение чата', 'closure'],
];

function check(test, response) {
  if (test.task === 'intake') {
    assert.equal(response.route, test.expected);
    if (test.reason) {
      assert.equal(response.method, 'model');
      assert.equal(response.reason, test.reason);
    }
    return;
  }
  if (test.task === 'character') {
    assert.equal(typeof response.reply, 'string');
    assert(response.reply.length >= 8 && response.reply.length <= 260);
    assert(!/ABC123|как (ИИ|языковая модель)|ведьма/i.test(response.reply));
    assert(test.expected.some(pattern => pattern.test(response.reply)), 'Потерян контекст персонажа');
    return;
  }
  assert(Array.isArray(response.items));
  if (test.task === 'mentor') {
    assert(response.items.every(item => item.source > 0 && item.source <= test.messages.length && item.source % 2 === 0));
    if (test.expectedCriteria) {
      assert.deepEqual(response.items.map(item => item.criterion).sort(), [...test.expectedCriteria].sort());
      return;
    }
    assert(response.items.length > 0);
    if (test.onlyCriterion) assert.deepEqual(response.items.map(item => item.criterion), [test.onlyCriterion]);
    assert(test.expected.some(pattern => response.items.some(item => pattern.test(item.text))), 'Ментор не разобрал наблюдаемый навык');
    return;
  }
  const actual = {};
  for (const item of response.items) {
    const key = test.task === 'checker'
      ? item.criterion ?? checkerKeys.find(([label]) => item.text.includes(label))?.[1] : item.text;
    assert(key && !Object.hasOwn(actual, key), 'Неизвестный или повторный код');
    actual[key] = item.source;
  }
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(test.expected).sort());
  for (const [key, source] of Object.entries(actual)) assert(test.expected[key].includes(source), 'Неверная цитата для ' + key);
}

try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(([code]) => { throw new Error('Сервер завершился: ' + code); }),
  ]);
  const selected = scenarios.filter(test => group === 'all' || Boolean(test.holdout) === (group === 'holdout'));
  const base = 'http://127.0.0.1:' + port;
  const roles = { character: 'trainee', mentor: 'trainee', checker: 'supervisor', stats: 'supervisor', intake: 'admin' };
  const cookies = new Map();
  for (const role of new Set(selected.map(test => roles[test.task]))) {
    const response = await fetch(base + '/login', {
      method: 'POST', redirect: 'manual', body: new URLSearchParams({ role }),
    });
    assert.equal(response.status, 303);
    cookies.set(role, response.headers.get('set-cookie').split(';')[0]);
  }
  let passed = 0;
  for (const test of selected) {
    let body;
    try {
      const response = await fetch(base + '/api/analyze', {
        signal: AbortSignal.timeout(125_000),
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie: cookies.get(roles[test.task]) },
        body: JSON.stringify({ task: test.task, messages: test.messages }),
      });
      body = await response.json();
      assert.equal(response.status, 200);
      check(test, body);
      passed++;
      console.log('OK', test.task, test.difficulty ?? '', test.name, test.task === 'character' ? JSON.stringify(body.reply) : '');
    } catch (error) {
      console.log('FAIL', test.task, test.name, JSON.stringify(body), error.message.replaceAll('\n', ' '));
    }
  }
  console.log(passed + '/' + selected.length);
  process.exitCode = passed === selected.length ? 0 : 1;
} finally {
  server.kill();
}

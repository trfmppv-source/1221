import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const port = process.env.TEST_ACCESS_PORT || '18081';
const dataDir = await mkdtemp(join(tmpdir(), '1221-access-'));
const server = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url))], {
  env: { ...process.env, PORT: port, PROTOTYPE_DATA_DIR: dataDir }, stdio: ['ignore', 'pipe', 'inherit'],
});

try {
  await Promise.race([
    once(server.stdout, 'data'),
    once(server, 'exit').then(() => { throw new Error('Сервер завершился до запуска.'); }),
  ]);
  const request = (path, options) => fetch('http://127.0.0.1:' + port + path, { redirect: 'manual', ...options });
  const login = (role, cookie) => request('/login', {
    method: 'POST', headers: cookie ? { cookie } : {},
    body: new URLSearchParams({ role }),
  });
  const analyze = (task, cookie) => request('/api/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie: cookie ?? '' },
    body: JSON.stringify({ task, messages: [] }),
  });
  const matrix = {
    trainee: ['/index.html'],
    supervisor: ['/checker.html', '/stats.html', '/supervision'],
    consultant: ['/supervisor.html'],
    admin: ['/administration', '/materials'],
  };
  const cookieFrom = response => response.headers.get('set-cookie').split(';')[0];

  assert.equal((await request('/')).status, 200);
  assert.equal((await request('/index.html')).status, 303);
  assert.equal((await analyze('mentor')).status, 401);
  assert.equal((await login('constructor')).status, 400);
  assert.equal((await login('manager')).status, 400);
  assert.equal((await request('/login', {
    method: 'POST', headers: { origin: 'https://other.example' },
    body: new URLSearchParams({ role: 'admin' }),
  })).status, 403);

  for (const [role, allowed] of Object.entries(matrix)) {
    const response = await login(role);
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('location'), allowed[0]);
    assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
    const cookie = cookieFrom(response);
    for (const path of Object.values(matrix).flat()) {
      const page = await request(path, { headers: { cookie } });
      assert.equal(page.status, allowed.includes(path) ? 200 : 403, role + ' ' + path);
      if (page.ok) {
        const markup = await page.text();
        assert(markup.includes('action="/logout"'));
        for (const foreign of Object.values(matrix).flat().filter(item => !allowed.includes(item))) {
          assert(!markup.includes('href="' + foreign + '"'), role + ' menu ' + foreign);
        }
      }
    }
    const tasks = { trainee: ['character', 'mentor'], supervisor: ['checker', 'stats'], consultant: ['intake'], admin: [] };
    for (const task of Object.values(tasks).flat()) {
      assert.equal((await analyze(task, cookie)).status, tasks[role].includes(task) ? 400 : 403, role + ' ' + task);
    }
    assert.equal((await request('/logout', { method: 'POST', headers: { cookie } })).status, 303);
    assert.equal((await request(allowed[0], { headers: { cookie } })).status, 303);
  }
  const consultant = cookieFrom(await login('consultant'));
  const intake = await request('/api/analyze', {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie: consultant },
    body: JSON.stringify({ task: 'intake', messages: ['Как узнать, когда работает чат?'] }),
  });
  assert.equal(intake.status, 200);
  assert.equal((await intake.json()).route, 'hours');

  const first = cookieFrom(await login('trainee'));
  await login('supervisor', first);
  assert.equal((await analyze('mentor', first)).status, 401);
  assert.equal((await analyze('mentor', 'prototype_session=trainee')).status, 401);
  console.log('OK: четыре роли, страницы, API, выход и смена роли');

  const workspace = (cookie, body) => request('/api/workspace', body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify(body),
  } : { headers: { cookie } });
  const cookies = {};
  for (const role of Object.keys(matrix)) cookies[role] = cookieFrom(await login(role));
  const consultantWorkspace = await workspace(cookies.consultant);
  assert.deepEqual(Object.keys(await consultantWorkspace.json()), ['demoTasks']);
  assert.equal((await workspace(cookies.consultant, { action: 'backup' })).status, 403);

  const read = async role => {
    const response = await workspace(cookies[role]);
    assert.equal(response.status, 200);
    return response.json();
  };
  const write = async (role, action, fields = {}, status = 200) => {
    const response = await workspace(cookies[role], { action, ...fields });
    const text = await response.text();
    assert.equal(response.status, status, role + ' ' + action + ': ' + text);
  };
  assert.equal((await request('/api/workspace')).status, 401);
  const character = { name: 'Тестовый персонаж', topic: 'Школа', opening: 'Мне трудно в новом классе.', card: 'Вымышленная карточка', avatar: '' };
  await write('trainee', 'character', character, 403);
  await write('consultant', 'character', character, 403);
  await write('admin', 'character', character);
  const { id } = (await read('admin')).characters[0];
  assert.equal((await read('trainee')).characters.length, 0);
  await write('admin', 'publish', { id });
  assert.equal((await read('trainee')).characters[0].name, character.name);
  assert(!Object.hasOwn((await read('trainee')).characters[0], 'card'));
  for (const text of ['Первая версия', 'Вторая версия']) {
    await write('admin', 'version', { kind: 'mentor', text });
    await write('admin', 'activate', { id: (await read('admin')).versions[0].id });
  }
  assert.deepEqual((await read('admin')).versions.map(version => version.active), [true, false]);

  const messages = [character.opening, 'Как ты себя чувствуешь?'];
  const notes = [{ source: 2, text: 'Открытый вопрос.' }];
  await write('trainee', 'training', { name: character.name, topic: character.topic, cohort: 'Поток 1', messages, notes });
  assert.deepEqual((await read('supervisor')).training[0].notes, notes);
  await write('supervisor', 'consultation', { name: 'Пример', messages, items: notes });
  const consultation = (await read('supervisor')).consultations[0];
  await write('trainee', 'generate', { id: consultation.id }, 403);
  await write('supervisor', 'generate', { id: consultation.id });
  assert.match((await read('supervisor')).consultations[0].review, /Реплика 2/);

  await write('admin', 'user', { role: 'manager', name: 'Демо-пользователь' }, 400);
  await write('admin', 'user', { role: 'trainee', name: 'Демо-пользователь' });
  const user = (await read('admin')).users[0];
  await write('admin', 'user', { ...user, role: 'supervisor' });
  await write('admin', 'model', { product: 'mentor', provider: 'demo' });
  assert.deepEqual((await read('trainee')).demoTasks, ['mentor']);
  await write('admin', 'key', { service: 'Chatwoot', value: 'demo-fixture' });
  assert.deepEqual((await read('admin')).keys, ['Chatwoot']);
  assert(!JSON.stringify(await read('admin')).includes('demo-fixture'));
  await write('admin', 'schedule', { minutes: 5 });
  await write('admin', 'run');
  assert((await read('admin')).schedule.lastRun);
  await write('admin', 'backup');
  await write('admin', 'publish', { id });
  assert.equal((await read('trainee')).characters.length, 0);
  await write('admin', 'restore');
  assert.equal((await read('trainee')).characters.length, 1);
  const adminData = await read('admin');
  assert.equal(adminData.users[0].role, 'supervisor');
  assert.equal(adminData.log[0].action, 'Восстановлена резервная копия');
  console.log('OK: персонажи, версии, тренировки, разбор, настройки, копия и журнал');
} finally {
  const exited = server.exitCode === null && server.signalCode === null ? once(server, 'exit') : null;
  if (exited) {
    server.kill();
    await exited;
  }
  await rm(dataDir, { recursive: true, force: true });
}

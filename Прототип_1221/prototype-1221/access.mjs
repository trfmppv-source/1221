import { randomBytes } from 'node:crypto';

export const roles = new Map([
  ['trainee', {
    id: 'trainee',
    name: 'Обучающийся',
    description: 'Тренажёр с вымышленными подростками и разбор ИИ-ментора.',
    pages: { '/index.html': 'Тренажёр' },
    tasks: ['character', 'mentor'],
  }],
  ['supervisor', {
    id: 'supervisor',
    name: 'Супервизор (куратор)',
    description: 'Диалоги, результаты чекера, статистика и разборы.',
    pages: { '/checker.html': 'Чекер', '/stats.html': 'Статистика', '/supervision': 'Разборы' },
    tasks: ['checker', 'stats'],
  }],
  ['consultant', {
    id: 'consultant',
    name: 'Консультант чата',
    description: 'Входящие обращения и подтверждение приёма в учебной очереди.',
    pages: { '/supervisor.html': 'Входящие обращения' },
    tasks: ['intake'],
  }],
  ['manager', {
    id: 'manager',
    name: 'Руководитель ИИ-проектов',
    description: 'Карточки персонажей, критерии чекера и инструкции ИИ.',
    pages: { '/materials': 'Материалы и версии' },
    tasks: [],
  }],
  ['admin', {
    id: 'admin',
    name: 'Технический администратор',
    description: 'Пользователи, роли, модели и эксплуатация.',
    pages: { '/administration': 'Настройки платформы' },
    tasks: [],
  }],
]);

export const protectedPages = new Set([...roles.values()].flatMap(role => Object.keys(role.pages)));

const sessions = new Map();
const lifetime = 8 * 60 * 60;
const cookieName = 'prototype_session';
const cookieOptions = '; Path=/; HttpOnly; SameSite=Strict; Max-Age=';

function sessionId(request) {
  return request.headers.cookie?.match(/(?:^|;\s*)prototype_session=([0-9a-f]{64})(?:;|$)/)?.[1];
}

export function currentRole(request) {
  const id = sessionId(request);
  const session = sessions.get(id);
  if (!session) return;
  if (session.expires <= Date.now()) {
    sessions.delete(id);
    return;
  }
  return session.role;
}

export function redirect(response, location, cookie) {
  response.writeHead(303, { Location: location, ...(cookie && { 'Set-Cookie': cookie }) });
  response.end();
}

export function home(role) {
  return Object.keys(role.pages)[0];
}

export async function login(request, response) {
  if (!request.headers['content-type']?.startsWith('application/x-www-form-urlencoded')) {
    return html(response, 415, loginPage('Выберите роль на экране входа.'));
  }
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1024) return html(response, 413, loginPage('Запрос слишком длинный.'));
  }
  const role = roles.get(new URLSearchParams(body).get('role'));
  if (!role) return html(response, 400, loginPage('Выберите роль из списка.'));
  const now = Date.now();
  for (const [id, session] of sessions) {
    if (session.expires <= now) sessions.delete(id);
  }
  sessions.delete(sessionId(request));
  const id = randomBytes(32).toString('hex');
  sessions.set(id, { role, expires: now + lifetime * 1000 });
  redirect(response, home(role), cookieName + '=' + id + cookieOptions + lifetime);
}

export function logout(request, response) {
  sessions.delete(sessionId(request));
  redirect(response, '/', cookieName + '=' + cookieOptions + '0');
}

export function html(response, status, markup) {
  response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(markup);
}

export function header(role, path) {
  const links = Object.entries(role.pages).map(([url, name]) =>
    '<a href="' + url + '"' + (path === url ? ' aria-current="page"' : '') + '>' + name + '</a>').join('');
  return '<header><a class="brand" href="/" aria-label="1221 — начало"></a>' +
    '<nav aria-label="Инструменты">' + links + '</nav>' +
    '<form class="account" action="/logout" method="post"><span>' + role.name +
    '</span><button class="secondary">Выйти</button></form></header>';
}

function page(title, content, top = '<header><a class="brand" href="/" aria-label="1221"></a></header>') {
  return '<!doctype html><html lang="ru"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + title + ' | 1221</title><link rel="stylesheet" href="/style.css"></head><body>' +
    top + '<main><h1>' + title + '</h1>' + content + '</main></body></html>';
}

export function loginPage(error = '') {
  const options = [...roles].map(([id, role]) =>
    '<label class="role-option"><input type="radio" name="role" required value="' + id + '">' +
    '<span><strong>' + role.name + '</strong><small>' + role.description + '</small></span></label>').join('');
  return page('Вход в кабинет 1221', '<p id="intro">Демонстрационный вход без пароля. Используйте вымышленные данные.</p>' +
    (error ? '<p role="alert">' + error + '</p>' : '') + '<form class="role-login" method="post" action="/login">' +
    '<fieldset><legend>Выберите роль</legend>' + options + '</fieldset><button>Войти в кабинет</button></form>');
}

export function workspacePage(role, path) {
  return page(role.pages[path], '<script src="/scenarios.js" defer></script><script src="/workspace.js" defer></script>', header(role, path));
}

export function deniedPage(role) {
  return page('Доступ ограничен', '<p>Этот раздел недоступен для текущей роли.</p>' +
    '<p><a href="' + home(role) + '">Вернуться в свой кабинет</a></p>', header(role));
}

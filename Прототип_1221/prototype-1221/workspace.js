const main = document.querySelector('main');
const workspace = document.createElement('div');
workspace.className = 'workspace-sections';
const feedback = document.createElement('p');
feedback.setAttribute('role', 'status');
main.append(feedback, workspace);

const roles = { trainee: 'Обучающийся', supervisor: 'Супервизор', consultant: 'Консультант чата', admin: 'Технический администратор' };
const products = { character: 'ИИ-подросток', mentor: 'ИИ-ментор', checker: 'Чекер', stats: 'Статистика', intake: 'ИИ-администратор', supervision: 'ИИ-супервизор' };
const instructions = { checker: 'Критерии чекера', mentor: 'Инструкция ИИ-ментора', supervision: 'Инструкция ИИ-супервизора' };
const providers = { demo: 'Встроенное демо', ollama: 'Ollama' };
const filters = ['cohort', 'topic', 'name'];
const filterLabels = { cohort: 'Поток', topic: 'Тема', name: 'Персонаж' };
const selection = {};
const escape = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const date = value => value ? new Date(value).toLocaleString('ru-RU') : 'Ещё не запускалась';
const template = (parts, ...values) => parts.reduce((text, part, index) =>
  text + (index ? escape(values[index - 1]) : '') + part, '');
const options = (values, selected) => Object.entries(values).map(([id, name]) =>
  template`<option value="${id}"` + (id === selected ? ' selected' : '') + template`>${name}</option>`).join('');
const button = (action, label, id = '') =>
  template`<button type="button" data-action="${action}" data-id="${id}">${label}</button>`;
const section = (title, body) => template`<section><h2>${title}</h2>` + body + '</section>';
const form = (action, body, label = 'Сохранить', id = '') =>
  template`<form class="workspace-form" data-action="${action}" data-id="${id}">` + body +
  template`<button>${label}</button></form>`;
const dialogue = messages => '<ol class="chat">' + messages.map((line, index) =>
  template`<li>${index % 2 ? 'Консультант' : 'Подросток'} — ${line}</li>`).join('') + '</ol>';
const citations = items => items.length ? '<ul>' + items.map(note =>
  template`<li>Реплика ${note.source} · ${note.text}</li>`).join('') + '</ul>' : '<p>Отмеченных эпизодов нет.</p>';

function scenarioLibrary() {
  const groups = [
    ['Тренажёр', cases],
    ['Чекер', checkerCases],
    ['Статистика', cases],
    ['ИИ-администратор', intake],
  ];
  const byModule = groups.map(([module, scenarios]) =>
    template`<details><summary>${module} · ${scenarios.length}</summary>` +
    scenarios.map(scenario =>
      template`<details><summary>${scenario.name}</summary>` +
      (scenario.input ? dialogue(scenario.input) : template`<p>${scenario.text}</p>
        <p><strong>Ожидаемое действие</strong> · ${scenario.answer || 'Передать сотруднику чата'}</p>`) +
      '</details>').join('') + '</details>').join('');
  return section('Встроенные сценарии', byModule);
}

function materials({ characters, versions }) {
  const people = characters.map(item =>
    template`<article><h3>${item.name}</h3><p>${item.topic} · ${item.published ? 'Опубликован' : 'Черновик'}</p>` +
    (item.avatar ? template`<img class="character-avatar" src="${item.avatar}" alt="">` : '') +
    template`<details><summary>Карточка</summary><p class="preserve-lines">${item.card}</p></details>` +
    button('publish', item.published ? 'Снять с публикации' : 'Опубликовать', item.id) + '</article>').join('');
  const revisions = versions.map(item =>
    template`<article><h3>${instructions[item.kind]}</h3><p>${date(item.at)} · ${item.active ? 'Активна' : 'Черновик'}</p>
      <details><summary>Текст версии</summary><p class="preserve-lines">${item.text}</p></details>` +
    (item.active ? '' : button('activate', 'Активировать', item.id)) + '</article>').join('');
  return section('Персонажи тренажёра', form('character', `
    <label>Имя <input name="name" maxlength="120" required></label>
    <label>Тема <input name="topic" maxlength="120" required></label>
    <label>Первая реплика <textarea name="opening" maxlength="1200" required></textarea></label>
    <label>Карточка (.txt или .md, до 16 000 символов) <input name="card" type="file" accept=".txt,.md" required></label>
    <label>Аватар (PNG, JPEG или WebP до 500 КБ) <input name="avatar" type="file" accept="image/png,image/jpeg,image/webp"></label>`, 'Добавить персонажа') + people) +
    section('Версии критериев и инструкций', form('version', '<label>Назначение <select name="kind">' +
      options(instructions) + '</select></label><label>Текст <textarea name="text" maxlength="12000" required></textarea></label>',
      'Создать версию') + revisions) + scenarioLibrary();
}

function administration({ users, models, keys, schedule, log, backup }) {
  const userForm = (user = {}) => form('user', template`<label>Имя <input name="name" required maxlength="120" value="${user.name}"></label>
    <label>Роль <select name="role" required>` + options({ '': 'Выберите роль', ...roles }, Object.hasOwn(roles, user.role) ? user.role : '') + '</select></label>', user.id ? 'Сохранить роль' : 'Добавить пользователя', user.id);
  const modelForms = Object.entries(products).map(([product, label]) => {
    const model = models[product] || {};
    return form('model', template`<h3>${label}</h3><input type="hidden" name="product" value="${product}">
      <label>Провайдер <select name="provider">` + options(providers, model.provider || (product === 'supervision' ? 'demo' : 'ollama')) +
      template`</select></label><label>Имя модели <input name="name" maxlength="120" value="${model.name || ''}" placeholder="Имя из ollama list"></label>`);
  }).join('');
  const integrationForms = ['Chatwoot', 'Модели', 'База данных'].map(service =>
    form('key', template`<input type="hidden" name="service" value="${service}">
      <label>${service} · ${keys.includes(service) ? 'задано' : 'пусто'} <input name="value" type="password" maxlength="120" placeholder="demo-значение" autocomplete="off"></label>`,
    'Сохранить или очистить')).join('');
  return section('Тестовые пользователи и роли', '<p class="note">Роли для демонстрационного входа выбираются на главном экране.</p>' +
    userForm() + users.map(user => userForm(user)).join('')) +
    section('Модели и провайдеры', modelForms) +
    section('Тестовые значения интеграций', integrationForms) +
    section('Расписание проверки хранилища', form('schedule', template`<label>Интервал в минутах (0 отключает)
      <input type="number" name="minutes" min="0" max="1440" required value="${schedule.minutes}"></label>`) +
      template`<p>Последняя проверка · ${date(schedule.lastRun)}</p>` + button('run', 'Проверить сейчас')) +
    section('Резервная копия', button('backup', 'Создать копию') + ' ' +
      (backup ? button('restore', 'Восстановить из копии') : '<p>Копий пока нет.</p>')) +
    section('Журнал действий', log.length ? '<ul>' + log.map(item =>
      template`<li>${date(item.at)} · ${roles[item.actor] ?? 'Прежняя роль'} · ${item.action}</li>`).join('') + '</ul>' : '<p>Действий пока нет.</p>');
}

function supervision({ training, consultations }) {
  const consultationCards = consultations.map(item =>
    template`<article><h3>${item.name}</h3><div class="grid"><div><h4>Диалог</h4>` + dialogue(item.messages) +
    '</div><div><h4>Результаты чекера</h4>' + citations(item.items) + '<h4>Материал к разбору</h4>' +
    (item.review ? template`<p class="preserve-lines">${item.review}</p>` : '<p>Разбор ещё не запускался.</p>') +
    button('generate', 'Отправить ИИ-супервизору', item.id) +
    '</div></div></article>').join('');
  const selects = filters.map(key => {
    const values = Object.fromEntries([...new Set(training.map(item => item[key]))].map(value => [value, value]));
    return template`<label>${filterLabels[key]} <select data-filter="${key}">` +
      options({ '': 'Все', ...values }, selection[key]) + '</select></label>';
  }).join('');
  const sessions = training.filter(item => filters.every(key => !selection[key] || item[key] === selection[key]));
  return section('Консультации', consultationCards ||
    '<p>Запустите проверку во вкладке <a href="/checker.html">«Чекер»</a>, чтобы добавить консультации.</p>') +
    section('Тренировки обучающихся', '<div class="toolbar">' + selects + '</div>' +
    (sessions.map(item => template`<details><summary>${item.name} · ${item.cohort} · ${item.topic} · ${date(item.at)}</summary>` +
      dialogue(item.messages) + '<h3>Разбор ИИ-ментора</h3>' + citations(item.notes) + '</details>').join('') ||
      '<p>По выбранным условиям тренировок пока нет.</p>'));
}

async function request(path, body) {
  if (window.pagesDemo) return window.pagesDemo.request(body);
  const response = await fetch(path, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : undefined);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

let data;
function render() {
  const renderPage = { '/materials': materials, '/administration': administration, '/supervision': supervision }[window.pagesDemo?.workspacePath ?? location.pathname];
  workspace.innerHTML = renderPage(data);
  if (!window.pagesDemo) return;
  const checker = workspace.querySelector('a[href="/checker.html"]');
  if (checker) checker.href = 'checker.html';
  if (window.pagesDemo.workspacePath !== '/supervision') {
    for (const control of workspace.querySelectorAll('input,button,select,textarea')) {
      control.disabled = true;
    }
  }
}
async function refresh() {
  data = await request('/api/workspace');
  render();
}
async function mutate(action, fields, trigger) {
  trigger.disabled = true;
  feedback.textContent = action === 'generate' ? 'Готовим разбор…' : 'Сохраняем…';
  try {
    await request('/api/workspace', { action, ...fields });
    await refresh();
    feedback.textContent = 'Готово.';
  } catch (error) {
    feedback.textContent = error.message;
  } finally {
    trigger.disabled = false;
  }
}
workspace.addEventListener('change', event => {
  const key = event.target.dataset.filter;
  if (!key) return;
  selection[key] = event.target.value;
  render();
  workspace.querySelector('[data-filter="' + key + '"]').focus();
});
workspace.addEventListener('click', event => {
  const { action, id } = event.target.dataset;
  if (!action || event.target.tagName !== 'BUTTON') return;
  if (action === 'restore' && !confirm('Восстановить данные из копии? Текущие данные будут заменены.')) return;
  if (action === 'backup' && data.backup && !confirm('Перезаписать существующую резервную копию?')) return;
  void mutate(action, { id }, event.target);
});
workspace.addEventListener('submit', async event => {
  event.preventDefault();
  const { action, id } = event.target.dataset;
  const fields = Object.fromEntries(new FormData(event.target));
  if (action === 'character') {
    try {
      if (fields.card.size > 64_000 || fields.avatar.size > 500_000) throw new Error('Файл карточки или аватара слишком большой.');
      fields.card = await fields.card.text();
      fields.avatar = fields.avatar.size ? await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(fields.avatar);
      }) : '';
    } catch (error) {
      feedback.textContent = error.message || 'Не удалось прочитать файл.';
      return;
    }
  }
  void mutate(action, { ...fields, id }, event.submitter || event.target.querySelector('button'));
});
refresh().catch(error => { feedback.textContent = error.message; });

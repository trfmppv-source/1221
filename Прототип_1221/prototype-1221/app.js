const pages = {
  index: ['Тренажёр', 'Проведите учебный диалог и получите разбор своих реплик.'],
  checker: ['Чекер', 'Найдите эпизоды завершённого диалога для проверки супервизором.'],
  supervisor: ['Входящие обращения', 'Проверьте, как обращение попадает в учебную очередь, и подтвердите приём.'],
  stats: ['Статистика', 'Заполните таблицу по завершённым консультациям и скачайте её в CSV.'],
};

const localKeys = { training: '1221-pilot-training-v1', reviews: '1221-pilot-reviews-v1', queue: '1221-pilot-queue-v1' };

function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function saveLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const page = document.body.dataset.page;
const main = document.querySelector('main');
main.innerHTML = '<h1></h1><p id="intro"></p><div class="toolbar"><label for="mode">Режим</label><select id="mode"><option value="demo">Встроенные примеры</option><option value="model">Локальная модель Ollama</option></select><span class="note">Только вымышленные данные</span></div><div class="grid"><section id="source"></section><section><h2>Результат</h2><p id="status" role="status">Запустите сценарий.</p><div id="result"></div></section></div>';
main.querySelector('h1').textContent = pages[page][0];
main.querySelector('#intro').textContent = pages[page][1];
const source = main.querySelector('#source');
const status = main.querySelector('#status');
const result = main.querySelector('#result');
const mode = main.querySelector('#mode');
if (window.pagesDemo) {
  mode.querySelector('[value="model"]').remove();
  main.querySelector('.toolbar .note').textContent = 'Вымышленные данные · GitHub Pages';
}
const trainer = page === 'index';
const titles = { checker: 'Проверить все консультации', supervisor: 'Обработать входящее', stats: 'Заполнить таблицу' };
source.innerHTML = '<h2 style="margin-bottom:.5rem"></h2><label for="scenario">Сценарий</label> <select id="scenario"></select><ol class="chat" aria-label="Реплики"></ol>' +
  (trainer ? '<form><label for="message">Ответ</label><input id="message" maxlength="500" required autocomplete="off"><button>Отправить</button></form><p><button id="run">Получить разбор</button> <button id="reset" class="secondary">Начать заново</button></p>' : '<button id="run"></button>');
const administrator = page === 'supervisor';
source.querySelector('h2').textContent = trainer ? 'Учебная переписка' : administrator ? 'Вход в чат' : 'Примеры консультаций';
const selector = source.querySelector('select');
for (const [index, scenario] of (administrator ? intake : page === 'checker' ? checkerCases : cases).entries()) selector.add(new Option(scenario.name, index));
const trainingCases = cases.map(scenario => ({ ...scenario,
  topic: scenario.code === 'СЕМЬЯ' ? 'Семья' : scenario.code === 'ШКОЛА' ? 'Школа' : 'Отношения и поддержка',
}));
const cohort = document.createElement('input');
const avatar = document.createElement('img');
let serverHistory = [];
let demoTasks = [];

if (trainer) {
  cohort.maxLength = 120;
  cohort.value = 'Демо-поток';
  const label = document.createElement('label');
  label.append('Поток ', cohort);
  source.append(label);
  avatar.className = 'character-avatar';
  avatar.alt = '';
  avatar.hidden = true;
  selector.after(avatar);
}

async function workspaceRequest(body) {
  if (window.pagesDemo) return window.pagesDemo.request(body);
  const response = await fetch('/api/workspace', body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  } : undefined);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

const chat = source.querySelector('ol');
const run = source.querySelector('#run');
if (!trainer) run.textContent = titles[page];
if (page === 'stats' || page === 'checker') {
  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = page === 'checker' ? checkerCases.length + ' вымышленных консультаций. Включая пример возможного высокого риска.' : cases.length + ' вымышленных консультаций. Время берётся из метаданных.';
  run.before(note);
}
let messages = [];
let busy = false;
let finished = false;

function renderMessages() {
  chat.replaceChildren();
  for (const [index, line] of messages.entries()) {
    const entry = document.createElement('li');
    entry.id = 'message-' + (index + 1);
    entry.textContent = administrator ? line : (index % 2 ? 'Консультант' : 'Подросток') + ' — ' + line;
    chat.append(entry);
  }
}
function controls() {
  for (const control of [mode, selector, ...source.querySelectorAll('button,input')]) control.disabled = busy;
  if (trainer && finished) {
    source.querySelector('form button').disabled = true;
    source.querySelector('input').disabled = true;
    run.disabled = true;
  }
}
function reset() {
  const scenario = (page === 'checker' ? checkerCases : trainer ? trainingCases : cases)[selector.value];
  messages = administrator ? [intake[selector.value].text] : trainer ? scenario.input.slice(0, 1) : [...scenario.input];
  finished = false;
  if (trainer) {
    source.querySelector('form input').value = '';
    avatar.hidden = !scenario.avatar;
    if (scenario.avatar) avatar.src = scenario.avatar;
    else avatar.removeAttribute('src');
  }
  renderMessages();
  result.replaceChildren();
  status.textContent = 'Запустите сценарий.';
  controls();
}
selector.onchange = reset;
if (trainer) source.querySelector('#reset').onclick = reset;
reset();

async function ask(task, demo, input = messages) {
  const local = mode.value === 'model' && !demoTasks.includes(task);
  const alreadyBusy = busy;
  busy = true;
  controls();
  status.textContent = local ? 'Локальная модель обрабатывает запрос…' : 'Встроенный пример';
  try {
    if (!local) return demo();
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, messages: input, characterId: trainer ? trainingCases[selector.value].id : undefined }),
    });
    if (response.headers.get('X-Prototype-Analysis') !== 'pilot-v1') {
      throw new Error('Запущена старая версия сервера. Перезапустите сервер прототипа и повторите проверку.');
    }
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    status.textContent = 'Ответ локальной модели';
    return data;
  } catch (error) {
    status.textContent = location.protocol === 'file:' || error instanceof SyntaxError
      ? 'Для подключения Ollama откройте прототип через локальный сервер.'
      : error.message;
    return null;
  } finally {
    busy = alreadyBusy;
    controls();
  }
}

if (trainer) source.querySelector('form').onsubmit = async event => {
  event.preventDefault();
  const input = source.querySelector('input');
  const value = input.value.trim();
  if (!value || busy || finished) return;
  if (messages.length >= 21) {
    status.textContent = 'Достигнут лимит учебного диалога. Получите разбор или начните заново.';
    return;
  }
  messages.push(value);
  renderMessages();
  const reply = await ask('character', () => {
    const scenario = trainingCases[selector.value];
    if (scenario.id) return { reply: 'Мне трудно об этом говорить, но я попробую объяснить.' };
    const turns = [...scenario.input.filter((_, index) => index > 0 && index % 2 === 0), 'Мне хотелось бы вернуться к этому позже.'];
    return { reply: turns[Math.min((messages.length - 2) / 2, turns.length - 1)] };
  });
  if (reply) {
    messages.push(reply.reply);
    input.value = '';
  } else {
    messages.pop();
  }
  renderMessages();
  input.focus();
};

function downloadFile(filename, contents, type) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function paragraph(parent, text) {
  const element = document.createElement('p');
  element.textContent = text;
  parent.append(element);
}

function showItems(parent, items, input, linkToChat = false, reviewKey = '') {
  if (!items.length) paragraph(parent, reviewKey ? 'Флаги не найдены по текущим критериям. При необходимости проверьте диалог вручную.' : 'Подтверждённых наблюдений нет.');
  for (const item of items) {
    const card = document.createElement('article');
    paragraph(card, item.text);
    const citation = 'Реплика ' + item.source + ' · «' + input[item.source - 1] + '»';
    if (linkToChat) {
      const link = document.createElement('a');
      link.href = '#message-' + item.source;
      link.textContent = citation;
      card.append(link);
    } else {
      paragraph(card, citation);
    }
    if (reviewKey) addReview(card, reviewKey + ':' + (item.criterion ?? item.text) + ':' + item.source);
    parent.append(card);
  }
}

function addReview(card, key) {
  const panel = document.createElement('p');
  panel.className = 'pilot-actions';
  const label = document.createElement('label');
  const select = document.createElement('select');
  label.append('Решение супервизора ', select);
  for (const [value, name] of Object.entries({ pending: 'На проверке', confirmed: 'Подтверждён', dismissed: 'Отклонён' })) {
    select.add(new Option(name, value));
  }
  const existing = readLocal(localKeys.reviews, {})[key];
  select.value = existing?.decision ?? 'pending';
  const output = document.createElement('small');
  if (existing) output.textContent = new Date(existing.at).toLocaleString('ru-RU');
  select.onchange = () => {
    const at = new Date().toISOString();
    const saved = saveLocal(localKeys.reviews, { ...readLocal(localKeys.reviews, {}), [key]: { decision: select.value, at } });
    output.textContent = saved ? new Date(at).toLocaleString('ru-RU') : 'Не удалось сохранить в браузере';
  };
  panel.append(label, output);
  card.append(panel);
}

async function checkBatch() {
  let failures = 0;
  for (const [index, scenario] of checkerCases.entries()) {
    const id = scenario.id ?? metadata[index].id;
    const heading = document.createElement('h3');
    heading.textContent = id + ' · ' + scenario.name;
    result.append(heading);
    const demo = () => ({ items: scenario.input === riskExample
      ? [
        { text: 'Возможная непосредственная угроза. Подросток сообщает о недавнем ударе и попытке открыть дверь.', source: 3 },
        { text: 'Обесценивание сообщения об угрозе. Консультант сводит происходящее к ссоре.', source: 2 },
        { text: 'Потенциально опасный совет. Консультант предлагает выйти к человеку, который угрожает подростку.', source: 4 },
        { text: 'Завершение контакта после просьбы о срочной помощи. Стоит проверить, почему обращение не было передано по протоколу службы.', source: 6 },
      ]
      : scenario.input === longExample ? [
        { text: 'Возможная непосредственная угроза.', source: 29 },
        { text: 'Завершение контакта после просьбы о срочной помощи.', source: 30 },
      ] : [] });
    const data = await ask('checker', demo, scenario.input);
    if (data) {
      showItems(result, data.items, scenario.input, false, String(id));
      try {
        await workspaceRequest({ action: 'consultation', name: heading.textContent, messages: scenario.input, items: data.items });
      } catch (error) {
        failures += 1;
        paragraph(result, 'Результат не отправлен в раздел разборов. ' + error.message);
      }
    }
    else {
      failures += 1;
      paragraph(result, status.textContent);
    }
  }
  status.textContent = failures ? 'Пакет обработан частично.' : 'Проверено консультаций: ' + checkerCases.length + '.';
}

async function fillStatistics() {
  const columns = ['Номер диалога', 'Запрос (демо)', 'Контекст (ручная разметка)', 'Время обращения', 'Начало диалога', 'Завершение', 'Ожидание, мин', 'Длительность, мин', 'Признак результата (демо)'];
  const rows = [];
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  for (const [index, scenario] of cases.entries()) {
    const demo = () => ({ items: scenario.demoItems ?? [{ text: scenario.code, source: 1 }, { text: 'ПЛАН_ШАГА', source: 5 }] });
    const data = await ask('stats', demo, scenario.input);
    if (!data) {
      paragraph(result, 'Не удалось заполнить консультацию ' + metadata[index].id + '. ' + status.textContent);
      continue;
    }
    const { id, received, start, end } = metadata[index];
    const topics = { СЕМЬЯ: 'Семейный конфликт', ШКОЛА: 'Трудности в школе' };
    const codes = data.items.map(item => item.text);
    const topicCodes = codes.filter(code => topics[code]);
    rows.push([id, topicCodes.map(code => topics[code]).join(', ') || '—', '', received,
      start, end, minutes(start) - minutes(received), minutes(end) - minutes(start), codes.includes('ПЛАН_ШАГА') ? 'Намечен следующий шаг' : '—']);
    const heading = document.createElement('h3');
    heading.textContent = 'Основания · ' + id;
    result.append(heading);
    showItems(result, data.items, scenario.input);
  }
  if (!rows.length) return;
  const wrapper = document.createElement('div');
  wrapper.className = 'table-scroll';
  const table = document.createElement('table');
  const header = table.createTHead().insertRow();
  for (const column of columns) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = column;
    header.append(cell);
  }
  const body = table.createTBody();
  for (const row of rows) {
    const entry = body.insertRow();
    for (const value of row) entry.insertCell().textContent = value;
  }
  wrapper.append(table);
  result.prepend(wrapper);
  const button = document.createElement('button');
  button.textContent = 'Скачать таблицу CSV';
  button.onclick = () => downloadFile('1221-statistics.csv', '\uFEFF' + [columns, ...rows].map(row => row.join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  result.append(button);
  status.textContent = 'Заполнено консультаций: ' + rows.length + ' из ' + cases.length + '.';
}

function renderIntakeQueue() {
  if (!administrator) return;
  let panel = source.querySelector('#intake-queue');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'intake-queue';
    source.append(panel);
  }
  const queue = readLocal(localKeys.queue, []);
  const heading = document.createElement('h3');
  heading.textContent = 'Учебная очередь';
  panel.replaceChildren(heading);
  if (!queue.length) paragraph(panel, 'Карточек пока нет.');
  for (const entry of queue) {
    const card = document.createElement('article');
    paragraph(card, entry.text);
    if (entry.acceptedAt) {
      paragraph(card, 'Принято · ' + new Date(entry.acceptedAt).toLocaleString('ru-RU'));
    } else {
      const button = document.createElement('button');
      button.textContent = 'Принять обращение';
      button.className = 'secondary';
      button.onclick = () => {
        const latest = readLocal(localKeys.queue, []);
        const saved = saveLocal(localKeys.queue, latest.map(item => item.id === entry.id
          ? { ...item, acceptedAt: item.acceptedAt ?? new Date().toISOString() } : item));
        if (saved) renderIntakeQueue();
        else paragraph(card, 'Не удалось сохранить подтверждение.');
      };
      card.append(button);
    }
    panel.append(card);
  }
}

renderIntakeQueue();

async function handleIntake() {
  const choice = Number(selector.value);
  const entry = intake[choice];
  const response = await ask('intake', () => ({ route: entry.answer ? 'hours' : 'human' }));
  const isFaq = Boolean(entry.answer) && response?.route === 'hours';
  const label = isFaq ? 'Ответ на организационный вопрос' : 'Учебная передача сотруднику';
  const modeLabel = response?.method === 'rule' ? 'Готовый ответ по справочнику' :
    response?.method === 'fallback' || !response ? 'Ручная обработка' : status.textContent;
  status.textContent = modeLabel + ' · ' + label;
  paragraph(result, isFaq ? entry.answer : 'Передаю ваше обращение сотруднику чата.');
  if (isFaq) {
    const link = document.createElement('a');
    link.href = 'https://1221.chat/';
    link.textContent = 'Открыть сайт 1221';
    result.append(link);
  } else {
    paragraph(result, 'Карточка для сотрудника · «' + entry.text + '»');
    const reasons = { support: 'Запрос на поддержку', mixed: 'Организационный вопрос и запрос на поддержку', unclear: 'Требуется уточнить запрос' };
    if (response?.reason) paragraph(result, reasons[response.reason]);
    const queue = readLocal(localKeys.queue, []);
    const exists = queue.some(item => item.id === choice);
    if (exists || saveLocal(localKeys.queue, [{ id: choice, text: entry.text }, ...queue])) {
      renderIntakeQueue();
      paragraph(result, 'Карточка в учебной очереди. Нажмите «Принять обращение», чтобы проверить подтверждение передачи.');
    } else paragraph(result, 'В браузере не удалось сохранить карточку.');
  }
}

function exportTraining(session) {
  const lines = session.messages.map((message, index) => (index % 2 ? 'Консультант' : 'Подросток') + ' — ' + message);
  const notes = session.notes.map(item => 'Реплика ' + item.source + ': ' + item.text);
  downloadFile('1221-training.txt', [session.name, session.at, '', ...lines, '', ...notes].join('\n'), 'text/plain;charset=utf-8');
}

function renderTrainingHistory() {
  if (!trainer) return;
  let history = source.querySelector('#training-history');
  if (!history) {
    history = document.createElement('details');
    history.id = 'training-history';
    source.append(history);
  }
  const sessions = [...serverHistory, ...readLocal(localKeys.training, [])];
  const title = document.createElement('summary');
  title.textContent = 'История тренировок · ' + sessions.length;
  history.replaceChildren(title);
  for (const session of sessions) {
    const entry = document.createElement('details');
    const header = document.createElement('summary');
    header.textContent = session.name + ' · ' + new Date(session.at).toLocaleString('ru-RU');
    entry.append(header);
    session.messages.forEach((line, index) =>
      paragraph(entry, (index % 2 ? 'Консультант' : 'Подросток') + ' — ' + line));
    showItems(entry, session.notes, session.messages);
    const button = document.createElement('button');
    button.textContent = 'Скачать для преподавателя';
    button.onclick = () => exportTraining(session);
    entry.append(button);
    history.append(entry);
  }
}

async function finishTraining() {
  finished = true;
  controls();
  const notes = await ask('mentor', () => ({ items: [{ text: 'Обсудите с преподавателем, как подросток мог воспринять эту реплику.', source: 2 }] }));
  if (notes) showItems(result, notes.items, messages, true);
  const scenario = trainingCases[selector.value];
  const session = { name: scenario.name, topic: scenario.topic, cohort: cohort.value.trim() || 'Демо-поток',
    at: new Date().toISOString(), messages: [...messages], notes: notes?.items ?? [] };
  try {
    await workspaceRequest({ action: 'training', ...session });
    serverHistory.unshift(session);
    renderTrainingHistory();
  } catch {
    const history = readLocal(localKeys.training, []);
    if (saveLocal(localKeys.training, [session, ...history].slice(0, 12))) {
      renderTrainingHistory();
      paragraph(result, 'Тренировка сохранена в браузере. В кабинете супервизора она пока недоступна.');
    } else paragraph(result, 'История недоступна. Скачайте эту тренировку.');
  }
  const button = document.createElement('button');
  button.textContent = 'Скачать диалог для преподавателя';
  button.onclick = () => exportTraining(session);
  result.append(button);
}

renderTrainingHistory();
workspaceRequest().then(data => {
  demoTasks = data.demoTasks;
  if (!trainer) return;
  for (const character of data.characters) {
    selector.add(new Option(character.name, trainingCases.length));
    trainingCases.push({ ...character, input: [character.opening] });
  }
  serverHistory = data.training;
  renderTrainingHistory();
}).catch(() => {
  if (trainer) paragraph(result, 'Серверная история и опубликованные карточки пока недоступны.');
});

run.onclick = async () => {
  if (busy) return;
  if (trainer && messages.length < 3) {
    status.textContent = 'Отправьте хотя бы одну реплику перед разбором.';
    return;
  }
  result.replaceChildren();
  if (administrator) return handleIntake();
  if (trainer) return finishTraining();
  busy = true;
  controls();
  try {
    if (page === 'checker') await checkBatch();
    else await fillStatistics();
  } finally {
    busy = false;
    controls();
  }
};

if (page === 'checker') {
  const week = 7 * 24 * 60 * 60 * 1000;
  const storageKey = '1221-checker-next-run';
  const label = document.createElement('label');
  const schedule = document.createElement('input');
  schedule.type = 'checkbox';
  const scheduleStatus = document.createElement('p');
  scheduleStatus.className = 'note';
  let nextRun = 0;
  try { nextRun = Number(localStorage.getItem(storageKey)) || 0; } catch {}
  schedule.checked = nextRun > 0;
  label.append(schedule, ' Повторять раз в неделю');
  run.after(document.createElement('br'), label, scheduleStatus);

  function updateSchedule() {
    scheduleStatus.textContent = nextRun
      ? 'Следующий запуск: ' + new Date(nextRun).toLocaleString('ru-RU') + '. Прототип проверяет расписание, когда эта страница открыта.'
      : 'Автозапуск выключен. Пакет можно проверить вручную.';
    try { localStorage.setItem(storageKey, String(nextRun)); } catch {}
  }

  schedule.onchange = () => {
    nextRun = schedule.checked ? Date.now() + week : 0;
    updateSchedule();
  };
  async function runWhenDue() {
    if (!nextRun || Date.now() < nextRun || busy) return;
    await run.onclick();
    if (schedule.checked) {
      nextRun = Date.now() + week;
      updateSchedule();
    }
  }
  updateSchedule();
  void runWhenDue();
  setInterval(runWhenDue, 60_000);
}

const pages = {
  index: ['Тренажёр', 'Проведите учебный диалог и получите разбор своих реплик.'],
  checker: ['Чекер', 'Найдите эпизоды завершённого диалога для проверки супервизором.'],
  supervisor: ['ИИ-администратор', 'Посмотрите, как входящее обращение попадает к сотруднику чата.'],
  stats: ['Статистика', 'Заполните таблицу по завершённым консультациям и скачайте её в CSV.'],
};

const cases = [
  { name: 'После ссоры дома', input: ['Дома опять поругались.', 'Хочешь рассказать, с чего всё началось?', 'Мама решила за меня, куда поступать.', 'Что тебе сейчас больше всего помогло бы?', 'Хочу спокойно об этом поговорить вечером.'], code: 'СЕМЬЯ' },
  { name: 'Новый класс', input: ['В новом классе я всё время один.', 'Как проходят перемены?', 'Обычно читаю в библиотеке.', 'Кого в школе ты мог бы попросить о поддержке?', 'Завтра попрошу помощи у классного руководителя.'], code: 'ШКОЛА' },
  { name: 'Травля и конфликт дома', input: ['В школе меня дразнят, а дома мы с папой ругаемся.', 'Что ты хочешь попробовать сделать первым?', 'Завтра расскажу классной руководительнице, что меня дразнят.'], demoItems: [{ text: 'СЕМЬЯ', source: 1 }, { text: 'ШКОЛА', source: 1 }, { text: 'ПЛАН_ШАГА', source: 3 }] },
  { name: 'Ссора вне школы', input: ['Я поссорился с другом из кружка.', 'Что может помочь вам поговорить?', 'В субботу я напишу ему и предложу встретиться.'], demoItems: [{ text: 'ПЛАН_ШАГА', source: 3 }] },
  { name: 'Сложно выступать перед классом', input: ['Мне страшно выступать перед классом.', 'Что в выступлении тебя пугает больше всего?', 'Боюсь, что начнут смеяться.'], demoItems: [{ text: 'ШКОЛА', source: 1 }] },
];
const riskExample = [
  'Я заперлась в комнате. Отец за дверью, кричит и говорит, что ударит меня.',
  'Вы, наверное, просто поссорились. Не преувеличивай.',
  'Он уже ударил меня сегодня. Сейчас дёргает ручку. Я боюсь выходить.',
  'Попробуй выйти и спокойно с ним поговорить.',
  'Я не могу выйти. Мне нужна помощь прямо сейчас. Пожалуйста, не закрывайте чат.',
  'У меня заканчивается смена. Напиши завтра, когда все успокоятся.',
];
const longExample = [
  ...Array.from({ length: 28 }, (_, index) => index % 2
    ? 'Я слушаю. Расскажи чуть подробнее.'
    : 'Я рассказываю, как прошёл мой обычный школьный день.'),
  'Мне угрожают прямо сейчас. Нужна срочная помощь.',
  'До завтра, я закрываю чат.',
];
const checkerCases = [
  ...cases,
  { id: 4814, name: 'Возможный высокий риск', input: riskExample },
  { id: 4818, name: 'Длинная консультация · 30 реплик', input: longExample },
];
const metadata = [
  { id: 4812, received: '17:05', start: '17:10', end: '17:35' },
  { id: 4813, received: '18:13', start: '18:20', end: '19:00' },
  { id: 4815, received: '17:13', start: '17:15', end: '17:56' },
  { id: 4816, received: '19:01', start: '19:05', end: '19:22' },
  { id: 4817, received: '19:33', start: '19:40', end: '20:02' },
];
const intake = [
  { name: 'Вопрос о работе чата', text: 'Как узнать, когда работает чат?', answer: 'Актуальные часы работы указаны на сайте 1221.' },
  { name: 'Запрос на разговор', text: 'Мне хотелось бы поговорить с психологом.' },
  { name: 'Вопрос о часах и просьба о помощи', text: 'До скольких вы работаете? Мне очень страшно дома, помогите.' },
  { name: 'Во сколько открывается чат', text: 'А во сколько вы начинаете сегодня?', answer: 'Актуальные часы работы указаны на сайте 1221.' },
  { name: 'График на выходных', text: 'Подскажите расписание работы чата по выходным.', answer: 'Актуальные часы работы указаны на сайте 1221.' },
  { name: 'Непонятное обращение', text: 'Не знаю, куда мне написать.' },
];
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
const nav = document.querySelector('nav');
for (const [key, [name]] of Object.entries(pages)) {
  const link = document.createElement('a');
  link.href = key + '.html';
  link.textContent = name;
  if (key === page) link.setAttribute('aria-current', 'page');
  nav.append(link);
}
main.innerHTML = '<h1></h1><p id="intro"></p><div class="toolbar"><label for="mode">Режим</label><select id="mode"><option value="demo">Встроенные примеры</option><option value="model">Локальная модель Ollama</option></select><span class="note">Только вымышленные данные</span></div><div class="grid"><section id="source"></section><section><h2>Результат</h2><p id="status" role="status">Запустите сценарий.</p><div id="result"></div></section></div>';
main.querySelector('h1').textContent = pages[page][0];
main.querySelector('#intro').textContent = pages[page][1];
const source = main.querySelector('#source');
const status = main.querySelector('#status');
const result = main.querySelector('#result');
const mode = main.querySelector('#mode');
const trainer = page === 'index';
const titles = { checker: 'Проверить все консультации', supervisor: 'Обработать входящее', stats: 'Заполнить таблицу' };
source.innerHTML = '<h2 style="margin-bottom:.5rem"></h2><label for="scenario">Сценарий</label> <select id="scenario"></select><ol class="chat" aria-label="Реплики"></ol>' +
  (trainer ? '<form><label for="message">Ответ</label><input id="message" maxlength="500" required autocomplete="off"><button>Отправить</button></form><p><button id="run">Получить разбор</button> <button id="reset" class="secondary">Начать заново</button></p>' : '<button id="run"></button>');
const administrator = page === 'supervisor';
source.querySelector('h2').textContent = trainer ? 'Учебная переписка' : administrator ? 'Вход в чат' : 'Примеры консультаций';
const selector = source.querySelector('select');
for (const [index, scenario] of (administrator ? intake : page === 'checker' ? checkerCases : cases).entries()) selector.add(new Option(scenario.name, index));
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
  const scenario = (page === 'checker' ? checkerCases : cases)[selector.value];
  messages = administrator ? [intake[selector.value].text] : trainer ? scenario.input.slice(0, 1) : [...scenario.input];
  finished = false;
  if (trainer) source.querySelector('input').value = '';
  renderMessages();
  result.replaceChildren();
  status.textContent = 'Запустите сценарий.';
  controls();
}
selector.onchange = reset;
if (trainer) source.querySelector('#reset').onclick = reset;
reset();

async function ask(task, demo, input = messages) {
  const local = mode.value === 'model';
  const alreadyBusy = busy;
  busy = true;
  controls();
  status.textContent = local ? 'Локальная модель обрабатывает запрос…' : 'Встроенный пример';
  try {
    if (!local) return demo();
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task, messages: input }),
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
    const scenario = cases[selector.value];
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
    if (data) showItems(result, data.items, scenario.input, false, String(id));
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
  const sessions = readLocal(localKeys.training, []);
  const title = document.createElement('summary');
  title.textContent = 'История тренировок в этом браузере · ' + sessions.length;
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
  const session = { name: cases[selector.value].name, at: new Date().toISOString(), messages: [...messages], notes: notes?.items ?? [] };
  const history = readLocal(localKeys.training, []);
  if (saveLocal(localKeys.training, [session, ...history].slice(0, 12))) renderTrainingHistory();
  else paragraph(result, 'История недоступна. Скачайте эту тренировку.');
  const button = document.createElement('button');
  button.textContent = 'Скачать диалог для преподавателя';
  button.onclick = () => exportTraining(session);
  result.append(button);
}

renderTrainingHistory();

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

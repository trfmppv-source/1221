import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

const folder = process.env.PROTOTYPE_DATA_DIR || (process.platform === 'darwin'
  ? join(homedir(), 'Library', 'Application Support', '1221 Prototype')
  : join(process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share'), '1221-prototype'));
const statePath = join(folder, 'workspace.json');
const backupPath = join(folder, 'backup.json');
const initial = {
  characters: [], versions: [], training: [], consultations: [], users: [], models: {}, keys: {},
  schedule: { minutes: 0, lastRun: null }, log: [],
};
export const products = ['character', 'mentor', 'checker', 'stats', 'intake', 'supervision'];
const roleIds = ['trainee', 'supervisor', 'consultant', 'manager', 'admin'];
const instructionKinds = ['checker', 'mentor', 'supervision'];

function load(path, fallback) {
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  }
}

function persist(path, value) {
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const temp = path + '.tmp';
  writeFileSync(temp, JSON.stringify(value), { mode: 0o600 });
  renameSync(temp, path);
}

export let state = { ...initial, ...load(statePath, {}) };

function commit(next, actor, action) {
  next.log.unshift({ at: new Date().toISOString(), actor, action });
  next.log = next.log.slice(0, 200);
  persist(statePath, next);
  state = next;
}

function need(condition, message = 'Проверьте заполнение полей.') {
  if (!condition) throw new RangeError(message);
}

const string = (value, limit) => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
const transcript = value => Array.isArray(value) && value.length >= 2 && value.length <= 200 &&
  value.every(line => string(line, 1200));
const notes = (value, length) => Array.isArray(value) && value.length <= 100 &&
  value.every(note => note && string(note.text, 1200) && Number.isInteger(note.source) && note.source >= 1 && note.source <= length);
const at = () => new Date().toISOString();

const changes = {
  trainee: {
    training(next, data) {
      need(string(data.name, 120) && string(data.topic, 120) && string(data.cohort, 120) && transcript(data.messages));
      need(notes(data.notes, data.messages.length));
      next.training.unshift({ id: randomUUID(), at: at(), name: data.name, topic: data.topic,
        cohort: data.cohort, messages: data.messages, notes: data.notes });
      next.training = next.training.slice(0, 100);
      return 'Сохранена тренировка';
    },
  },
  supervisor: {
    consultation(next, data) {
      need(string(data.name, 120) && transcript(data.messages) && notes(data.items, data.messages.length));
      const id = next.consultations.find(item => item.name === data.name)?.id || randomUUID();
      const previous = next.consultations.find(item => item.id === id);
      next.consultations = [{ id, at: at(), name: data.name, messages: data.messages, items: data.items,
        review: JSON.stringify(previous?.messages) === JSON.stringify(data.messages) ? previous.review : '' },
      ...next.consultations.filter(item => item.id !== id)].slice(0, 100);
      return 'Сохранён результат чекера';
    },
    review(next, data) {
      const item = next.consultations.find(item => item.id === data.id);
      need(item && string(data.review, 6000), 'Разбор или консультация недоступны.');
      item.review = data.review;
      return 'Сохранён разбор консультации';
    },
  },
  manager: {
    character(next, data) {
      need(string(data.name, 120) && string(data.topic, 120) && string(data.opening, 1200) && string(data.card, 16000));
      need(data.avatar === '' || (typeof data.avatar === 'string' && data.avatar.length < 750000 &&
        /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(data.avatar)), 'Выберите PNG, JPEG или WebP до 500 КБ.');
      need(next.characters.length < 30, 'Достигнут лимит карточек демо.');
      next.characters.push({ id: randomUUID(), name: data.name, topic: data.topic, opening: data.opening,
        card: data.card, avatar: data.avatar, published: false });
      return 'Добавлена карточка персонажа';
    },
    publish(next, data) {
      const character = next.characters.find(item => item.id === data.id);
      need(character, 'Карточка не найдена.');
      character.published = !character.published;
      return character.published ? 'Опубликован персонаж' : 'Персонаж снят с публикации';
    },
    version(next, data) {
      need(instructionKinds.includes(data.kind) && string(data.text, 12000));
      next.versions.unshift({ id: randomUUID(), kind: data.kind, at: at(), text: data.text, active: false });
      return 'Создана версия инструкции';
    },
    activate(next, data) {
      const version = next.versions.find(item => item.id === data.id);
      need(version, 'Версия не найдена.');
      for (const item of next.versions.filter(item => item.kind === version.kind)) item.active = item.id === version.id;
      return 'Активирована версия инструкции';
    },
  },
  admin: {
    user(next, data) {
      need(string(data.name, 120) && roleIds.includes(data.role));
      const previous = next.users.find(item => item.id === data.id);
      need(!data.id || previous, 'Пользователь не найден.');
      if (previous) Object.assign(previous, { name: data.name, role: data.role });
      else next.users.push({ id: randomUUID(), name: data.name, role: data.role });
      return 'Изменена тестовая учётная запись';
    },
    model(next, data) {
      need(products.includes(data.product) && ['demo', 'ollama'].includes(data.provider));
      need(data.provider === 'demo' || string(data.name, 120));
      next.models[data.product] = { provider: data.provider, name: data.provider === 'ollama' ? data.name : '' };
      return 'Изменена модель модуля';
    },
    key(next, data) {
      need(['Chatwoot', 'Модели', 'База данных'].includes(data.service) && typeof data.value === 'string' && data.value.length <= 120);
      if (data.value) {
        need(/^demo-[a-zA-Z0-9_-]+$/.test(data.value), 'Введите тестовое значение с префиксом demo-.');
        next.keys[data.service] = data.value;
      } else delete next.keys[data.service];
      return 'Изменено тестовое значение интеграции';
    },
    schedule(next, data) {
      const minutes = Number(data.minutes);
      need(Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440);
      next.schedule.minutes = minutes;
      return 'Изменено расписание проверки стенда';
    },
    run(next) {
      load(statePath, initial);
      next.schedule.lastRun = at();
      return 'Выполнена проверка хранилища стенда';
    },
  },
};

export function activeInstruction(task) {
  return state.versions.find(item => item.kind === task && item.active)?.text || '';
}

export function configuredModel(task) {
  return state.models[task];
}

export function view(role) {
  const demoTasks = Object.keys(state.models).filter(task => state.models[task].provider === 'demo');
  if (role === 'trainee') return { characters: state.characters.filter(item => item.published)
    .map(({ card, ...character }) => character), training: state.training, demoTasks };
  if (role === 'supervisor') return { training: state.training, consultations: state.consultations, demoTasks };
  if (role === 'consultant') return { demoTasks };
  if (role === 'manager') return { characters: state.characters, versions: state.versions };
  return { users: state.users, models: state.models, demoTasks, keys: Object.keys(state.keys), schedule: state.schedule,
    log: state.log, backup: Boolean(load(backupPath, null)) };
}

export function change(role, action, data) {
  if (role === 'admin' && action === 'backup') {
    persist(backupPath, state);
    commit(structuredClone(state), role, 'Создана резервная копия');
    return true;
  }
  if (role === 'admin' && action === 'restore') {
    const backup = load(backupPath, null);
    need(backup, 'Сначала создайте резервную копию.');
    commit({ ...backup, log: [...state.log] }, role, 'Восстановлена резервная копия');
    return true;
  }
  const allowed = changes[role];
  if (!allowed || !Object.hasOwn(allowed, action)) return false;
  const next = structuredClone(state);
  commit(next, role, allowed[action](next, data));
  return true;
}

setInterval(() => {
  const { minutes, lastRun } = state.schedule;
  if (!minutes || (lastRun && Date.now() - Date.parse(lastRun) < minutes * 60_000)) return;
  try { change('admin', 'run', {}); }
  catch (error) { console.error('Проверка хранилища:', error.message); }
}, 15_000).unref();

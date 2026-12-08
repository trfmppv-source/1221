import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { header, home, loginPage, roles, workspacePage } from './access.mjs';

const destination = process.argv[2];
if (!destination) throw new Error('Usage: node build-pages.mjs OUTPUT_DIRECTORY');
const output = resolve(destination);
const source = name => new URL(name, import.meta.url);

const fileName = path => path === '/index.html' ? 'trainer.html' :
  path.endsWith('.html') ? path.slice(1) : path.slice(1) + '.html';
const files = ['app.js', 'workspace.js', 'scenarios.js', 'style.css', 'pages-demo.js'];
const roleHomes = Object.fromEntries([...roles].map(([id, role]) => [id, fileName(home(role))]));
const sharedNote = '<p class="note">Публичный показ на вымышленных примерах. Вход по роли имитируется в браузере.</p>';

function staticMarkup(markup, role = '', path = '') {
  return markup
    .replace(/href="(\/[^"]*)"/g, (_, url) =>
      'href="' + (url === '/' ? 'index.html' : url === '/style.css' ? 'style.css' : fileName(url)) + '"')
    .replace(/src="\/(scenarios|workspace)\.js"/g, 'src="$1.js"')
    .replace(/action="\/(login|logout)"/g, 'data-demo-form="$1"')
    .replace('<body', '<body data-demo-role="' + role + '" data-workspace-path="' + path + '"')
    .replace(/(<body[^>]*>)/, '$1<script src="pages-demo.js"></script>');
}

await mkdir(output, { recursive: true });
for (const name of files) {
  let content = await readFile(source(name), 'utf8');
  if (name === 'style.css') content = content.replace(/^@import[^\n]*\n/, '');
  await writeFile(join(output, name), content);
}
await writeFile(join(output, 'index.html'), staticMarkup(loginPage()
  .replace('<p id="intro">Демонстрационный вход без пароля. Используйте вымышленные данные.</p>', sharedNote)
  .replace('</form></main>', '</form><script type="application/json" id="demo-home">' +
    JSON.stringify(roleHomes) + '</script></main>')));
for (const role of roles.values()) {
  for (const path of Object.keys(role.pages)) {
    const markup = path.endsWith('.html')
      ? (await readFile(source(path.slice(1)), 'utf8')).replace(/<header>[\s\S]*?<\/header>/, header(role, path))
      : workspacePage(role, path).replace('</h1>', '</h1>' +
        (path === '/supervision' ? sharedNote : '<p class="note">Пример кабинета. Изменение серверных настроек доступно при локальном запуске.</p>'));
    await writeFile(join(output, fileName(path)), staticMarkup(markup, role.id, path));
  }
}

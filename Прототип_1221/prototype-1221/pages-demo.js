(() => {
  const roleKey = '1221-pages-role';
  const stateKey = '1221-pages-workspace';
  const { demoRole, workspacePath } = document.body.dataset;
  if (demoRole && sessionStorage.getItem(roleKey) !== demoRole) {
    document.body.hidden = true;
    location.replace('index.html');
    return;
  }

  document.addEventListener('submit', event => {
    const form = event.target;
    if (form.dataset.demoForm === 'logout') {
      event.preventDefault();
      sessionStorage.removeItem(roleKey);
      location.assign('index.html');
    }
    if (form.dataset.demoForm === 'login') {
      event.preventDefault();
      const role = new FormData(form).get('role');
      const homes = JSON.parse(document.querySelector('#demo-home').textContent);
      if (!Object.hasOwn(homes, role)) return;
      sessionStorage.setItem(roleKey, role);
      location.assign(homes[role]);
    }
  });

  window.pagesDemo = {
    workspacePath,
    async request(body) {
      const state = JSON.parse(sessionStorage.getItem(stateKey) || '{"training":[],"consultations":[]}');
      if (!body) {
        if (demoRole === 'trainee') return { characters: [], training: state.training, demoTasks: [] };
        if (demoRole === 'supervisor') return { ...state, demoTasks: [] };
        if (demoRole === 'consultant') return { demoTasks: [] };
        if (demoRole === 'manager') return { characters: [], versions: [] };
        return {
          users: [{ id: 'sample', name: 'Учебная учётная запись', role: 'trainee' }],
          models: Object.fromEntries(['character', 'mentor', 'checker', 'stats', 'intake', 'supervision']
            .map(product => [product, { provider: 'demo' }])),
          keys: [], schedule: { minutes: 0 }, log: [], backup: false,
        };
      }
      if (demoRole === 'trainee' && body.action === 'training') {
        state.training = [body, ...state.training].slice(0, 12);
      } else if (demoRole === 'supervisor' && body.action === 'consultation') {
        const previous = state.consultations.find(item => item.name === body.name);
        state.consultations = [
          { ...body, id: previous?.id || crypto.randomUUID(), review: previous?.review || '' },
          ...state.consultations.filter(item => item.name !== body.name),
        ];
      } else if (demoRole === 'supervisor' && body.action === 'generate') {
        const item = state.consultations.find(entry => entry.id === body.id);
        if (!item) throw new Error('Сначала запустите чекер.');
        const marked = item.items.map(note => 'Реплика ' + note.source + ' — ' + note.text).join('\n');
        item.review = 'Встроенный пример разбора.\n' + (marked || 'Чекер не отметил фрагменты.') +
          '\nВопрос к обсуждению: что помогло сохранить контакт и где можно уточнить ответ консультанта?';
      } else {
        throw new Error('Это действие доступно при локальном запуске.');
      }
      sessionStorage.setItem(stateKey, JSON.stringify(state));
    },
  };
})();

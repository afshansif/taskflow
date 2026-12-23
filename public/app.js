const $ = (id) => document.getElementById(id);
const STATUSES = { todo: 'To do', 'in-progress': 'In progress', done: 'Done' };
const state = { tasks: [], projects: [], members: [] };

/** Create an element. Text is always set as text, never as HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

async function api(path, method = 'GET', body) {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

/** Run a change, then reload. Problems are shown at the top of the page. */
async function run(change) {
  try {
    if (change) await change();
    [state.tasks, state.projects, state.members] = await Promise.all([
      api(`tasks?q=${encodeURIComponent($('search').value)}`),
      api('projects'),
      api('members'),
    ]);
    $('message').hidden = true;
    render();
    return true;
  } catch (err) {
    $('message').textContent = err.message;
    $('message').hidden = false;
    return false;
  }
}

function deleteButton(path, name) {
  const button = el('button', { type: 'button', textContent: 'Delete' });
  button.setAttribute('aria-label', `Delete ${name}`);
  button.addEventListener('click', () => {
    if (window.confirm(`Delete "${name}"?`)) run(() => api(path, 'DELETE'));
  });
  return button;
}

function taskCard(task) {
  const project = state.projects.find((p) => p.id === task.projectId);
  const member = state.members.find((m) => m.id === task.memberId);
  const late = task.dueDate && task.status !== 'done' && task.dueDate < new Date().toLocaleDateString('en-CA');

  const select = el('select');
  select.setAttribute('aria-label', `Status of ${task.title}`);
  for (const [value, label] of Object.entries(STATUSES)) {
    select.append(el('option', { value, textContent: label, selected: value === task.status }));
  }
  select.addEventListener('change', () => run(() => api(`tasks/${task.id}`, 'PUT', { status: select.value })));

  const card = el(
    'article',
    { className: 'card' },
    el('h3', { textContent: task.title }),
    el('p', { textContent: `${project ? project.name : 'No project'}, ${member ? member.name : 'unassigned'}` }),
    el('p', { className: task.priority, textContent: `${task.priority[0].toUpperCase()}${task.priority.slice(1)} priority` }),
  );
  if (task.dueDate) {
    card.append(el('p', { className: late ? 'late' : '', textContent: `${late ? 'Overdue since' : 'Due'} ${task.dueDate}` }));
  }
  card.append(el('div', { className: 'actions' }, select, deleteButton(`tasks/${task.id}`, task.title)));
  return card;
}

function fillSelect(select, items, emptyLabel) {
  const current = select.value;
  select.replaceChildren(
    ...(emptyLabel ? [el('option', { value: '', textContent: emptyLabel })] : []),
    ...items.map((item) => el('option', { value: item.id, textContent: item.name })),
  );
  if ([...select.options].some((option) => option.value === current)) select.value = current;
}

function renderRows(list, items, emptyText, describe, path) {
  list.replaceChildren(
    ...items.map((item) =>
      el(
        'li',
        {},
        el('div', {}, el('strong', { textContent: item.name }), el('p', { textContent: describe(item) })),
        deleteButton(`${path}/${item.id}`, item.name),
      ),
    ),
  );
  if (!items.length) list.append(el('li', { className: 'empty', textContent: emptyText }));
}

function render() {
  $('board').replaceChildren(
    ...Object.entries(STATUSES).map(([status, label]) => {
      const tasks = state.tasks.filter((task) => task.status === status);
      const column = el('div', {}, el('h2', { textContent: `${label} (${tasks.length})` }), ...tasks.map(taskCard));
      if (!tasks.length) column.append(el('p', { className: 'empty', textContent: $('search').value ? 'No matching tasks.' : 'No tasks here.' }));
      return column;
    }),
  );
  const form = $('task-form').elements;
  fillSelect(form.projectId, state.projects, state.projects.length ? '' : 'Add a project first');
  fillSelect(form.memberId, state.members, 'Unassigned');

  renderRows(
    $('project-list'),
    state.projects,
    'No projects yet. Add one above to start creating tasks.',
    (p) => `${p.doneCount} of ${p.taskCount} tasks done${p.description ? `. ${p.description}` : ''}`,
    'projects',
  );
  renderRows(
    $('member-list'),
    state.members,
    'No team members yet.',
    (m) => `${m.role || 'No role set'}, ${m.openTasks} open ${m.openTasks === 1 ? 'task' : 'tasks'}`,
    'members',
  );
}

for (const [formId, path] of [['task-form', 'tasks'], ['project-form', 'projects'], ['member-form', 'members']]) {
  $(formId).addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.target;
    if (await run(() => api(path, 'POST', Object.fromEntries(new FormData(form))))) form.reset();
  });
}

let searchTimer;
$('search').addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => run(), 250);
});

for (const button of document.querySelectorAll('nav button')) {
  button.addEventListener('click', () => {
    for (const other of document.querySelectorAll('nav button')) {
      const active = other === button;
      if (active) other.setAttribute('aria-current', 'page');
      else other.removeAttribute('aria-current');
      $(other.dataset.view).hidden = !active;
    }
  });
}

fetch('/health')
  .then((res) => res.json())
  .then((health) => {
    $('version').textContent = `${health.commit.slice(0, 7)} (built by ${health.builtBy})`;
  })
  .catch(() => {
    $('version').textContent = 'unknown';
  });

run();

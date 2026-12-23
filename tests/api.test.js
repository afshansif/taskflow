const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');
const { createApp } = require('../src/app');
const { Store } = require('../src/store');

let api;

beforeEach(() => {
  api = request(createApp(new Store(), { commit: 'abc123', builtBy: 'test' }));
});

async function create(path, body) {
  const res = await api.post(path).send(body);
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
}

test('health reports status and the deployed commit', async () => {
  const res = await api.get('/health');
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'ok');
  assert.equal(res.body.commit, 'abc123');
});

test('home page is served', async () => {
  const res = await api.get('/');
  assert.equal(res.status, 200);
  assert.match(res.text, /TaskFlow/);
});

test('projects can be created, renamed and deleted', async () => {
  const project = await create('/api/projects', { name: '  Website  ' });
  assert.equal(project.name, 'Website');

  const renamed = await api.put(`/api/projects/${project.id}`).send({ name: 'Portal' });
  assert.equal(renamed.body.name, 'Portal');

  assert.equal((await api.delete(`/api/projects/${project.id}`)).status, 204);
  assert.deepEqual((await api.get('/api/projects')).body, []);
});

test('a project with tasks cannot be deleted', async () => {
  const project = await create('/api/projects', { name: 'Website' });
  await create('/api/tasks', { title: 'Design', projectId: project.id });
  assert.equal((await api.delete(`/api/projects/${project.id}`)).status, 409);
});

test('project progress counts completed tasks', async () => {
  const project = await create('/api/projects', { name: 'Website' });
  await create('/api/tasks', { title: 'A', projectId: project.id, status: 'done' });
  await create('/api/tasks', { title: 'B', projectId: project.id });
  const [listed] = (await api.get('/api/projects')).body;
  assert.equal(listed.taskCount, 2);
  assert.equal(listed.doneCount, 1);
});

test('tasks get defaults and can move to done', async () => {
  const project = await create('/api/projects', { name: 'Website' });
  const task = await create('/api/tasks', { title: 'Design', projectId: project.id });
  assert.equal(task.status, 'todo');
  assert.equal(task.priority, 'medium');

  const updated = await api.put(`/api/tasks/${task.id}`).send({ status: 'done' });
  assert.equal(updated.body.status, 'done');
  assert.equal(updated.body.title, 'Design');
});

test('tasks can be filtered by status', async () => {
  const project = await create('/api/projects', { name: 'Website' });
  await create('/api/tasks', { title: 'A', projectId: project.id, status: 'done' });
  await create('/api/tasks', { title: 'B', projectId: project.id });
  const res = await api.get('/api/tasks?status=done');
  assert.deepEqual(res.body.map((task) => task.title), ['A']);
});

test('tasks can be searched by title and description', async () => {
  const project = await create('/api/projects', { name: 'Website' });
  await create('/api/tasks', { title: 'Design logo', projectId: project.id });
  await create('/api/tasks', { title: 'Write copy', description: 'For the LOGO page', projectId: project.id });
  await create('/api/tasks', { title: 'Buy domain', projectId: project.id });
  const res = await api.get('/api/tasks?q=logo');
  assert.deepEqual(res.body.map((task) => task.title), ['Design logo', 'Write copy']);
  assert.equal((await api.get('/api/tasks?q=')).body.length, 3);
});

test('invalid tasks are rejected', async () => {
  const project = await create('/api/projects', { name: 'Website' });
  const invalid = [
    {},
    { title: '   ', projectId: project.id },
    { title: 'No project' },
    { title: 'Bad project', projectId: 999 },
    { title: 'Bad status', projectId: project.id, status: 'later' },
    { title: 'Bad date', projectId: project.id, dueDate: '2026-02-31' },
  ];
  for (const body of invalid) {
    const res = await api.post('/api/tasks').send(body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok(res.body.error);
  }
});

test('removing a member leaves their tasks unassigned', async () => {
  const project = await create('/api/projects', { name: 'Website' });
  const member = await create('/api/members', { name: 'Sam', role: 'Tester' });
  await create('/api/tasks', { title: 'Test', projectId: project.id, memberId: member.id });
  assert.equal((await api.get('/api/members')).body[0].openTasks, 1);

  assert.equal((await api.delete(`/api/members/${member.id}`)).status, 204);
  assert.equal((await api.get('/api/tasks')).body[0].memberId, null);
});

test('unknown records and routes return 404', async () => {
  assert.equal((await api.delete('/api/tasks/42')).status, 404);
  assert.equal((await api.get('/api/nope')).status, 404);
});

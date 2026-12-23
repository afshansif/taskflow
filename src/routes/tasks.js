const { Router } = require('express');
const { HttpError, text, oneOf, date, find, reference } = require('../validate');

const STATUSES = ['todo', 'in-progress', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];

function taskFields(store, body) {
  const projectId = reference(store, 'projects', body.projectId, 'projectId');
  if (projectId === null) throw new HttpError(400, 'projectId is required');
  return {
    title: text(body.title, 'title', { required: true, max: 120 }),
    description: text(body.description, 'description', { max: 1000 }),
    status: oneOf(body.status, 'status', STATUSES, 'todo'),
    priority: oneOf(body.priority, 'priority', PRIORITIES, 'medium'),
    dueDate: date(body.dueDate, 'dueDate'),
    projectId,
    memberId: reference(store, 'members', body.memberId, 'memberId'),
  };
}

module.exports = (store) => {
  const router = Router();

  router.get('/', (req, res) => {
    const { status, projectId, memberId } = req.query;
    const search = String(req.query.q || '').trim().toLowerCase();
    res.json(
      store
        .list('tasks')
        .filter((task) => !status || task.status === status)
        .filter((task) => !projectId || task.projectId === Number(projectId))
        .filter((task) => !memberId || task.memberId === Number(memberId))
        .filter((task) => `${task.title} ${task.description}`.toLowerCase().includes(search)),
    );
  });

  router.post('/', (req, res) => {
    res.status(201).json(store.add('tasks', taskFields(store, req.body)));
  });

  router.put('/:id', (req, res) => {
    const task = find(store, 'tasks', req.params.id);
    res.json(store.update('tasks', task.id, taskFields(store, { ...task, ...req.body })));
  });

  router.delete('/:id', (req, res) => {
    const task = find(store, 'tasks', req.params.id);
    store.remove('tasks', task.id);
    res.status(204).end();
  });

  return router;
};

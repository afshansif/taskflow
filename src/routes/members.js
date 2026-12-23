const { Router } = require('express');
const { text, find } = require('../validate');

module.exports = (store) => {
  const router = Router();

  router.get('/', (req, res) => {
    const tasks = store.list('tasks');
    res.json(
      store.list('members').map((member) => ({
        ...member,
        openTasks: tasks.filter((task) => task.memberId === member.id && task.status !== 'done').length,
      })),
    );
  });

  router.post('/', (req, res) => {
    const member = store.add('members', {
      name: text(req.body.name, 'name', { required: true, max: 80 }),
      role: text(req.body.role, 'role', { max: 80 }),
    });
    res.status(201).json(member);
  });

  // Tasks assigned to a removed member stay in the system as unassigned.
  router.delete('/:id', (req, res) => {
    const member = find(store, 'members', req.params.id);
    for (const task of store.list('tasks')) {
      if (task.memberId === member.id) task.memberId = null;
    }
    store.remove('members', member.id);
    res.status(204).end();
  });

  return router;
};

const { Router } = require('express');
const { HttpError, text, find } = require('../validate');

module.exports = (store) => {
  const router = Router();

  router.get('/', (req, res) => {
    const tasks = store.list('tasks');
    res.json(
      store.list('projects').map((project) => {
        const own = tasks.filter((task) => task.projectId === project.id);
        return {
          ...project,
          taskCount: own.length,
          doneCount: own.filter((task) => task.status === 'done').length,
        };
      }),
    );
  });

  router.post('/', (req, res) => {
    const project = store.add('projects', {
      name: text(req.body.name, 'name', { required: true, max: 80 }),
      description: text(req.body.description, 'description', { max: 500 }),
    });
    res.status(201).json(project);
  });

  router.put('/:id', (req, res) => {
    const project = find(store, 'projects', req.params.id);
    const body = { ...project, ...req.body };
    res.json(
      store.update('projects', project.id, {
        name: text(body.name, 'name', { required: true, max: 80 }),
        description: text(body.description, 'description', { max: 500 }),
      }),
    );
  });

  router.delete('/:id', (req, res) => {
    const project = find(store, 'projects', req.params.id);
    if (store.list('tasks').some((task) => task.projectId === project.id)) {
      throw new HttpError(409, 'Delete or move the tasks in this project first');
    }
    store.remove('projects', project.id);
    res.status(204).end();
  });

  return router;
};

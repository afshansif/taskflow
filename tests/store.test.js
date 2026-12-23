const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/store');

test('data survives a restart', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taskflow-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'nested', 'store.json');

  const first = new Store(file);
  const project = first.add('projects', { name: 'Persistent' });

  const second = new Store(file);
  assert.equal(second.get('projects', project.id).name, 'Persistent');
  assert.notEqual(second.add('projects', { name: 'Next' }).id, project.id);
});

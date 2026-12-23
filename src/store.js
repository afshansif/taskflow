const fs = require('node:fs');
const path = require('node:path');

const EMPTY = { nextId: 1, projects: [], members: [], tasks: [] };

/**
 * Small JSON-file data store. Pass no file path to keep everything in memory,
 * which is what the tests do.
 */
class Store {
  constructor(file) {
    this.file = file;
    this.data = structuredClone(EMPTY);
    if (file && fs.existsSync(file)) {
      this.data = { ...this.data, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
    }
  }

  // Write to a temporary file first so a crash cannot leave a half-written store.
  save() {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }

  list(collection) {
    return this.data[collection];
  }

  get(collection, id) {
    return this.data[collection].find((item) => item.id === id);
  }

  add(collection, fields) {
    const item = { id: this.data.nextId++, ...fields, createdAt: new Date().toISOString() };
    this.data[collection].push(item);
    this.save();
    return item;
  }

  update(collection, id, fields) {
    const item = this.get(collection, id);
    Object.assign(item, fields);
    this.save();
    return item;
  }

  remove(collection, id) {
    this.data[collection] = this.data[collection].filter((item) => item.id !== id);
    this.save();
  }
}

module.exports = { Store };

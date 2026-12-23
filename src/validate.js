class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function text(value, field, { required = false, max = 200 } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new HttpError(400, `${field} is required`);
    return '';
  }
  if (typeof value !== 'string') throw new HttpError(400, `${field} must be text`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new HttpError(400, `${field} is required`);
  if (trimmed.length > max) throw new HttpError(400, `${field} must be ${max} characters or fewer`);
  return trimmed;
}

function oneOf(value, field, allowed, fallback) {
  if (value === undefined) return fallback;
  if (!allowed.includes(value)) {
    throw new HttpError(400, `${field} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

function date(value, field) {
  if (value === undefined || value === null || value === '') return null;
  const valid =
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value);
  if (!valid) throw new HttpError(400, `${field} must be a valid date (YYYY-MM-DD)`);
  return value;
}

/** Look up a record by id and fail with 404 when it does not exist. */
function find(store, collection, id) {
  const item = store.get(collection, Number(id));
  if (!item) throw new HttpError(404, `${collection.slice(0, -1)} not found`);
  return item;
}

/** Check an optional reference from one record to another. */
function reference(store, collection, value, field) {
  if (value === undefined || value === null || value === '') return null;
  if (!store.get(collection, Number(value))) throw new HttpError(400, `${field} does not exist`);
  return Number(value);
}

module.exports = { HttpError, text, oneOf, date, find, reference };

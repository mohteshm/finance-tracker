function invalidQuery(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function parseDateOnly(value, field) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw invalidQuery(`${field} must use YYYY-MM-DD format`);
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw invalidQuery(`${field} is not a valid date`);
  }
  return date;
}

function parsePositiveInteger(value, fallback, field, maximum) {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw invalidQuery(`${field} must be a positive integer`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) {
    throw invalidQuery(`${field} must be a safe integer`);
  }
  if (maximum && parsed > maximum) {
    throw invalidQuery(`${field} must not exceed ${maximum}`);
  }
  return parsed;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseTransactionQuery(query, userId, options = {}) {
  const filter = { user: userId };
  let from = query.from !== undefined ? parseDateOnly(query.from, 'from') : null;
  let toExclusive = query.to !== undefined
    ? new Date(parseDateOnly(query.to, 'to').getTime() + 24 * 60 * 60 * 1000)
    : null;

  if (!from && !toExclusive && options.defaultCurrentMonth) {
    const now = new Date();
    from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    toExclusive = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  }
  if (from && toExclusive && from >= toExclusive) {
    throw invalidQuery('from must be on or before to');
  }
  if (from || toExclusive) {
    filter.date = {};
    if (from) {
      filter.date.$gte = from;
    }
    if (toExclusive) {
      filter.date.$lt = toExclusive;
    }
  }

  if (query.type !== undefined) {
    if (!['income', 'expense'].includes(query.type)) {
      throw invalidQuery('type must be income or expense');
    }
    filter.type = query.type;
  }
  if (query.category !== undefined) {
    if (typeof query.category !== 'string' || !query.category.trim() || query.category.length > 80) {
      throw invalidQuery('category must be a non-empty string of at most 80 characters');
    }
    filter.category = new RegExp(`^${escapeRegex(query.category.trim())}$`, 'i');
  }
  if (query.search !== undefined) {
    if (typeof query.search !== 'string' || !query.search.trim() || query.search.length > 100) {
      throw invalidQuery('search must be a non-empty string of at most 100 characters');
    }
    const pattern = new RegExp(escapeRegex(query.search.trim()), 'i');
    filter.$or = [{ category: pattern }, { description: pattern }];
  }

  const result = { filter, from, toExclusive };
  if (options.pagination !== false) {
    result.page = parsePositiveInteger(query.page, 1, 'page');
    result.limit = parsePositiveInteger(query.limit, 20, 'limit', 100);
  }
  return result;
}

module.exports = { parseDateOnly, parseTransactionQuery };

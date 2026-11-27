function nextOccurrence(
  date,
  frequency,
  anchorDay = date.getUTCDate(),
  anchorMonth = date.getUTCMonth(),
) {
  const next = new Date(date);

  if (frequency === 'daily') {
    next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }
  if (frequency === 'weekly') {
    next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  if (frequency === 'monthly') {
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
    next.setUTCDate(Math.min(anchorDay, lastDay));
    return next;
  }
  if (frequency === 'yearly') {
    next.setUTCDate(1);
    next.setUTCFullYear(next.getUTCFullYear() + 1);
    next.setUTCMonth(anchorMonth);
    const lastDay = new Date(Date.UTC(next.getUTCFullYear(), anchorMonth + 1, 0)).getUTCDate();
    next.setUTCDate(Math.min(anchorDay, lastDay));
    return next;
  }

  throw new Error(`Unsupported recurrence frequency: ${frequency}`);
}

module.exports = { nextOccurrence };

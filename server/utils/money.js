function toMinorUnits(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }

  const scaledAmount = amount * 100;
  const minorUnits = Math.round(scaledAmount);
  if (
    !Number.isSafeInteger(minorUnits) ||
    minorUnits <= 0 ||
    Math.abs(scaledAmount - minorUnits) > 1e-7
  ) {
    return null;
  }
  return minorUnits;
}

function fromMinorUnits(minorUnits) {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new TypeError('Money value must be a safe integer in minor units');
  }
  return minorUnits / 100;
}

function formatMinorUnits(minorUnits) {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) {
    throw new TypeError('Money value must be a non-negative safe integer in minor units');
  }
  return `${Math.floor(minorUnits / 100)}.${String(minorUnits % 100).padStart(2, '0')}`;
}

function serializeAmount(doc, result) {
  if (result.amountCents !== undefined) {
    result.amount = fromMinorUnits(result.amountCents);
  }
  delete result.amountCents;
  return result;
}

module.exports = { toMinorUnits, fromMinorUnits, formatMinorUnits, serializeAmount };

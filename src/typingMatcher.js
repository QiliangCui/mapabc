export function normalizeGuess(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compactGuess(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function formatAnimalLabel(name, displayCase = 'upper') {
  const clean = String(name || '').trim();
  if (displayCase === 'lower') {
    return clean.toLowerCase();
  }
  if (displayCase === 'title') {
    return clean;
  }
  return clean.toUpperCase();
}

export function findPrefixMatches(rawInput, animals) {
  const norm = normalizeGuess(rawInput);
  const compact = compactGuess(rawInput);
  if (!norm && !compact) {
    return [];
  }

  return (animals || []).filter((animal) => {
    if (animal.matched) return false;
    const targetNorm = normalizeGuess(animal.name);
    const targetCompact = compactGuess(animal.name);
    return (
      (norm.length > 0 && targetNorm.startsWith(norm)) ||
      (compact.length > 0 && targetCompact.startsWith(compact))
    );
  });
}

export function matchAnimalGuess(rawInput, animals) {
  const norm = normalizeGuess(rawInput);
  const compact = compactGuess(rawInput);
  if (!norm && !compact) {
    return { status: 'none', animal: null };
  }

  const list = animals || [];
  const isExact = (animal) => {
    const targetNorm = normalizeGuess(animal.name);
    const targetCompact = compactGuess(animal.name);
    return (
      (norm.length > 0 && targetNorm === norm) ||
      (compact.length > 0 && targetCompact === compact)
    );
  };

  const unmatchedHit = list.find((animal) => !animal.matched && isExact(animal));
  if (unmatchedHit) {
    return { status: 'matched', animal: unmatchedHit };
  }

  const alreadyHit = list.find((animal) => animal.matched && isExact(animal));
  if (alreadyHit) {
    return { status: 'already-matched', animal: alreadyHit };
  }

  return { status: 'none', animal: null };
}

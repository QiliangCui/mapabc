export const MIN_ANIMALS = 10;
export const MAX_ANIMALS = 20;

export function getCardDimensionsForCount(stageWidth, count = MIN_ANIMALS) {
  const width = Number(stageWidth) || 800;
  const dense = Number(count) > 12;

  if (width < 740) {
    return dense
      ? { width: 88, height: 98, dense: true }
      : { width: 98, height: 108, dense: false };
  }

  return dense
    ? { width: 102, height: 112, dense: true }
    : { width: 114, height: 120, dense: false };
}

export function computeMaxNonOverlapSlots(
  stageWidth,
  stageHeight,
  cardDims = { width: 96, height: 104 },
  padding = 12,
  gap = 10
) {
  const usableW = Math.max(0, (Number(stageWidth) || 0) - padding * 2);
  const usableH = Math.max(0, (Number(stageHeight) || 0) - padding * 2);
  const cardW = Math.max(40, Number(cardDims?.width) || 96);
  const cardH = Math.max(40, Number(cardDims?.height) || 104);

  const cols = Math.floor((usableW + gap) / (cardW + gap));
  const rows = Math.floor((usableH + gap) / (cardH + gap));
  return Math.max(0, cols * rows);
}

export function computeTargetAnimalCount({
  stageWidth = 900,
  stageHeight = 560,
  regionBounds,
  zoomDelta = 0
} = {}) {
  let geoArea = 1000;
  if (Array.isArray(regionBounds) && regionBounds.length === 2) {
    const [[south, west], [north, east]] = regionBounds;
    const latSpan = Math.max(0.1, Math.abs(Number(north) - Number(south)));
    const lngSpan = Math.max(0.1, Math.abs(Number(east) - Number(west)));
    geoArea = latSpan * lngSpan;
  }

  let baseCount = 10;
  if (geoArea >= 3000) {
    baseCount = 16;
  } else if (geoArea >= 1800) {
    baseCount = 15;
  } else if (geoArea >= 1000) {
    baseCount = 14;
  } else if (geoArea >= 450) {
    baseCount = 12;
  } else if (geoArea >= 160) {
    baseCount = 11;
  }

  if (Number(stageWidth) < 740 && zoomDelta <= 0 && baseCount > 12) {
    baseCount -= 1;
  }

  const zoomBonus = zoomDelta > 0 ? Math.round(Number(zoomDelta) * 3) : 0;
  const rawTarget = Math.min(MAX_ANIMALS, Math.max(MIN_ANIMALS, baseCount + zoomBonus));

  const cardDims = getCardDimensionsForCount(stageWidth, rawTarget);
  const maxSlots = computeMaxNonOverlapSlots(stageWidth, stageHeight, cardDims, 12, 10);
  if (maxSlots <= 0) {
    return MIN_ANIMALS;
  }
  return Math.min(MAX_ANIMALS, Math.min(rawTarget, Math.max(1, maxSlots)));
}

export function hasAnyOverlap(cards, minGap = 0) {
  for (let i = 0; i < cards.length; i += 1) {
    const a = cards[i];
    for (let j = i + 1; j < cards.length; j += 1) {
      const b = cards[j];
      const overlapX =
        Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) + minGap;
      const overlapY =
        Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y) + minGap;
      if (overlapX > 0 && overlapY > 0) {
        return true;
      }
    }
  }
  return false;
}

function clampCard(node, containerWidth, containerHeight, padding) {
  const minX = padding;
  const maxX = Math.max(padding, containerWidth - padding - node.width);
  const minY = padding;
  const maxY = Math.max(padding, containerHeight - padding - node.height);
  node.x = Math.min(maxX, Math.max(minX, node.x));
  node.y = Math.min(maxY, Math.max(minY, node.y));
}

function gridFallbackPlacement(nodes, containerWidth, containerHeight, padding, gap) {
  const usableW = Math.max(120, containerWidth - padding * 2);
  const usableH = Math.max(120, containerHeight - padding * 2);
  const sampleW = nodes[0]?.width || 104;
  const sampleH = nodes[0]?.height || 112;

  const stepX = sampleW + gap;
  const stepY = sampleH + gap;
  const cols = Math.max(1, Math.floor((usableW + gap) / stepX));
  const rows = Math.max(1, Math.floor((usableH + gap) / stepY));

  const slots = [];
  const totalGridW = cols * sampleW + (cols - 1) * gap;
  const totalGridH = rows * sampleH + (rows - 1) * gap;
  const offsetX = padding + Math.max(0, (usableW - totalGridW) / 2);
  const offsetY = padding + Math.max(0, (usableH - totalGridH) / 2);

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      slots.push({
        x: offsetX + c * stepX,
        y: offsetY + r * stepY,
        used: false
      });
    }
  }

  if (slots.length < nodes.length) {
    const tightCols = Math.max(1, Math.ceil(Math.sqrt(nodes.length * (usableW / usableH))));
    const tightRows = Math.max(1, Math.ceil(nodes.length / tightCols));
    const cellW = usableW / tightCols;
    const cellH = usableH / tightRows;
    slots.length = 0;
    for (let r = 0; r < tightRows; r += 1) {
      for (let c = 0; c < tightCols; c += 1) {
        slots.push({
          x: padding + c * cellW + Math.max(0, (cellW - sampleW) / 2),
          y: padding + r * cellH + Math.max(0, (cellH - sampleH) / 2),
          used: false
        });
      }
    }
  }

  const ordered = [...nodes].sort((a, b) => a.index - b.index);
  for (const node of ordered) {
    let bestSlot = null;
    let bestDist = Infinity;
    for (const slot of slots) {
      if (slot.used) continue;
      const sx = slot.x + node.width / 2;
      const sy = slot.y + node.height / 2;
      const dist = Math.hypot(sx - node.anchorX, sy - node.anchorY);
      if (dist < bestDist) {
        bestDist = dist;
        bestSlot = slot;
      }
    }
    if (bestSlot) {
      bestSlot.used = true;
      node.x = bestSlot.x;
      node.y = bestSlot.y;
      clampCard(node, containerWidth, containerHeight, padding);
    }
  }
}

export function solveCardLayout(items, container, options = {}) {
  const width = Math.max(240, Number(container?.width) || 800);
  const height = Math.max(240, Number(container?.height) || 600);
  const padding = Number.isFinite(container?.padding) ? container.padding : 14;
  const gap = Number.isFinite(options.gap) ? options.gap : 10;
  const maxIterations = Number.isFinite(options.maxIterations) ? options.maxIterations : 260;

  const nodes = (items || []).map((item, index) => {
    const w = Number(item.width) || 104;
    const h = Number(item.height) || 112;
    const anchorX = Number(item.anchorX) || width / 2;
    const anchorY = Number(item.anchorY) || height / 2;
    const node = {
      id: item.id,
      index,
      width: w,
      height: h,
      anchorX,
      anchorY,
      x: anchorX - w / 2,
      y: anchorY - h / 2
    };
    clampCard(node, width, height, padding);
    return node;
  });

  for (let iter = 0; iter < maxIterations; iter += 1) {
    let moved = false;
    const springStrength = iter < maxIterations * 0.55 ? 0.08 : 0;

    if (springStrength > 0) {
      for (const node of nodes) {
        const targetX = node.anchorX - node.width / 2;
        const targetY = node.anchorY - node.height / 2;
        node.x += (targetX - node.x) * springStrength;
        node.y += (targetY - node.y) * springStrength;
        clampCard(node, width, height, padding);
      }
    }

    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];

        const aCx = a.x + a.width / 2;
        const aCy = a.y + a.height / 2;
        const bCx = b.x + b.width / 2;
        const bCy = b.y + b.height / 2;

        const reqX = (a.width + b.width) / 2 + gap;
        const reqY = (a.height + b.height) / 2 + gap;

        let dx = bCx - aCx;
        let dy = bCy - aCy;

        if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
          const angle = ((i * 7 + j * 13) % 12) * ((Math.PI * 2) / 12);
          dx = Math.cos(angle) * 2;
          dy = Math.sin(angle) * 2;
        }

        const penX = reqX - Math.abs(dx);
        const penY = reqY - Math.abs(dy);

        if (penX > 0 && penY > 0) {
          moved = true;
          if (penX < penY) {
            const sign = dx >= 0 ? 1 : -1;
            const push = penX * 0.52;
            a.x -= sign * push;
            b.x += sign * push;
          } else {
            const sign = dy >= 0 ? 1 : -1;
            const push = penY * 0.52;
            a.y -= sign * push;
            b.y += sign * push;
          }
          clampCard(a, width, height, padding);
          clampCard(b, width, height, padding);
        }
      }
    }

    if (!moved && !hasAnyOverlap(nodes, gap * 0.5)) {
      break;
    }
  }

  if (hasAnyOverlap(nodes, 2)) {
    gridFallbackPlacement(nodes, width, height, padding, gap);
  }

  return nodes.map((node) => {
    const x = Math.round(node.x);
    const y = Math.round(node.y);
    const centerX = x + node.width / 2;
    const centerY = y + node.height / 2;
    const nudgedDistance = Math.hypot(centerX - node.anchorX, centerY - node.anchorY);
    return {
      id: node.id,
      anchorX: Math.round(node.anchorX),
      anchorY: Math.round(node.anchorY),
      x,
      y,
      centerX: Math.round(centerX),
      centerY: Math.round(centerY),
      width: node.width,
      height: node.height,
      nudgedDistance: Math.round(nudgedDistance),
      isNudged: nudgedDistance > 14
    };
  });
}

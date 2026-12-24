const CONFETTI_COLORS = [
  '#FBBF24',
  '#38BDF8',
  '#34D399',
  '#FB7185',
  '#F97316',
  '#A3E635'
];

export function launchConfetti(container, options = {}) {
  if (!container) return;
  const count = options.count ?? 26;
  const originX = options.originX ?? 50;
  const originY = options.originY ?? 45;

  const fragment = document.createDocumentFragment();
  const pieces = [];

  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement('span');
    piece.className = 'confetti-piece';
    const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
    const distance = 60 + Math.random() * 140;
    const dx = Math.round(Math.cos(angle) * distance);
    const dy = Math.round(Math.sin(angle) * distance + 40);
    const rot = Math.round((Math.random() - 0.5) * 540);
    const size = 7 + Math.round(Math.random() * 6);

    piece.style.left = `${originX}%`;
    piece.style.top = `${originY}%`;
    piece.style.width = `${size}px`;
    piece.style.height = `${Math.round(size * 0.65)}px`;
    piece.style.backgroundColor = color;
    piece.style.setProperty('--dx', `${dx}px`);
    piece.style.setProperty('--dy', `${dy}px`);
    piece.style.setProperty('--rot', `${rot}deg`);

    fragment.appendChild(piece);
    pieces.push(piece);
  }

  container.appendChild(fragment);

  setTimeout(() => {
    for (const piece of pieces) {
      piece.remove();
    }
  }, 1100);
}

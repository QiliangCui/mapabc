const CATEGORY_STYLES = {
  mammal: { bg: '#FFF1D6', ring: '#F59E0B', accent: '#D97706', fur: '#FBBF24', detail: '#92400E' },
  bird: { bg: '#E0F7FF', ring: '#38BDF8', accent: '#0284C7', fur: '#7DD3FC', detail: '#0369A1' },
  sea: { bg: '#DCFCE7', ring: '#2DD4BF', accent: '#0F766E', fur: '#5EEAD4', detail: '#115E59' },
  reptile: { bg: '#ECFCCB', ring: '#84CC16', accent: '#4D7C0F', fur: '#A3E635', detail: '#3F6212' }
};

function sanitizeText(value) {
  return String(value || '')
    .replace(/[<>&"']/g, '')
    .slice(0, 24);
}

function pickMascotShape(nameLower, category, style) {
  if (/panda/.test(nameLower)) {
    return `
      <circle cx="60" cy="60" r="26" fill="#FFFFFF" stroke="#1F2937" stroke-width="3"/>
      <circle cx="40" cy="40" r="9" fill="#1F2937"/>
      <circle cx="80" cy="40" r="9" fill="#1F2937"/>
      <ellipse cx="49" cy="57" rx="7" ry="9" transform="rotate(-15 49 57)" fill="#1F2937"/>
      <ellipse cx="71" cy="57" rx="7" ry="9" transform="rotate(15 71 57)" fill="#1F2937"/>
      <circle cx="50" cy="56" r="2.5" fill="#FFFFFF"/>
      <circle cx="70" cy="56" r="2.5" fill="#FFFFFF"/>
      <ellipse cx="60" cy="66" rx="5" ry="3.5" fill="#1F2937"/>
      <path d="M54 73 Q60 78 66 73" fill="none" stroke="#1F2937" stroke-width="2.5" stroke-linecap="round"/>
      <circle cx="42" cy="67" r="4" fill="#FDA4AF" opacity="0.75"/>
      <circle cx="78" cy="67" r="4" fill="#FDA4AF" opacity="0.75"/>
    `;
  }
  if (/penguin/.test(nameLower)) {
    return `
      <ellipse cx="60" cy="64" rx="22" ry="26" fill="#1E293B"/>
      <ellipse cx="60" cy="68" rx="14" ry="19" fill="#FFFFFF"/>
      <circle cx="52" cy="53" r="3" fill="#FFFFFF"/><circle cx="52" cy="53" r="1.5" fill="#0F172A"/>
      <circle cx="68" cy="53" r="3" fill="#FFFFFF"/><circle cx="68" cy="53" r="1.5" fill="#0F172A"/>
      <polygon points="55,59 65,59 60,67" fill="#FB923C"/>
      <ellipse cx="50" cy="89" rx="6" ry="3" fill="#FB923C"/>
      <ellipse cx="70" cy="89" rx="6" ry="3" fill="#FB923C"/>
    `;
  }
  if (/elephant|mammoth/.test(nameLower)) {
    return `
      <circle cx="35" cy="58" r="14" fill="#94A3B8"/>
      <circle cx="85" cy="58" r="14" fill="#94A3B8"/>
      <circle cx="60" cy="58" r="22" fill="#CBD5E1"/>
      <path d="M56 64 Q56 83 68 82" fill="none" stroke="#94A3B8" stroke-width="9" stroke-linecap="round"/>
      <circle cx="52" cy="53" r="3" fill="#1E293B"/>
      <circle cx="68" cy="53" r="3" fill="#1E293B"/>
      <circle cx="46" cy="62" r="3.5" fill="#FDA4AF" opacity="0.7"/>
      <circle cx="74" cy="62" r="3.5" fill="#FDA4AF" opacity="0.7"/>
    `;
  }
  if (/lion|tiger|cheetah|leopard|jaguar|puma|lynx|bobcat|cat/.test(nameLower)) {
    const isLion = /lion/.test(nameLower);
    const mane = isLion ? `<circle cx="60" cy="58" r="31" fill="#D97706"/>` : '';
    const ear = `<circle cx="41" cy="40" r="8" fill="#F59E0B"/><circle cx="79" cy="40" r="8" fill="#F59E0B"/>`;
    return `
      ${mane}
      ${ear}
      <circle cx="60" cy="60" r="23" fill="#FBBF24"/>
      <ellipse cx="60" cy="68" rx="10" ry="7" fill="#FEF3C7"/>
      <circle cx="51" cy="55" r="3" fill="#1F2937"/>
      <circle cx="69" cy="55" r="3" fill="#1F2937"/>
      <polygon points="56,64 64,64 60,69" fill="#EA580C"/>
      <path d="M54 72 Q60 76 66 72" fill="none" stroke="#78350F" stroke-width="2.2" stroke-linecap="round"/>
    `;
  }
  if (category === 'bird' || /eagle|owl|parrot|macaw|toucan|flamingo|swan|duck|crane|kiwi|emu|peacock|pelican|puffin|robin|heron|hawk|ibis|stork|ostrich|albatross/.test(nameLower)) {
    return `
      <ellipse cx="60" cy="64" rx="22" ry="23" fill="${style.fur}" stroke="${style.accent}" stroke-width="2.5"/>
      <ellipse cx="60" cy="70" rx="13" ry="14" fill="#FFFFFF" opacity="0.88"/>
      <path d="M38 62 Q30 70 40 76" fill="${style.accent}"/>
      <path d="M82 62 Q90 70 80 76" fill="${style.accent}"/>
      <circle cx="52" cy="55" r="3.2" fill="#1E293B"/>
      <circle cx="68" cy="55" r="3.2" fill="#1E293B"/>
      <polygon points="55,60 65,60 60,69" fill="#F97316"/>
    `;
  }
  if (category === 'sea' || /whale|dolphin|seal|walrus|otter|manatee|orca|shark|crab|salmon|lobster/.test(nameLower)) {
    return `
      <ellipse cx="58" cy="62" rx="25" ry="18" fill="${style.fur}" stroke="${style.accent}" stroke-width="2.5"/>
      <path d="M81 62 Q94 51 91 62 Q94 73 81 62 Z" fill="${style.accent}"/>
      <ellipse cx="54" cy="68" rx="15" ry="8" fill="#FFFFFF" opacity="0.8"/>
      <circle cx="46" cy="57" r="3" fill="#0F172A"/>
      <path d="M40 65 Q48 70 55 66" fill="none" stroke="#0F172A" stroke-width="2.3" stroke-linecap="round"/>
      <circle cx="72" cy="40" r="3" fill="#38BDF8" opacity="0.7"/>
      <circle cx="78" cy="33" r="2" fill="#38BDF8" opacity="0.7"/>
    `;
  }
  if (category === 'reptile' || /turtle|frog|iguana|lizard|gecko|alligator|crocodile|cobra|chameleon|toad|anaconda|komodo/.test(nameLower)) {
    return `
      <ellipse cx="60" cy="65" rx="24" ry="19" fill="${style.fur}" stroke="${style.accent}" stroke-width="2.5"/>
      <circle cx="48" cy="46" r="8" fill="${style.fur}" stroke="${style.accent}" stroke-width="2"/>
      <circle cx="72" cy="46" r="8" fill="${style.fur}" stroke="${style.accent}" stroke-width="2"/>
      <circle cx="48" cy="46" r="3.2" fill="#1E293B"/>
      <circle cx="72" cy="46" r="3.2" fill="#1E293B"/>
      <path d="M49 66 Q60 74 71 66" fill="none" stroke="#1E293B" stroke-width="2.6" stroke-linecap="round"/>
      <circle cx="44" cy="63" r="3.5" fill="#FDA4AF" opacity="0.75"/>
      <circle cx="76" cy="63" r="3.5" fill="#FDA4AF" opacity="0.75"/>
    `;
  }

  return `
    <circle cx="41" cy="42" r="10" fill="${style.fur}" stroke="${style.accent}" stroke-width="2.5"/>
    <circle cx="79" cy="42" r="10" fill="${style.fur}" stroke="${style.accent}" stroke-width="2.5"/>
    <circle cx="60" cy="62" r="24" fill="${style.fur}" stroke="${style.accent}" stroke-width="2.5"/>
    <ellipse cx="60" cy="69" rx="11" ry="8" fill="#FFFBEB"/>
    <circle cx="51" cy="56" r="3.2" fill="#1E293B"/>
    <circle cx="69" cy="56" r="3.2" fill="#1E293B"/>
    <ellipse cx="60" cy="65" rx="4.2" ry="3" fill="${style.detail}"/>
    <path d="M54 72 Q60 76 66 72" fill="none" stroke="${style.detail}" stroke-width="2.3" stroke-linecap="round"/>
  `;
}

export function createAnimalStickerSvg(animal) {
  const category = animal?.category || 'mammal';
  const style = CATEGORY_STYLES[category] || CATEGORY_STYLES.mammal;
  const name = sanitizeText(animal?.name || 'Animal');
  const nameLower = name.toLowerCase();
  const mascot = pickMascotShape(nameLower, category, style);

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 100" role="img" aria-label="${name}">
  <rect width="120" height="100" rx="16" fill="${style.bg}"/>
  <circle cx="60" cy="56" r="40" fill="#FFFFFF" opacity="0.75" stroke="${style.ring}" stroke-width="2.5" stroke-dasharray="5 4"/>
  ${mascot}
</svg>`;
}

export function createAnimalStickerDataUri(animal) {
  const svg = createAnimalStickerSvg(animal);
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

// 1.6.6a: Kendi avatarını oluştur. Avatar küçük bir parça listesi olarak saklanır (resim yok),
// telefonda SVG olarak çizilir. Şu An Ekibi'nin kendine özel bir avatarı vardır ({ t: 'team' }).
import { useEffect, useState } from 'react';

import { ensureSession, supabase } from '@/lib/supabase';

export type AvatarCfg = {
  t?: 'team';
  skin: number;
  face: string;
  hair: string;
  hc: number;
  eyes: string;
  brow: string;
  nose: string;
  mouth: string;
  beard: string;
  glass: string;
  hat: string;
  ear: string;
  fx: string;
  shirt: string;
  sc: number;
  bg: number;
  pat: string;
  badge: string;
};

// ---- Parçalar ----
export const SKIN = ['#FDE7D4', '#FAD7B5', '#F1C29A', '#E0A979', '#C98B5B', '#A8693E', '#7E4A2A', '#5A321C'];
export const HC = ['#1B120D', '#3B2416', '#6B3F22', '#9A6234', '#C98F45', '#E8C46A', '#F3E3B0', '#B83A2E', '#E06C9F', '#5B7BE6', '#3FA37A', '#8E5BD6', '#9CA3AF', '#F5F5F4'];
export const SHIRTC = ['#0E8C86', '#F0602F', '#5B5BE6', '#EC4899', '#7C3AED', '#0FA58C', '#F59E0B', '#1F2937', '#DC2626', '#38BDF8', '#84CC16', '#FFFFFF'];
export const BGC = ['#FFE3CF', '#DCEBFF', '#E2F7EE', '#F3E3FF', '#FFF4C2', '#FDE2E4', '#E0F2FE', '#ECFCCB', '#F5F5F4', '#FFEDD5', '#CFFAFE', '#EDE9FE'];
export const FACES = ['oval', 'round', 'long', 'square', 'heart'];
const FACE: Record<string, [number, number]> = { oval: [27, 32], round: [31, 31], long: [25, 36], square: [29, 31], heart: [29, 33] };
export const HAIRS = ['short', 'buzz', 'side', 'quiff', 'spiky', 'mohawk', 'undercut', 'curly', 'afro', 'wavy', 'bob', 'long', 'ponytail', 'pigtails', 'bun', 'topknot', 'braids', 'mullet', 'fringe', 'shag', 'longcurly', 'sidelong', 'halfup', 'longfringe', 'waist', 'bald', 'hijab'];
export const EYES = ['dot', 'happy', 'big', 'wink', 'sleepy', 'star', 'heart', 'lash', 'narrow', 'surprised'];
export const BROWS = ['flat', 'arch', 'thick', 'angry', 'worried', 'none'];
export const NOSES = ['none', 'dot', 'round', 'line', 'big'];
export const MOUTHS = ['smile', 'open', 'flat', 'tongue', 'grin', 'smirk', 'o', 'teeth', 'sad', 'kiss'];
export const BEARDS = ['none', 'stubble', 'full', 'must', 'goatee', 'chin', 'handlebar', 'long'];
export const GLASSES = ['none', 'round', 'sun', 'square', 'cat', 'monocle'];
export const HATS = ['none', 'beanie', 'cap', 'capback', 'bucket', 'headphones', 'bandana', 'beret', 'headband', 'flower', 'crown', 'grad'];
export const EARS = ['none', 'stud', 'hoop', 'double'];
export const FACEX = ['none', 'freckles', 'mole', 'blush', 'bandaid', 'scar'];
export const SHIRTS = ['tee', 'hoodie', 'collar', 'vneck', 'stripe', 'turtle', 'jacket', 'overall', 'sweater', 'tank'];
export const PATS = ['none', 'dots', 'stripes', 'waves', 'stars', 'grid'];
export const BADGES = ['', '🎸', '⚽', '📚', '🐱', '🐶', '🎮', '☕', '🌱', '🏀', '🎨', '✈️', '🎧', '📷', '🍕', '💪'];

export const DEFAULT_AVATAR: AvatarCfg = {
  skin: 2, face: 'oval', hair: 'short', hc: 2, eyes: 'dot', brow: 'flat', nose: 'dot', mouth: 'smile', beard: 'none',
  glass: 'none', hat: 'none', ear: 'none', fx: 'none', shirt: 'tee', sc: 0, bg: 0, pat: 'none', badge: '',
};

export function normalize(raw: any): AvatarCfg | null {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.t === 'team') return { ...DEFAULT_AVATAR, t: 'team' };
  const n = (v: any, max: number, d: number) => (Number.isInteger(v) && v >= 0 && v < max ? v : d);
  const s = (v: any, list: string[], d: string) => (typeof v === 'string' && list.includes(v) ? v : d);
  if (typeof raw.hair !== 'string') return null;
  return {
    skin: n(raw.skin, SKIN.length, 2), face: s(raw.face, FACES, 'oval'), hair: s(raw.hair, HAIRS, 'short'), hc: n(raw.hc, HC.length, 2),
    eyes: s(raw.eyes, EYES, 'dot'), brow: s(raw.brow, BROWS, 'flat'), nose: s(raw.nose, NOSES, 'dot'), mouth: s(raw.mouth, MOUTHS, 'smile'),
    beard: s(raw.beard, BEARDS, 'none'), glass: s(raw.glass, GLASSES, 'none'), hat: s(raw.hat, HATS, 'none'), ear: s(raw.ear, EARS, 'none'),
    fx: s(raw.fx, FACEX, 'none'), shirt: s(raw.shirt, SHIRTS, 'tee'), sc: n(raw.sc, SHIRTC.length, 0), bg: n(raw.bg, BGC.length, 0),
    pat: s(raw.pat, PATS, 'none'), badge: s(raw.badge, BADGES, ''),
  };
}

// ---- Zar: arkadaşlarının kullandığı parçalara daha az ağırlık verir ----
export function randomAvatar(avoid: AvatarCfg[] = []): AvatarCfg {
  const used = (k: keyof AvatarCfg, v: any) => avoid.filter((a) => a[k] === v).length;
  const pickW = <T,>(k: keyof AvatarCfg, list: T[], pNone?: number): T => {
    if (pNone !== undefined && Math.random() < pNone) return list[0];
    const w = list.map((v) => 1 / (1 + 2 * used(k, v)));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) {
      r -= w[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  };
  const idx = (n: number) => [...Array(n).keys()];
  const hair = pickW('hair', HAIRS);
  const masc = Math.random() < 0.5;
  return {
    skin: pickW('skin', idx(SKIN.length)),
    face: pickW('face', FACES),
    hair,
    hc: pickW('hc', idx(Math.random() < 0.75 ? 7 : HC.length)),
    eyes: pickW('eyes', EYES),
    brow: pickW('brow', BROWS.slice(0, 5)),
    nose: pickW('nose', NOSES),
    mouth: pickW('mouth', MOUTHS.filter((m) => m !== 'sad')),
    beard: masc && hair !== 'hijab' ? pickW('beard', BEARDS, 0.45) : 'none',
    glass: pickW('glass', GLASSES, 0.6),
    hat: hair === 'hijab' ? 'none' : pickW('hat', HATS, 0.6),
    ear: pickW('ear', EARS, 0.6),
    fx: pickW('fx', FACEX, 0.5),
    shirt: pickW('shirt', SHIRTS),
    sc: pickW('sc', idx(SHIRTC.length)),
    bg: pickW('bg', idx(BGC.length)),
    pat: pickW('pat', PATS, 0.5),
    badge: pickW('badge', BADGES, 0.5),
  };
}

export function sameish(a: AvatarCfg, b: AvatarCfg): boolean {
  const keys: (keyof AvatarCfg)[] = ['skin', 'face', 'hair', 'hc', 'eyes', 'brow', 'nose', 'mouth', 'beard', 'glass', 'hat', 'ear', 'fx', 'shirt', 'sc', 'bg', 'pat', 'badge'];
  return keys.filter((k) => a[k] !== b[k]).length < 2;
}

// ---- SVG çizimi ----
// 1.7.0r: 5 yeni uzun saç (uzun kıvırcık, yandan uzun, yarım topuz, kâküllü uzun, omuzdan dökülen)
function star(cx: number, cy: number, r: number, fill: string) {
  const pts = [...Array(10)].map((_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    return `${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`;
  });
  return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
}
function heart(cx: number, cy: number, s: number, fill: string) {
  return `<path d="M${cx} ${cy + s * 0.9} C${cx - s * 1.6} ${cy - s * 0.2} ${cx - s * 0.6} ${cy - s * 1.3} ${cx} ${cy - s * 0.35} C${cx + s * 0.6} ${cy - s * 1.3} ${cx + s * 1.6} ${cy - s * 0.2} ${cx} ${cy + s * 0.9}Z" fill="${fill}"/>`;
}
function sparkle(cx: number, cy: number, r: number, fill: string) {
  return `<path d="M${cx} ${cy - r} Q${cx + r * 0.2} ${cy - r * 0.2} ${cx + r} ${cy} Q${cx + r * 0.2} ${cy + r * 0.2} ${cx} ${cy + r} Q${cx - r * 0.2} ${cy + r * 0.2} ${cx - r} ${cy} Q${cx - r * 0.2} ${cy - r * 0.2} ${cx} ${cy - r}Z" fill="${fill}"/>`;
}

function hairBack(t: string, h: string): string {
  switch (t) {
    case 'long': return `<path d="M26 56 Q26 20 60 20 Q94 20 94 56 L96 98 Q86 102 84 94 L84 50 Q72 38 60 38 Q46 38 36 50 L36 94 Q32 102 24 98Z" fill="${h}"/>`;
    case 'wavy': return `<path d="M26 56 Q26 20 60 20 Q94 20 94 56 Q100 70 92 82 Q98 92 88 96 L84 50 Q60 34 36 50 L32 96 Q22 92 28 82 Q20 70 26 56Z" fill="${h}"/>`;
    case 'braids': return `<g fill="${h}"><path d="M28 54 Q28 22 60 22 Q92 22 92 54Z"/>${[0, 1, 2, 3].map((i) => `<circle cx="30" cy="${66 + i * 10}" r="6"/><circle cx="90" cy="${66 + i * 10}" r="6"/>`).join('')}</g>`;
    case 'ponytail': return `<path d="M84 40 Q104 46 100 80 Q96 90 90 84 Q96 62 82 50Z" fill="${h}"/>`;
    case 'pigtails': return `<circle cx="22" cy="58" r="11" fill="${h}"/><circle cx="98" cy="58" r="11" fill="${h}"/>`;
    case 'mullet': return `<path d="M32 60 L30 92 Q40 96 44 88 L42 60Z M88 60 L90 92 Q80 96 76 88 L78 60Z" fill="${h}"/>`;
    case 'bob': return `<path d="M26 54 Q26 20 60 20 Q94 20 94 54 L94 80 Q86 86 84 78 L84 50 Q60 34 36 50 L36 78 Q34 86 26 80Z" fill="${h}"/>`;
    case 'shag': return `<path d="M26 54 Q24 18 60 18 Q96 18 94 54 L96 84 L88 78 L84 88 L84 50 Q60 34 36 50 L36 88 L32 78 L24 84Z" fill="${h}"/>`;
    case 'hijab': return `<path d="M20 64 Q18 16 60 16 Q102 16 100 64 L104 120 L16 120Z" fill="${h}"/>`;
    case 'afro': return `<circle cx="60" cy="46" r="40" fill="${h}"/>`;
    case 'longcurly': return `<g fill="${h}"><path d="M26 56 Q26 20 60 20 Q94 20 94 56 L94 96 L84 96 L84 50 Q72 38 60 38 Q46 38 36 50 L36 96 L26 96Z"/>${[56, 66, 76, 86, 96].map((y, i) => `<circle cx="${i % 2 ? 24 : 27}" cy="${y}" r="8"/><circle cx="${i % 2 ? 96 : 93}" cy="${y}" r="8"/>`).join('')}<circle cx="31" cy="103" r="7"/><circle cx="89" cy="103" r="7"/></g>`;
    case 'sidelong': return `<path d="M26 56 Q26 20 60 20 Q94 20 94 56 L95 90 Q88 96 84 90 L84 50 Q72 38 60 38 Q46 38 36 50 L37 104 Q30 112 21 104Z" fill="${h}"/>`;
    case 'halfup': return `<g fill="${h}"><ellipse cx="60" cy="17" rx="12" ry="8"/><path d="M26 56 Q26 20 60 20 Q94 20 94 56 L96 98 Q86 102 84 94 L84 50 Q72 38 60 38 Q46 38 36 50 L36 94 Q32 102 24 98Z"/></g>`;
    case 'longfringe': return `<path d="M26 56 Q26 20 60 20 Q94 20 94 56 L96 98 Q86 102 84 94 L84 50 Q72 38 60 38 Q46 38 36 50 L36 94 Q32 102 24 98Z" fill="${h}"/>`;
    case 'waist': return `<path d="M26 56 Q26 20 60 20 Q94 20 94 56 L99 120 L84 120 L84 50 Q72 38 60 38 Q46 38 36 50 L36 120 L21 120Z" fill="${h}"/>`;
    default: return '';
  }
}
function hairFront(t: string, h: string): string {
  switch (t) {
    case 'short': return `<path d="M30 52 Q30 22 60 22 Q90 22 90 52 Q84 36 60 36 Q38 36 30 52Z" fill="${h}"/>`;
    case 'buzz': return `<path d="M31 50 Q31 26 60 26 Q89 26 89 50 Q80 38 60 38 Q40 38 31 50Z" fill="${h}" opacity="0.75"/>`;
    case 'side': return `<path d="M30 54 Q28 22 62 22 Q92 24 90 50 Q70 30 40 46Z" fill="${h}"/>`;
    case 'quiff': return `<path d="M30 52 Q30 30 50 26 Q60 8 82 18 Q92 26 90 52 Q84 36 60 36 Q38 36 30 52Z" fill="${h}"/>`;
    case 'spiky': return `<path d="M30 52 L32 30 L40 36 L44 18 L52 32 L60 14 L68 32 L76 18 L80 36 L88 30 L90 52 Q60 34 30 52Z" fill="${h}"/>`;
    case 'mohawk': return `<path d="M52 40 Q50 6 60 6 Q70 6 68 40Z" fill="${h}"/><path d="M31 50 Q31 32 52 32 L52 40 Q40 40 31 50Z M89 50 Q89 32 68 32 L68 40 Q80 40 89 50Z" fill="${h}" opacity="0.35"/>`;
    case 'undercut': return `<path d="M34 44 Q36 16 66 18 Q92 22 88 44 Q70 30 34 44Z" fill="${h}"/><path d="M31 52 Q31 40 36 40 L36 50Z M89 52 Q89 40 84 40 L84 50Z" fill="${h}" opacity="0.4"/>`;
    case 'curly': return `<g fill="${h}">${[30, 40, 50, 60, 70, 80, 90].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 30 : 36}" r="11"/>`).join('')}<circle cx="28" cy="48" r="8"/><circle cx="92" cy="48" r="8"/></g>`;
    case 'afro': return `<path d="M30 54 Q30 34 60 34 Q90 34 90 54 Q86 40 60 40 Q34 40 30 54Z" fill="${h}"/>`;
    case 'wavy': return `<path d="M30 52 Q30 22 60 22 Q90 22 90 52 Q80 34 70 42 Q62 32 52 42 Q42 34 30 52Z" fill="${h}"/>`;
    case 'bob': return `<path d="M30 50 L90 50 Q90 24 60 24 Q30 24 30 50Z" fill="${h}"/>`;
    case 'longcurly': return `<g fill="${h}">${[32, 42, 52, 62, 72, 82, 90].map((x, i) => `<circle cx="${x}" cy="${i % 2 ? 31 : 36}" r="9"/>`).join('')}</g>`;
    case 'sidelong': return `<path d="M29 60 Q25 22 62 22 Q94 24 90 52 Q78 32 58 40 Q42 46 34 64Z" fill="${h}"/>`;
    case 'longfringe': return `<path d="M29 58 Q28 22 60 22 Q92 22 91 58 L88 58 L87 49 Q60 46 33 49 L32 58Z" fill="${h}"/>`;
    case 'waist': return `<path d="M30 54 Q30 24 57 24 L60 31 L63 24 Q90 24 90 54 Q86 38 66 36 L60 33 L54 36 Q34 38 30 54Z" fill="${h}"/><path d="M25 70 Q30 76 35 72 L40 120 L26 120Z M95 70 Q90 76 85 72 L80 120 L94 120Z" fill="${h}"/>`;
    case 'long':
    case 'halfup':
    case 'bun':
    case 'ponytail':
    case 'braids':
    case 'pigtails': {
      const top = t === 'bun' ? `<circle cx="60" cy="14" r="11" fill="${h}"/>` : '';
      return `${top}<path d="M30 52 Q30 24 60 24 Q90 24 90 52 Q80 38 60 38 Q40 38 30 52Z" fill="${h}"/>`;
    }
    case 'topknot': return `<ellipse cx="60" cy="18" rx="8" ry="9" fill="${h}"/><path d="M31 50 Q31 28 60 28 Q89 28 89 50 Q80 38 60 38 Q40 38 31 50Z" fill="${h}"/>`;
    case 'mullet': return `<path d="M30 54 Q30 22 60 22 Q90 22 90 54 Q84 36 60 36 Q36 36 30 54Z" fill="${h}"/>`;
    case 'fringe': return `<path d="M30 54 Q28 22 60 22 Q92 22 90 54 L84 50 L78 54 L72 48 L66 54 L60 48 L54 54 L48 48 L42 54 L36 48Z" fill="${h}"/>`;
    case 'shag': return `<path d="M30 54 Q28 22 60 22 Q92 22 90 54 L82 46 L74 52 L66 44 L58 52 L50 44 L42 52 L36 46Z" fill="${h}"/>`;
    default: return '';
  }
}
function eyesSvg(t: string): string {
  const c = '#1F2937', L = 49, R = 71, Y = 60;
  const both = (f: (x: number) => string) => f(L) + f(R);
  switch (t) {
    case 'happy': return both((x) => `<path d="M${x - 5} ${Y + 1} Q${x} ${Y - 5} ${x + 5} ${Y + 1}" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`);
    case 'big': return both((x) => `<circle cx="${x}" cy="${Y}" r="5.5" fill="#fff" stroke="${c}" stroke-width="1.5"/><circle cx="${x + 1}" cy="${Y + 1}" r="3" fill="${c}"/>`);
    case 'wink': return `<circle cx="${L}" cy="${Y}" r="3.4" fill="${c}"/><path d="M${R - 5} ${Y} L${R + 5} ${Y}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
    case 'sleepy': return both((x) => `<path d="M${x - 5} ${Y - 1} Q${x} ${Y + 4} ${x + 5} ${Y - 1}" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`);
    case 'star': return both((x) => star(x, Y, 5.5, '#F59E0B'));
    case 'heart': return both((x) => heart(x, Y, 4.2, '#E11D48'));
    case 'lash': return both((x) => `<circle cx="${x}" cy="${Y}" r="3.6" fill="${c}"/><path d="M${x - 5} ${Y - 4} L${x - 7} ${Y - 7} M${x + 5} ${Y - 4} L${x + 7} ${Y - 7}" stroke="${c}" stroke-width="1.8"/>`);
    case 'narrow': return both((x) => `<rect x="${x - 5}" y="${Y - 1.5}" width="10" height="3" rx="1.5" fill="${c}"/>`);
    case 'surprised': return both((x) => `<circle cx="${x}" cy="${Y}" r="4.5" fill="none" stroke="${c}" stroke-width="2"/><circle cx="${x}" cy="${Y}" r="1.6" fill="${c}"/>`);
    default: return both((x) => `<circle cx="${x}" cy="${Y}" r="3.4" fill="${c}"/>`);
  }
}
function browsSvg(t: string, h: string): string {
  const s = `stroke="${h}" stroke-width="3" stroke-linecap="round" fill="none"`;
  switch (t) {
    case 'arch': return `<path d="M44 52 Q49 46 54 51 M66 51 Q71 46 76 52" ${s}/>`;
    case 'thick': return `<path d="M43 51 L55 49 M65 49 L77 51" stroke="${h}" stroke-width="5" stroke-linecap="round"/>`;
    case 'angry': return `<path d="M44 48 L54 52 M66 52 L76 48" ${s}/>`;
    case 'worried': return `<path d="M44 52 L54 48 M66 48 L76 52" ${s}/>`;
    case 'none': return '';
    default: return `<path d="M44 51 L54 50 M66 50 L76 51" ${s}/>`;
  }
}
function noseSvg(t: string): string {
  switch (t) {
    case 'dot': return `<circle cx="60" cy="68" r="1.8" fill="#000" opacity="0.2"/>`;
    case 'round': return `<ellipse cx="60" cy="68" rx="4" ry="3" fill="#000" opacity="0.13"/>`;
    case 'line': return `<path d="M60 62 L57 70 L61 70" stroke="#000" stroke-opacity="0.27" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case 'big': return `<ellipse cx="60" cy="68" rx="6" ry="4.5" fill="#000" opacity="0.15"/>`;
    default: return '';
  }
}
function mouthSvg(t: string): string {
  const c = '#7C2D12';
  switch (t) {
    case 'open': return `<path d="M50 75 Q60 90 70 75Z" fill="${c}"/>`;
    case 'flat': return `<path d="M52 78 L68 78" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
    case 'tongue': return `<path d="M50 75 Q60 88 70 75Z" fill="${c}"/><ellipse cx="60" cy="82" rx="5" ry="3.5" fill="#F472B6"/>`;
    case 'grin': return `<path d="M48 75 Q60 90 72 75Z" fill="#fff" stroke="${c}" stroke-width="2.4"/>`;
    case 'smirk': return `<path d="M52 79 Q62 81 70 74" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'o': return `<ellipse cx="60" cy="79" rx="4" ry="5" fill="${c}"/>`;
    case 'teeth': return `<rect x="51" y="75" width="18" height="8" rx="4" fill="#fff" stroke="${c}" stroke-width="2.2"/><path d="M60 75 L60 83" stroke="${c}" stroke-width="1.2"/>`;
    case 'sad': return `<path d="M51 82 Q60 74 69 82" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
    case 'kiss': return `<path d="M57 74 Q63 76 58 79 Q64 81 57 84" stroke="${c}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    default: return `<path d="M50 76 Q60 85 70 76" stroke="${c}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  }
}
function beardSvg(t: string, h: string): string {
  switch (t) {
    case 'stubble': return `<path d="M38 72 Q60 100 82 72 Q80 92 60 96 Q40 92 38 72Z" fill="${h}" opacity="0.3"/>`;
    case 'full': return `<path d="M34 64 Q36 104 60 104 Q84 104 86 64 Q78 86 60 86 Q42 86 34 64Z" fill="${h}"/>`;
    case 'must': return `<path d="M48 72 Q54 68 60 72 Q66 68 72 72 Q66 76 60 74 Q54 76 48 72Z" fill="${h}"/>`;
    case 'goatee': return `<path d="M48 72 Q54 68 60 72 Q66 68 72 72 Q66 75 60 73 Q54 75 48 72Z M54 86 Q60 98 66 86 Q60 90 54 86Z" fill="${h}"/>`;
    case 'chin': return `<path d="M50 88 Q60 98 70 88 Q60 92 50 88Z" fill="${h}"/>`;
    case 'handlebar': return `<path d="M44 70 Q46 76 52 74 Q56 70 60 73 Q64 70 68 74 Q74 76 76 70 Q74 80 66 77 Q60 75 54 77 Q46 80 44 70Z" fill="${h}"/>`;
    case 'long': return `<path d="M36 66 Q38 120 60 120 Q82 120 84 66 Q78 86 60 86 Q42 86 36 66Z" fill="${h}"/>`;
    default: return '';
  }
}
function glassSvg(t: string): string {
  const c = '#1F2937';
  switch (t) {
    case 'round': return `<g stroke="${c}" stroke-width="2.4" fill="#fff" fill-opacity="0.33"><circle cx="49" cy="60" r="8"/><circle cx="71" cy="60" r="8"/><path d="M57 60 L63 60"/></g>`;
    case 'sun': return `<g fill="${c}"><rect x="39" y="54" width="19" height="12" rx="5"/><rect x="62" y="54" width="19" height="12" rx="5"/><rect x="57" y="57" width="6" height="2.5"/></g>`;
    case 'square': return `<g stroke="${c}" stroke-width="2.6" fill="#fff" fill-opacity="0.27"><rect x="40" y="53" width="18" height="13" rx="2"/><rect x="62" y="53" width="18" height="13" rx="2"/><path d="M58 59 L62 59"/></g>`;
    case 'cat': return `<g stroke="#E11D48" stroke-width="2.6" fill="#fff" fill-opacity="0.27"><path d="M38 54 L58 56 L56 66 L42 66Z"/><path d="M82 54 L62 56 L64 66 L78 66Z"/></g>`;
    case 'monocle': return `<circle cx="71" cy="60" r="8" stroke="#B45309" stroke-width="2.4" fill="#fff" fill-opacity="0.33"/><path d="M78 64 Q84 80 80 96" stroke="#B45309" stroke-width="1.2" fill="none"/>`;
    default: return '';
  }
}
function hatSvg(t: string, c: string): string {
  switch (t) {
    case 'beanie': return `<path d="M30 46 Q30 14 60 14 Q90 14 90 46Z" fill="${c}"/><rect x="28" y="42" width="64" height="9" rx="4" fill="#000" opacity="0.2"/><circle cx="60" cy="12" r="6" fill="${c}"/>`;
    case 'cap': return `<path d="M32 44 Q32 18 60 18 Q88 18 88 44Z" fill="${c}"/><path d="M60 44 L102 44 Q100 50 86 50 L60 50Z" fill="#000" opacity="0.27"/>`;
    case 'capback': return `<path d="M32 44 Q32 18 60 18 Q88 18 88 44Z" fill="${c}"/><rect x="40" y="40" width="40" height="5" rx="2" fill="#000" opacity="0.2"/>`;
    case 'bucket': return `<path d="M36 40 Q38 16 60 16 Q82 16 84 40Z" fill="${c}"/><path d="M24 46 Q60 34 96 46 L92 50 Q60 40 28 50Z" fill="${c}"/>`;
    case 'headphones': return `<path d="M26 60 Q26 18 60 18 Q94 18 94 60" stroke="#1F2937" stroke-width="5" fill="none"/><rect x="18" y="54" width="12" height="20" rx="5" fill="${c}"/><rect x="90" y="54" width="12" height="20" rx="5" fill="${c}"/>`;
    case 'bandana': return `<path d="M30 44 Q30 22 60 22 Q90 22 90 44Z" fill="${c}"/><path d="M88 40 L100 50 L92 52Z" fill="${c}"/><circle cx="48" cy="32" r="2" fill="#fff"/><circle cx="66" cy="28" r="2" fill="#fff"/>`;
    case 'beret': return `<ellipse cx="56" cy="28" rx="32" ry="12" fill="${c}"/><circle cx="56" cy="16" r="3" fill="${c}"/>`;
    case 'headband': return `<path d="M30 44 Q60 30 90 44" stroke="${c}" stroke-width="6" fill="none"/>`;
    case 'flower': return [0, 72, 144, 216, 288].map((a) => `<circle cx="${(84 + 7 * Math.cos((a * Math.PI) / 180)).toFixed(1)}" cy="${(32 + 7 * Math.sin((a * Math.PI) / 180)).toFixed(1)}" r="5" fill="${c}"/>`).join('') + `<circle cx="84" cy="32" r="4" fill="#FDE047"/>`;
    case 'crown': return `<path d="M38 34 L42 14 L52 26 L60 10 L68 26 L78 14 L82 34Z" fill="#FACC15" stroke="#CA8A04" stroke-width="2"/>`;
    case 'grad': return `<path d="M24 26 L60 12 L96 26 L60 40Z" fill="#1F2937"/><rect x="40" y="30" width="40" height="12" fill="#1F2937"/><path d="M92 28 L92 46" stroke="#FACC15" stroke-width="2"/>`;
    default: return '';
  }
}
function earsSvg(t: string, rx: number): string {
  const l = 60 - rx - 2, r = 60 + rx + 2;
  switch (t) {
    case 'stud': return `<circle cx="${l}" cy="72" r="2.2" fill="#FACC15"/><circle cx="${r}" cy="72" r="2.2" fill="#FACC15"/>`;
    case 'hoop': return `<circle cx="${l}" cy="75" r="4" stroke="#FACC15" stroke-width="2" fill="none"/><circle cx="${r}" cy="75" r="4" stroke="#FACC15" stroke-width="2" fill="none"/>`;
    case 'double': return `<circle cx="${l}" cy="70" r="1.8" fill="#E5E7EB"/><circle cx="${l}" cy="75" r="1.8" fill="#E5E7EB"/><circle cx="${r}" cy="72" r="2.2" fill="#E5E7EB"/>`;
    default: return '';
  }
}
function fxSvg(t: string): string {
  switch (t) {
    case 'freckles': return [44, 47, 50, 70, 73, 76].map((x, i) => `<circle cx="${x}" cy="${68 + (i % 2) * 2}" r="1" fill="#92400E" opacity="0.5"/>`).join('');
    case 'mole': return `<circle cx="74" cy="76" r="1.6" fill="#3B2416"/>`;
    case 'blush': return `<ellipse cx="42" cy="71" rx="6" ry="3.5" fill="#F87171" opacity="0.45"/><ellipse cx="78" cy="71" rx="6" ry="3.5" fill="#F87171" opacity="0.45"/>`;
    case 'bandaid': return `<rect x="70" y="64" width="12" height="5" rx="2" fill="#FBBF77" transform="rotate(-20 76 66)"/>`;
    case 'scar': return `<path d="M44 52 L50 62 M45 56 L49 55 M47 59 L51 58" stroke="#000" stroke-opacity="0.27" stroke-width="1.4"/>`;
    default: return '';
  }
}
function shirtSvg(t: string, c: string, s: string): string {
  const body = `<path d="M20 120 Q22 96 60 96 Q98 96 100 120Z" fill="${c}"/>`;
  const extra: Record<string, string> = {
    hoodie: `<path d="M40 98 Q60 112 80 98" stroke="#000" stroke-opacity="0.2" stroke-width="3" fill="none"/><path d="M56 104 L54 116 M64 104 L66 116" stroke="#fff" stroke-opacity="0.6" stroke-width="2"/>`,
    collar: `<path d="M48 97 L60 108 L72 97 L66 96 L60 102 L54 96Z" fill="#fff"/>`,
    vneck: `<path d="M50 96 L60 110 L70 96Z" fill="${s}"/>`,
    stripe: `<path d="M24 108 L96 108 M22 116 L98 116" stroke="#fff" stroke-opacity="0.66" stroke-width="3"/>`,
    turtle: `<rect x="48" y="90" width="24" height="10" rx="4" fill="${c}"/><path d="M48 94 L72 94" stroke="#000" stroke-opacity="0.13" stroke-width="2"/>`,
    jacket: `<path d="M60 98 L60 120" stroke="#000" stroke-opacity="0.27" stroke-width="2"/><path d="M48 97 L58 112 L56 97Z M72 97 L62 112 L64 97Z" fill="#000" opacity="0.2"/>`,
    overall: `<rect x="44" y="104" width="32" height="16" fill="#1D4ED8"/><path d="M46 104 L44 96 M74 104 L76 96" stroke="#1D4ED8" stroke-width="4"/>`,
    sweater: `<path d="M30 112 Q60 106 90 112" stroke="#fff" stroke-opacity="0.55" stroke-width="2" stroke-dasharray="3 3" fill="none"/>`,
    tank: `<path d="M36 120 L40 98 Q60 104 80 98 L84 120" stroke="${s}" stroke-width="6" fill="none"/>`,
  };
  return body + (extra[t] ?? '');
}
function patSvg(t: string): string {
  const c = '#ffffff';
  switch (t) {
    case 'dots': return `<g fill="${c}" opacity="0.6">${[...Array(16)].map((_, i) => `<circle cx="${10 + (i % 4) * 32}" cy="${12 + Math.floor(i / 4) * 30}" r="3"/>`).join('')}</g>`;
    case 'stripes': return `<g stroke="${c}" stroke-width="5" opacity="0.6">${[0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-20 + i * 28} 0 L${20 + i * 28} 120"/>`).join('')}</g>`;
    case 'waves': return `<g stroke="${c}" stroke-width="3" fill="none" opacity="0.6">${[20, 45, 70, 95].map((y) => `<path d="M0 ${y} Q15 ${y - 8} 30 ${y} T60 ${y} T90 ${y} T120 ${y}"/>`).join('')}</g>`;
    case 'stars': return `<g opacity="0.7">${[[16, 20], [100, 16], [18, 98], [102, 94], [62, 8]].map(([x, y]) => sparkle(x, y, 6, c)).join('')}</g>`;
    case 'grid': return `<g stroke="${c}" stroke-width="1.5" opacity="0.6">${[20, 40, 60, 80, 100].map((v) => `<path d="M${v} 0 L${v} 120 M0 ${v} L120 ${v}"/>`).join('')}</g>`;
    default: return '';
  }
}

// Şu An Ekibi: uygulama simgesindeki "insanlardan soru işareti", lacivert zemin + altın halka
function teamSvg(): string {
  const pts: [number, number, number][] = [
    [38, 40, 4.2], [46, 31, 4.2], [57, 27, 4.2], [68, 30, 4.2], [76, 38, 4.2], [78, 49, 4.2], [72, 59, 4.2], [64, 67, 4.2], [60, 77, 4.2], [60, 87, 4.2], [60, 100, 6],
  ];
  const person = (x: number, y: number, r: number) =>
    `<circle cx="${x}" cy="${y - r * 0.9}" r="${(r * 0.75).toFixed(2)}" fill="#fff"/><path d="M${x - r * 1.3} ${y + r * 1.1} Q${x - r * 1.3} ${y - r * 0.05} ${x} ${y - r * 0.05} Q${x + r * 1.3} ${y - r * 0.05} ${x + r * 1.3} ${y + r * 1.1}Z" fill="#fff"/>`;
  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="60" fill="#FACC15"/><circle cx="60" cy="60" r="55" fill="#0F2A52"/>${pts.map(([x, y, r]) => person(x, y - 3, r)).join('')}${sparkle(95, 26, 7, '#FACC15')}${sparkle(24, 84, 4, '#FDE68A')}</svg>`;
}

const cache = new Map<string, string>();
export function avatarXml(o: AvatarCfg): string {
  if (o.t === 'team') return teamSvg();
  const key = JSON.stringify(o);
  const hit = cache.get(key);
  if (hit) return hit;
  const s = SKIN[o.skin] ?? SKIN[2];
  const h = HC[o.hc] ?? HC[2];
  const [rx, ry] = FACE[o.face] ?? FACE.oval;
  const browC = o.hair === 'bald' || o.hair === 'hijab' ? '#3B2416' : h;
  const faceShape =
    o.face === 'square'
      ? `<rect x="${60 - rx}" y="${62 - ry}" width="${rx * 2}" height="${ry * 2}" rx="16" fill="${s}"/>`
      : o.face === 'heart'
        ? `<path d="M${60 - rx} 52 Q${60 - rx} ${62 - ry} 60 ${62 - ry} Q${60 + rx} ${62 - ry} ${60 + rx} 52 Q${60 + rx} 80 60 ${62 + ry} Q${60 - rx} 80 ${60 - rx} 52Z" fill="${s}"/>`
        : `<ellipse cx="60" cy="62" rx="${rx}" ry="${ry}" fill="${s}"/>`;
  const earsBase = o.hair === 'hijab' ? '' : `<ellipse cx="${60 - rx - 2}" cy="64" rx="5" ry="7" fill="${s}"/><ellipse cx="${60 + rx + 2}" cy="64" rx="5" ry="7" fill="${s}"/>${earsSvg(o.ear, rx)}`;
  const xml = `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="c"><circle cx="60" cy="60" r="60"/></clipPath></defs><g clip-path="url(#c)">
<rect width="120" height="120" fill="${BGC[o.bg] ?? BGC[0]}"/>${patSvg(o.pat)}${hairBack(o.hair, h)}
<rect x="50" y="84" width="20" height="16" fill="${s}"/>${shirtSvg(o.shirt, SHIRTC[o.sc] ?? SHIRTC[0], s)}
${faceShape}${earsBase}${hairFront(o.hair, h)}${browsSvg(o.brow, browC)}${eyesSvg(o.eyes)}${noseSvg(o.nose)}${fxSvg(o.fx)}${beardSvg(o.beard, h)}${mouthSvg(o.mouth)}${glassSvg(o.glass)}${hatSvg(o.hat, SHIRTC[(o.sc + 3) % SHIRTC.length])}
</g></svg>`;
  if (cache.size > 400) cache.clear();
  cache.set(key, xml);
  return xml;
}

// ---- Sunucu + telefondaki önbellek ----
let myId: string | null = null;
let mine: AvatarCfg | null | undefined;
let friendMap: Record<string, AvatarCfg> = {};
let loadedAt = 0;
let inflight: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

let retries = 0;
export function loadAvatars(force = false): Promise<void> {
  if (!force && loadedAt && Date.now() - loadedAt < 60000) return Promise.resolve();
  if (inflight) return inflight;
  inflight = (async () => {
    let ok = false;
    try {
      if (!(await ensureSession())) return;
      const { data: sess } = await supabase.auth.getSession();
      myId = sess?.session?.user?.id ?? myId;
      const { data, error } = await supabase.rpc('get_avatars');
      if (error || !data) return;
      mine = normalize((data as any).me);
      const next: Record<string, AvatarCfg> = {};
      const fr = (data as any).friends ?? {};
      for (const k of Object.keys(fr)) {
        const c = normalize(fr[k]);
        if (c) next[k] = c;
      }
      friendMap = next;
      loadedAt = Date.now();
      ok = true;
      retries = 0;
    } catch {
    } finally {
      inflight = null;
      if (ok) emit();
      else if (retries < 4) {
        // 1.6.6b: açılışta oturum/ağ hazır değilse birkaç kez tekrar dene
        retries++;
        setTimeout(() => {
          loadAvatars(true);
        }, 2500 * retries);
      }
    }
  })();
  return inflight;
}

export function getAvatar(uid?: string | null): AvatarCfg | null {
  if (!uid) return null;
  if (uid === 'me' || (myId && uid === myId)) return mine ?? null;
  return friendMap[uid] ?? null;
}
export function myAvatarLoaded(): boolean {
  return mine !== undefined;
}
export function friendAvatars(): AvatarCfg[] {
  return Object.values(friendMap).filter((a) => a.t !== 'team');
}

export function useAvatar(uid?: string | null): AvatarCfg | null {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    loadAvatars();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return getAvatar(uid);
}

export type SaveAvatarResult = { ok: true } | { ok: false; error: 'similar' | 'profile' | 'team' | 'invalid' | 'network'; name?: string };
export async function saveMyAvatar(cfg: AvatarCfg | null): Promise<SaveAvatarResult> {
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    const { data, error } = await supabase.rpc('set_my_avatar', { p_avatar: cfg });
    if (error) return { ok: false, error: 'network' };
    const r = data as any;
    if (r?.ok) {
      mine = cfg;
      emit();
      return { ok: true };
    }
    const e = ['similar', 'profile', 'team', 'invalid'].includes(r?.error) ? r.error : 'network';
    return { ok: false, error: e, name: typeof r?.name === 'string' ? r.name : undefined };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// ---- 1.6.6r: 3 avatar yuvası (ödül: 2. yuva 100 puan, 3. yuva 250 puan; puan harcanmaz) ----
export type AvatarSlots = {
  slots: (AvatarCfg | null)[]; // 3 yuva
  active: number; // kullanılan yuva
  points: number;
  unlocked: number; // açık yuva sayısı (1-3)
  need: number[]; // [0, 100, 250]
  switchesLeft: number; // bugün kalan değişiklik
  team: boolean;
};
export async function getAvatarSlots(): Promise<AvatarSlots | null> {
  try {
    if (!(await ensureSession())) return null;
    const { data, error } = await supabase.rpc('get_avatar_slots');
    if (error || !data || (data as any).error) return null;
    const r = data as any;
    const raw: any[] = Array.isArray(r.slots) ? r.slots : [];
    return {
      slots: [0, 1, 2].map((i) => normalize(raw[i])),
      active: Number(r.active) || 0,
      points: Number(r.points) || 0,
      unlocked: Math.max(1, Math.min(3, Number(r.unlocked) || 1)),
      need: Array.isArray(r.need) ? r.need.map((x: any) => Number(x) || 0) : [0, 100, 250],
      switchesLeft: Number(r.switches_left) || 0,
      team: r.team === true,
    };
  } catch {
    return null;
  }
}
export type SlotResult = { ok: true } | { ok: false; error: 'similar' | 'profile' | 'team' | 'invalid' | 'locked' | 'empty' | 'limit' | 'network'; name?: string };
function slotErr(r: any): SlotResult {
  const e = ['similar', 'profile', 'team', 'invalid', 'locked', 'empty', 'limit'].includes(r?.error) ? r.error : 'network';
  return { ok: false, error: e, name: typeof r?.name === 'string' ? r.name : undefined };
}
// Yuvaya kaydet (aktif yuvaysa arkadaşların gördüğü avatar da değişir)
export async function saveAvatarSlot(slot: number, cfg: AvatarCfg, isActive: boolean): Promise<SlotResult> {
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    const { data, error } = await supabase.rpc('save_avatar_slot', { p_slot: slot, p_avatar: cfg });
    if (error) return { ok: false, error: 'network' };
    if ((data as any)?.ok) {
      if (isActive) {
        mine = cfg;
        emit();
      }
      return { ok: true };
    }
    return slotErr(data);
  } catch {
    return { ok: false, error: 'network' };
  }
}
// Kayıtlı yuvaya geç (günde en fazla 5)
export async function switchAvatarSlot(slot: number, cfg: AvatarCfg): Promise<SlotResult> {
  try {
    if (!(await ensureSession())) return { ok: false, error: 'network' };
    const { data, error } = await supabase.rpc('use_avatar_slot', { p_slot: slot });
    if (error) return { ok: false, error: 'network' };
    if ((data as any)?.ok) {
      mine = cfg;
      emit();
      return { ok: true };
    }
    return slotErr(data);
  } catch {
    return { ok: false, error: 'network' };
  }
}

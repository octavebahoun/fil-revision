/**
 * Traits « dessinés à la main » en SVG, sans dépendance.
 * Tout est déterministe (graine) : un schéma est toujours dessiné pareil, rien ne bouge ni ne scintille.
 * Remplissages pleins et doux uniquement : pas de hachures (motifs rayés contrastés à éviter).
 */

export type Rand = () => number;

/** Générateur pseudo-aléatoire déterministe (mulberry32). */
export function prng(seed: number): Rand {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Graine stable tirée d'un texte (FNV-1a). */
export function seedFrom(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const r = (n: number) => Math.round(n * 10) / 10;
const jitter = (rand: Rand, amp: number) => (rand() * 2 - 1) * amp;
type Pt = [number, number];

/** Un trait légèrement courbé, qui déborde un peu de ses extrémités, comme au crayon. */
export function strokeSegment(a: Pt, b: Pt, rand: Rand, roughness = 1): string {
  const [x1, y1] = a;
  const [x2, y2] = b;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const nx = -uy;
  const ny = ux;
  const amp = Math.min(2.2, len / 25) * roughness;
  const bow = jitter(rand, Math.min(4.5, len / 35) * roughness);
  const over1 = rand() * Math.min(6, len / 20) * roughness;
  const over2 = rand() * Math.min(6, len / 20) * roughness;
  const sx = x1 - ux * over1 + nx * jitter(rand, amp);
  const sy = y1 - uy * over1 + ny * jitter(rand, amp);
  const ex = x2 + ux * over2 + nx * jitter(rand, amp);
  const ey = y2 + uy * over2 + ny * jitter(rand, amp);
  const at = (t: number, extra: number): Pt => [
    x1 + (x2 - x1) * t + nx * (bow + extra),
    y1 + (y2 - y1) * t + ny * (bow + extra),
  ];
  const [c1x, c1y] = at(0.3 + jitter(rand, 0.05), jitter(rand, amp * 0.5));
  const [c2x, c2y] = at(0.7 + jitter(rand, 0.05), jitter(rand, amp * 0.5));
  return `M${r(sx)} ${r(sy)}C${r(c1x)} ${r(c1y)} ${r(c2x)} ${r(c2y)} ${r(ex)} ${r(ey)}`;
}

/** Contour + remplissage d'un rectangle tracé à la main (deux passages de crayon). */
export function sketchRect(w: number, h: number, seed: number, inset = 2): { stroke: string; fill: string } {
  const rand = prng(seed);
  const x0 = inset;
  const y0 = inset;
  const x1 = Math.max(x0 + 1, w - inset);
  const y1 = Math.max(y0 + 1, h - inset);
  const corners: Pt[] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  const parts: string[] = [];
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < 4; i++) parts.push(strokeSegment(corners[i]!, corners[(i + 1) % 4]!, rand, pass ? 0.8 : 1));
  }
  // Remplissage : coins légèrement décalés, côtés à peine bombés.
  const f = corners.map(([x, y]) => [x + jitter(rand, 1.2), y + jitter(rand, 1.2)] as Pt);
  let fill = `M${r(f[0]![0])} ${r(f[0]![1])}`;
  for (let i = 1; i <= 4; i++) {
    const [px, py] = f[i - 1]!;
    const [qx, qy] = f[i % 4]!;
    fill += `Q${r((px + qx) / 2 + jitter(rand, 1.5))} ${r((py + qy) / 2 + jitter(rand, 1.5))} ${r(qx)} ${r(qy)}`;
  }
  return { stroke: parts.join(""), fill: `${fill}Z` };
}

/** Courbe lisse passant par des points (Catmull-Rom → Bézier). */
function smooth(points: Pt[]): string {
  if (points.length < 2) return "";
  let d = `M${r(points[0]![0])} ${r(points[0]![1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[i + 2] ?? p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${r(c1[0])} ${r(c1[1])} ${r(c2[0])} ${r(c2[1])} ${r(p2[0])} ${r(p2[1])}`;
  }
  return d;
}

/** Ellipse tracée à la main : le crayon fait un peu plus d'un tour, la forme n'est pas parfaite. */
export function sketchEllipse(w: number, h: number, seed: number, inset = 3): { stroke: string; fill: string } {
  const rand = prng(seed);
  const cx = w / 2;
  const cy = h / 2;
  const rx = Math.max(2, w / 2 - inset);
  const ry = Math.max(2, h / 2 - inset);
  const ring = (start: number, turn: number, wobble: number): Pt[] => {
    const n = 18;
    const pts: Pt[] = [];
    for (let i = 0; i <= n; i++) {
      const t = start + (turn * i) / n;
      const k = 1 + jitter(rand, wobble);
      pts.push([cx + Math.cos(t) * rx * k, cy + Math.sin(t) * ry * k]);
    }
    return pts;
  };
  const start = rand() * Math.PI * 2;
  const stroke = smooth(ring(start, Math.PI * 2 * 1.06, 0.025)) + smooth(ring(start + 0.4, Math.PI * 2, 0.02));
  return { stroke, fill: `${smooth(ring(start, Math.PI * 2, 0.012))}Z` };
}

/** Flèche à main levée de a vers b (corps + deux traits de pointe). */
export function sketchArrow(a: Pt, b: Pt, seed: number, head = 9): string {
  const rand = prng(seed);
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const wing = (side: number): Pt => [
    b[0] - Math.cos(ang + side * (0.5 + jitter(rand, 0.06))) * head,
    b[1] - Math.sin(ang + side * (0.5 + jitter(rand, 0.06))) * head,
  ];
  return strokeSegment(a, b, rand, 0.7) + strokeSegment(wing(1), b, rand, 0.4) + strokeSegment(wing(-1), b, rand, 0.4);
}

/** Flèche courbe qui revient en arrière (boucle d'un cycle) : un arc de cercle presque fermé. */
export function sketchLoop(size: number, seed: number): string {
  const rand = prng(seed);
  const c = size / 2;
  const rad = size / 2 - 5;
  const from = -Math.PI * 0.35;
  const to = Math.PI * 1.25;
  const pts: Pt[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = from + ((to - from) * i) / 12;
    const k = 1 + jitter(rand, 0.03);
    pts.push([c + Math.cos(t) * rad * k, c + Math.sin(t) * rad * k]);
  }
  // Pointe : tangente à la fin de l'arc (sens horaire).
  const end = pts.at(-1)!;
  const dir = to + Math.PI / 2;
  const tip: Pt = [end[0] + Math.cos(dir) * 2, end[1] + Math.sin(dir) * 2];
  const wing = (side: number): Pt => [
    tip[0] - Math.cos(dir + side * 0.55) * 8,
    tip[1] - Math.sin(dir + side * 0.55) * 8,
  ];
  return smooth(pts) + strokeSegment(wing(1), tip, rand, 0.3) + strokeSegment(wing(-1), tip, rand, 0.3);
}

/** Soulignement au feutre, légèrement ondulé. */
export function sketchUnderline(w: number, seed: number, y = 4): string {
  const rand = prng(seed);
  return strokeSegment([2, y], [w - 2, y + jitter(rand, 1.5)], rand, 0.9);
}

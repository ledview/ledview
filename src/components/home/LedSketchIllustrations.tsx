"use client";

import React, { useId } from "react";

const INK = "#33302A";
const PAPER = "#F5F2EC";
const P2 = "#FBF9F4";
const ACC = "#C8694A";
const MARK = "#9A5B45";
const SHADE: Record<string, string> = {
  f: "#FBF9F3",
  l: "#EAE5D9",
  r: "#F0ECE1",
  t: "#FFFFFF",
  b: "#E2DCCE",
};
const MONO = "var(--font-ibm-plex-mono), ui-monospace, Menlo, monospace";

type Pt2 = [number, number];
type Pt3 = [number, number, number];
type Proj = (X: number, Y: number, Z: number) => Pt2;

const rng = (seed: number) => () => {
  let a = seed | 0;
  a = (a + 0x6d2b79f5) | 0;
  seed = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const lerp = (a: Pt2, b: Pt2, t: number): Pt2 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

const s2 = (p: Pt2[]) => p.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(" ");

/* ---- perspective camera: world metres (X right, Y up, Z away) -> screen px ---- */
function camera({
  yaw,
  eye,
  dist,
  f,
  center,
  at,
}: {
  yaw: number;
  eye: number;
  dist: number;
  f: number;
  center: Pt3;
  at: Pt2;
}): Proj {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const raw = (X: number, Y: number, Z: number): Pt2 => {
    const z = -X * s + Z * c + dist;
    return [(f * (X * c + Z * s)) / z, (-f * (Y - eye)) / z];
  };
  const o = raw(...center);
  return (X: number, Y: number, Z: number): Pt2 => {
    const p = raw(X, Y, Z);
    return [at[0] + p[0] - o[0], at[1] + p[1] - o[1]];
  };
}

type MarkSpec = [number, number, "x" | "+" | "o" | "hatch", number?];

/* ---- the pen: wobbly overshooting lines, hatching, washes, entourage ---- */
function Pen(k: string, seed: number, P: Proj) {
  const r = rng(seed);
  const out: React.ReactNode[] = [];
  let n = 0;
  const key = () => `e${n++}`;

  const seg = (a: Pt2, b: Pt2, o: number) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const L = Math.hypot(dx, dy) || 1;
    const ux = dx / L;
    const uy = dy / L;
    const o1 = r() * o;
    const o2 = r() * o;
    const m = (r() - 0.5) * Math.min(2, L * 0.01);
    const ax = a[0] - ux * o1;
    const ay = a[1] - uy * o1;
    const bx = b[0] + ux * o2;
    const by = b[1] + uy * o2;
    return `M${ax.toFixed(1)} ${ay.toFixed(1)}Q${((ax + bx) / 2 - uy * m).toFixed(1)} ${((ay + by) / 2 + ux * m).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  };

  const T = (...pts: Pt3[]) => pts.map((p) => P(...p));

  const arc = (R: number, Y: number, a0: number, a1: number, n2 = 28, sg = 1): Pt2[] =>
    Array.from({ length: n2 + 1 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / n2;
      return P(R * Math.cos(a), Y, sg * R * Math.sin(a));
    });

  const line = (p: Pt2[], w = 1.3, op = 0.95, o = 3, c = INK) => {
    let d = "";
    for (let i = 0; i < p.length - 1; i++) d += seg(p[i], p[i + 1], o);
    out.push(
      <path key={key()} d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" opacity={op} />
    );
  };

  const shape = (p: Pt2[], fill: string, w = 1.3, o = 2.5) => {
    out.push(<polygon key={key()} points={s2(p)} fill={fill} />);
    line([...p, p[0]], w, 0.95, o);
  };

  const hatch = (p: Pt2[], ang = 45, gap = 5, w = 0.6, op = 0.5) => {
    const id = `${k}h${key()}`;
    const xs = p.map((q) => q[0]);
    const ys = p.map((q) => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const D = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 4;
    const a = (ang * Math.PI) / 180;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    let d = "";
    for (let t = -D; t <= D; t += gap) {
      const j = t + (r() - 0.5) * gap * 0.3;
      const ox = cx - dy * j;
      const oy = cy + dx * j;
      d += `M${(ox - dx * D).toFixed(1)} ${(oy - dy * D).toFixed(1)}L${(ox + dx * D).toFixed(1)} ${(oy + dy * D).toFixed(1)}`;
    }
    out.push(
      <g key={id}>
        <clipPath id={id}>
          <polygon points={s2(p)} />
        </clipPath>
        <path d={d} clipPath={`url(#${id})`} stroke={INK} strokeWidth={w} opacity={op} fill="none" />
      </g>
    );
  };

  const wash = (p: Pt2[], c: string, op = 0.3) =>
    out.push(<polygon key={key()} points={s2(p)} fill={c} opacity={op} filter={`url(#${k}wb)`} />);

  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    faces = "f",
    opt: { fill?: string; w?: number } = {}
  ) => {
    const Q: Record<string, Pt3[]> = {
      f: [[x, y, z], [x + w, y, z], [x + w, y + h, z], [x, y + h, z]],
      l: [[x, y, z + d], [x, y, z], [x, y + h, z], [x, y + h, z + d]],
      r: [[x + w, y, z], [x + w, y, z + d], [x + w, y + h, z + d], [x + w, y + h, z]],
      t: [[x, y + h, z], [x + w, y + h, z], [x + w, y + h, z + d], [x, y + h, z + d]],
      b: [[x, y, z], [x + w, y, z], [x + w, y, z + d], [x, y, z + d]],
    };
    for (const f of ["t", "f", "r", "l", "b"]) {
      if (!faces.includes(f)) continue;
      const q = T(...Q[f]);
      shape(q, opt.fill || SHADE[f], opt.w || 1.3);
      if (f === "l" || f === "b") hatch(q, f === "l" ? 68 : 20, 4.5, 0.55, 0.42);
    }
  };

  const person = (x: number, y: number, h: number) => {
    const d = `M${x - 0.085 * h} ${y - 0.86 * h}Q${x} ${y - 0.9 * h} ${x + 0.085 * h} ${y - 0.86 * h}L${x + 0.1 * h} ${y - 0.5 * h}L${x + 0.07 * h} ${y - 0.48 * h}L${x + 0.09 * h} ${y}L${x + 0.02 * h} ${y}L${x} ${y - 0.34 * h}L${x - 0.03 * h} ${y}L${x - 0.1 * h} ${y}L${x - 0.07 * h} ${y - 0.48 * h}L${x - 0.11 * h} ${y - 0.5 * h}Z`;
    out.push(<ellipse key={key()} cx={x + 0.16 * h} cy={y} rx={0.24 * h} ry={0.03 * h} fill={INK} opacity=".14" />);
    out.push(<path key={key()} d={d} fill={P2} stroke={INK} strokeWidth="1" strokeLinejoin="round" />);
    out.push(
      <path
        key={key()}
        d={`M${x + 0.01 * h} ${y - 0.84 * h}L${x + 0.09 * h} ${y - 0.5 * h}L${x + 0.09 * h} ${y}L${x + 0.02 * h} ${y}Z`}
        fill={INK}
        opacity=".16"
      />
    );
    out.push(<circle key={key()} cx={x} cy={y - 0.94 * h} r={0.058 * h} fill={P2} stroke={INK} strokeWidth="1" />);
  };

  const shrub = (x: number, y: number, s: number) => {
    const N = 12;
    const pts: Pt2[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const q = s * (0.75 + r() * 0.35);
      pts.push([x + Math.cos(a) * q * 1.5, y - s * 0.5 + Math.sin(a) * q * 0.62]);
    }
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) / N) * Math.PI * 2;
      const q = s * 1.1;
      const e = pts[(i + 1) % N];
      d += `Q${(x + Math.cos(a) * q * 1.75).toFixed(1)} ${(y - s * 0.5 + Math.sin(a) * q * 0.78).toFixed(1)} ${e[0].toFixed(1)} ${e[1].toFixed(1)}`;
    }
    out.push(<path key={key()} d={`${d}Z`} fill="#ECE9DD" stroke={INK} strokeWidth="1" />);
    for (let i = 0; i < 5; i++) {
      const cx = x + (r() - 0.5) * s * 2;
      const cy = y - s * 0.5 + (r() - 0.5) * s * 0.5;
      line([[cx - 5, cy + 2], [cx, cy - 3], [cx + 5, cy + 2]], 0.7, 0.6, 0);
    }
  };

  const led = ({
    id,
    S,
    cols,
    rows,
    marks = [],
    frame = 3,
  }: {
    id: string;
    S: (u: number, v: number) => Pt2;
    cols: number;
    rows: number;
    marks?: MarkSpec[];
    frame?: number;
  }) => {
    const N = 26;
    const us = Array.from({ length: N + 1 }, (_, i) => i / N);
    const edge: Pt2[] = [
      ...us.map((u) => S(u, 0)),
      ...us.map((v) => S(1, v)),
      ...us.map((u) => S(1 - u, 1)),
      ...us.map((v) => S(0, 1 - v)),
    ];
    const xs = edge.map((q) => q[0]);
    const ys = edge.map((q) => q[1]);
    const x0 = Math.min(...xs);
    const y0 = Math.min(...ys);
    const w = Math.max(...xs) - x0;
    const h = Math.max(...ys) - y0;
    const cid = k + id;

    let grid = "";
    for (let i = 1; i < cols; i++) {
      grid += `M${S(i / cols, 0).map((v) => v.toFixed(1))}L${S(i / cols, 1).map((v) => v.toFixed(1))}`;
    }
    for (let j = 1; j < rows; j++) {
      grid += "M" + us.map((u) => S(u, j / rows).map((v) => v.toFixed(1))).join("L");
    }

    const glyph = (t: MarkSpec[2], c: number, rr: number, sp = 1) => {
      const p = (a: number, b: number) =>
        S((c + a * sp) / cols, (rr + b) / rows)
          .map((v) => v.toFixed(1))
          .join(",");
      const M = (a: number, b: number) => `M${p(a, b)}`;
      const L = (a: number, b: number) => `L${p(a, b)}`;
      if (t === "x") return M(0.14, 0.14) + L(0.86, 0.86) + M(0.86, 0.14) + L(0.14, 0.86);
      if (t === "+") return M(0.5, 0.12) + L(0.5, 0.88) + M(0.12, 0.5) + L(0.88, 0.5);
      if (t === "o") {
        let d = "";
        for (let i = 0; i <= 24; i++) {
          const a = (i / 24) * 6.2832;
          d += (i ? "L" : "M") + p(0.5 + 0.28 * Math.cos(a), 0.5 + 0.28 * Math.sin(a));
        }
        return d + M(0.5, 0.2) + L(0.5, 0.8) + M(0.2, 0.5) + L(0.8, 0.5);
      }
      if (t === "hatch") {
        let d = "";
        for (let a = 0.06; a < 1; a += 0.1) d += M(a, 0.04) + L(a, 0.96);
        for (let b = 0.06; b < 1; b += 0.1) d += M(0.02, b) + L(0.98, b);
        return d;
      }
      return "";
    };

    out.push(
      <g key={cid}>
        <clipPath id={cid}>
          <polygon points={s2(edge)} />
        </clipPath>
        <polygon points={s2(edge)} fill={`url(#${k}pg)`} />
        <g clipPath={`url(#${cid})`} filter={`url(#${k}b)`}>
          <ellipse cx={x0 + w * 0.2} cy={y0 + h * 0.3} rx={w * 0.2} ry={h * 0.3} fill="#fff" opacity=".45" />
          <ellipse cx={x0 + w * 0.8} cy={y0 + h * 0.65} rx={w * 0.18} ry={h * 0.3} fill="#EE9A7A" opacity=".45" />
          <ellipse cx={x0 + w * 0.5} cy={y0 + h * 0.1} rx={w * 0.25} ry={h * 0.18} fill="#fff" opacity=".3" />
        </g>
        <path d={grid} fill="none" stroke="#6B5A50" strokeWidth=".9" opacity=".85" />
        <path d={marks.map(([c, rr, t, sp]) => glyph(t, c, rr, sp)).join("")} fill="none" stroke={MARK} strokeWidth=".9" opacity=".8" />
        <polygon points={s2(edge)} fill="none" stroke={INK} strokeWidth={frame} strokeLinejoin="round" />
      </g>
    );
  };

  return { out, P, T, arc, line, shape, hatch, wash, box, person, shrub, led };
}

/* ---- paper, grid, grain ---- */
function Scene({
  title,
  build,
  overlay,
  fade = true,
  className,
  testId,
}: {
  title: string;
  build: (k: string) => React.ReactNode;
  overlay: React.ReactNode;
  fade?: boolean;
  className?: string;
  testId?: string;
}) {
  const k = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="0 0 1344 756"
      role="img"
      aria-label={title}
      data-testid={testId}
      className={className}
      style={{ width: "100%", height: "100%", display: "block" }}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <pattern id={`${k}g`} width="42" height="42" patternUnits="userSpaceOnUse">
          <path d="M42 0H0V42" fill="none" stroke="#CFC8BA" strokeWidth="1" />
        </pattern>
        <radialGradient id={`${k}f`} cx=".5" cy=".5" r=".62">
          <stop offset=".5" stopColor="#fff" />
          <stop offset="1" stopColor="#000" />
        </radialGradient>
        <mask id={`${k}m`}>
          <rect width="1344" height="756" fill={`url(#${k}f)`} />
        </mask>
        <linearGradient id={`${k}pg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F9DECF" />
          <stop offset=".55" stopColor="#F6C8B0" />
          <stop offset="1" stopColor="#F1B197" />
        </linearGradient>
        <filter id={`${k}wb`} x="-5%" y="-5%" width="110%" height="110%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
        <filter id={`${k}b`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="16" />
        </filter>
        <filter id={`${k}s`}>
          <feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="5" />
          <feDisplacementMap in="SourceGraphic" scale="1.4" />
        </filter>
        <filter id={`${k}n`}>
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" />
          <feColorMatrix values="0 0 0 0 .3 0 0 0 0 .25 0 0 0 0 .2 0 0 0 .08 0" />
        </filter>
      </defs>
      <rect width="1344" height="756" fill={PAPER} />
      <rect width="1344" height="756" fill={`url(#${k}g)`} opacity=".55" mask={fade ? `url(#${k}m)` : undefined} />
      <g filter={`url(#${k}s)`}>{build(k)}</g>
      {overlay}
      <rect width="1344" height="756" filter={`url(#${k}n)`} pointerEvents="none" />
    </svg>
  );
}

function Dim({
  a,
  b,
  label,
  v,
  pts,
}: {
  a: Pt2;
  b: Pt2;
  label: string;
  v?: boolean;
  pts?: Pt2[];
}) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  const nx = (-dy / L) * 7;
  const ny = (dx / L) * 7;
  const tk = (p: Pt2) => `M${p[0] + nx} ${p[1] + ny}L${p[0] - nx} ${p[1] - ny}`;
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (ang > 90) ang -= 180;
  if (ang < -90) ang += 180;
  const mid = pts ? pts[Math.floor(pts.length / 2)] : ([mx, my] as Pt2);
  return (
    <g stroke={INK} strokeWidth="1.15" fill="none">
      <path d={pts ? "M" + pts.map((p) => p.join(" ")).join("L") : `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`} />
      <path d={tk(a) + tk(b)} />
      <text
        x={v ? mid[0] + 16 : mid[0]}
        y={v ? mid[1] : mid[1] - 9}
        textAnchor={v ? "start" : "middle"}
        dominantBaseline={v ? "middle" : "auto"}
        transform={v || pts ? undefined : `rotate(${ang} ${mx} ${my})`}
        fontFamily={MONO}
        fontSize="13"
        fontWeight="500"
        fill={INK}
        stroke={PAPER}
        strokeWidth="6"
        paintOrder="stroke"
      >
        {label}
      </text>
    </g>
  );
}

function Chip({ x, y, text, to }: { x: number; y: number; text: string; to: Pt2 }) {
  const w = text.length * 7.9 + 36;
  return (
    <g>
      <path d={`M${x} ${y + 13}L${to[0]} ${to[1]}`} stroke={INK} strokeWidth="1" fill="none" />
      <circle cx={to[0]} cy={to[1]} r="2.4" fill={INK} />
      <rect x={x} y={y + 2} width={w} height="26" rx="7" fill="#000" opacity=".06" />
      <rect x={x} y={y} width={w} height="26" rx="7" fill="#fff" stroke="#E3DDD0" />
      <circle cx={x + 14} cy={y + 13} r="3.5" fill={ACC} />
      <text x={x + 26} y={y + 17.5} fontFamily={MONO} fontSize="12.5" fill={INK}>
        {text}
      </text>
    </g>
  );
}

/* ================= 1. FACADE LV-0101 ================= */
export function FacadeLV0101({ className, testId }: { className?: string; testId?: string }) {
  const P = camera({ yaw: -0.52, eye: 1.7, dist: 26, f: 1650, center: [8, 4.5, 0], at: [700, 392] });
  const H = (X: number, Z: number, h: number) => Math.abs(P(X, 0, Z)[1] - P(X, h, Z)[1]);
  return (
    <Scene
      className={className}
      testId={testId}
      title="Building facade with a 7.7 by 2.9 metre LED screen"
      build={(k) => {
        const g = Pen(k, 11, P);
        const T = g.T;
        g.wash(T([-7, 0, 0], [0, 0, 0], [0, 0, 6.5], [-7, 0, 6.5]), "#9C9484", 0.28);
        g.line(T([-8, 0, -7], [26, 0, -7]), 1.1);
        g.line(T([-8, 0, -8.6], [26, 0, -8.6]), 0.8);
        for (let x = -6; x < 26; x += 3.2) g.line(T([x, 0, -7], [x, 0, -3.4]), 0.5, 0.35, 0);

        const sf = T([0, 0, 1.8], [16, 0, 1.8], [16, 4.3, 1.8], [0, 4.3, 1.8]);
        g.shape(sf, "#F3F5F1", 1.2);
        g.wash(T([4.4, 0.2, 1.8], [8.8, 0.2, 1.8], [8.8, 4.1, 1.8], [4.4, 4.1, 1.8]), "#fff", 0.6);
        g.hatch(T([9.9, 0.2, 1.8], [12.1, 0.2, 1.8], [12.1, 4.1, 1.8], [9.9, 4.1, 1.8]), 62, 8, 0.5, 0.3);
        for (let i = 0; i <= 11; i++) g.line(T([(i * 16) / 11, 0, 1.8], [(i * 16) / 11, 4.3, 1.8]), 0.8, 0.85, 1.5);
        g.line(T([0, 2.7, 1.8], [16, 2.7, 1.8]), 0.8);
        g.line(T([0, 0.18, 1.8], [16, 0.18, 1.8]), 0.8);
        g.line(T([0.6, 0, 1.8], [0.6, 2.5, 1.8], [3.2, 2.5, 1.8], [3.2, 0, 1.8]), 1.3);
        g.line(T([1.9, 0, 1.8], [1.9, 2.5, 1.8]), 1.1);

        const so = T([0, 4.3, 0], [16, 4.3, 0], [16, 4.3, 1.8], [0, 4.3, 1.8]);
        g.shape(so, "#E6E0D3", 1.2);
        g.hatch(so, 18, 4, 0.55, 0.5);

        const fr = T([0, 4.3, 0], [16, 4.3, 0], [16, 9, 0], [0, 9, 0]);
        g.shape(fr, P2, 1.7);
        for (let x = 2; x < 16; x += 2) g.line(T([x, 4.3, 0], [x, 9, 0]), 0.6, 0.4, 0);
        g.line(T([0, 6.65, 0], [16, 6.65, 0]), 0.5, 0.35, 0);

        const lf = T([0, 4.3, 0], [0, 4.3, 6], [0, 9, 6], [0, 9, 0]);
        g.shape(lf, "#ECE7DB", 1.5);
        g.hatch(lf, 72, 6, 0.5, 0.3);
        const gl = T([0, 4.9, 0.7], [0, 4.9, 5.3], [0, 8.4, 5.3], [0, 8.4, 0.7]);
        g.shape(gl, "#F7F8F4", 1.2);
        g.hatch(gl, 55, 7, 0.5, 0.3);
        for (let z = 1.5; z < 5.3; z += 0.8) g.line(T([0, 4.9, z], [0, 8.4, z]), 0.8, 0.85, 1);
        g.line(T([0, 6.1, 0.7], [0, 6.1, 5.3]), 0.8);
        g.line(T([0, 7.3, 0.7], [0, 7.3, 5.3]), 0.8);

        g.led({
          id: "s1",
          cols: 8,
          rows: 3,
          S: (u, v) => P(3 + 7.68 * u, 8.1 - 2.88 * v, -0.12),
          marks: [
            [0, 0, "x"], [3, 0, "o"], [5, 0, "hatch"], [6, 0, "hatch"], [7, 0, "x"],
            [4, 1, "x"], [6, 1, "+"], [0, 2, "hatch"], [1, 2, "hatch"], [5, 2, "o"], [7, 2, "x"], [3, 2, "+"],
          ],
        });

        [15.3, 12.1, 8.1, 4.1, 0.15].forEach((x) => g.box(x, 0, 0.35, 0.55, 4.3, 0.55, "fl"));
        [2, 1, 0].forEach((i) => g.box(1.2, 0, -0.8 * (i + 1), 13.6, 0.17 * (3 - i), 0.8, "ft"));
        g.box(14.6, 0, -3.2, 1.9, 0.6, 1.6, "flt");
        g.box(-0.9, 0, -3.6, 2.4, 0.5, 1.2, "flt");
        g.line(T([1, 0, -2.4], [1, 1.0, -2.4], [1, 1.52, 0]), 1.2);
        g.line(T([1, 0, 0], [1, 1.5, 0]), 1.2);
        g.shrub(...P(15.5, 0.6, -2.4), 18);
        g.shrub(...P(0.3, 0.5, -3), 17);
        g.shrub(...P(10, 0.05, 0.9), 11);
        g.shrub(...P(6, 0.05, 0.9), 11);
        ([[3.4, -4.6], [8.6, -5.4], [9.5, -4]] as [number, number][]).forEach(([X, Z], i) =>
          g.person(...P(X, 0, Z), H(X, Z, [1.78, 1.7, 1.25][i]))
        );
        return g.out;
      }}
      overlay={
        <>
          <Dim a={P(3, 9.9, 0)} b={P(10.68, 9.9, 0)} label="7,680 mm" />
          <Dim a={P(11.6, 8.1, 0)} b={P(11.6, 5.22, 0)} label="2,880 mm" v />
          <Chip x={830} y={150} text="LV-0101 · FACADE 7.7×2.9 M" to={P(8.2, 9.9, 0)} />
        </>
      }
    />
  );
}

/* ================= 2. CURVED STAGE LV-0204 ================= */
export function CurvedStageLV0204({ className, testId }: { className?: string; testId?: string }) {
  const P = camera({ yaw: 0, eye: 1.7, dist: 12, f: 1500, center: [0, 3, 3], at: [672, 330] });
  const R = 8;
  const A = Math.asin(3.75 / R);
  const wall = (u: number, v: number): Pt2 => {
    const a = (u - 0.5) * 2 * A;
    return P(R * Math.sin(a), 3.0 - 2.5 * v, 3 - R * (1 - Math.cos(a)));
  };
  const topDim = Array.from({ length: 21 }, (_, i) => {
    const a = (i / 20 - 0.5) * 2 * A;
    return P(R * Math.sin(a), 3.55, 3 - R * (1 - Math.cos(a)));
  });

  return (
    <Scene
      className={className}
      testId={testId}
      fade={false}
      title="Theatre stage with a 7.5 by 2.5 metre curved LED wall"
      build={(k) => {
        const g = Pen(k, 23, P);
        const T = g.T;
        [[4.9, 5.3, 0.5], [4.62, 5.05, 0.9], [4.34, 4.8, 1.3]].forEach(([hw, top, z]) =>
          g.line(T([-hw, 0, z], [-hw, top, z], [hw, top, z], [hw, 0, z]), 1.5)
        );
        [[-1], [1]].forEach(([s]) => {
          g.line(T([s * 4.9, 5.3, 0.5], [s * 4.34, 4.8, 1.3]), 0.9);
          g.line(T([s * 8.8, 7.2, -3], [s * 4.9, 5.3, 0.5]), 1.1);
        });
        g.line(T([-8.8, 7.2, -3], [8.8, 7.2, -3]), 0.8, 0.5);
        g.line(
          Array.from({ length: 21 }, (_, i) => {
            const x = -4.2 + i * 0.42;
            return P(x, 4.55 + 0.45 * (1 - (x / 4.2) ** 2), 3.6);
          }),
          1.2
        );
        for (let i = 0; i < 5; i++) {
          g.box(-9.4, 1.1 + i * 0.95, -2.4, 0.9, 0.62, 4.6, "fr");
          g.box(8.5, 1.1 + i * 0.95, -2.4, 0.9, 0.62, 4.6, "fl");
        }
        g.box(-5.1, 0, 2.2, 1.0, 4.2, 0.3, "fr");
        g.box(4.1, 0, 2.2, 1.0, 4.2, 0.3, "fl");

        g.box(-3.4, 4.0, 2, 6.8, 0.45, 0.45, "fb");
        for (let i = 0; i < 24; i++) {
          g.line(T([-3.4 + i * 0.283, i % 2 ? 4.0 : 4.45, 1.99], [-3.4 + (i + 1) * 0.283, i % 2 ? 4.45 : 4.0, 1.99]), 0.7, 0.8, 0);
        }
        [-2.8, -1.7, -0.55, 0.55, 1.7, 2.8].forEach((x) => {
          g.box(x - 0.15, 3.4, 2, 0.3, 0.5, 0.3, "f");
          g.line(T([x - 0.12, 3.4, 1.98], [x + 0.12, 3.4, 1.98]), 1.6);
        });

        g.led({
          id: "s2",
          cols: 15,
          rows: 5,
          S: wall,
          marks: [
            [13, 0, "x"], [12, 0, "hatch"], [13, 1, "hatch"], [14, 0, "x"],
            [0, 3, "hatch", 2], [0, 4, "x"], [1, 4, "hatch"], [1, 1, "o"],
            [4, 1, "+"], [3, 2, "+"], [5, 3, "+"], [8, 2, "x"], [11, 3, "o"], [10, 1, "+"], [7, 1, "+"], [12, 4, "hatch"],
          ],
        });
        g.line(
          Array.from({ length: 21 }, (_, i) => {
            const a = (i / 20 - 0.5) * 2 * A;
            return P(R * Math.sin(a), 0.5, 3 - R * (1 - Math.cos(a)));
          }),
          1.2
        );

        const arcFn = (Y: number) =>
          Array.from({ length: 25 }, (_, i) => {
            const b = -1.35 + (2.7 * i) / 24;
            return P(6.2 * Math.sin(b), Y, 1 - 3.2 * Math.cos(b));
          });
        const top = [...arcFn(0.35), ...T([6.0, 0.35, 2.8], [-6.0, 0.35, 2.8])];
        g.shape(top, "#FBF9F3", 1.2);
        g.line(
          Array.from({ length: 25 }, (_, i) => {
            const b = -1.35 + (2.7 * i) / 24;
            return P(4.6 * Math.sin(b), 0.35, 1 - 2.2 * Math.cos(b));
          }),
          0.7,
          0.5,
          0
        );
        const ri = [...arcFn(0.35), ...arcFn(0).reverse()];
        g.shape(ri, "#E7E1D4", 1.3);
        g.hatch(ri, 80, 4, 0.55, 0.45);
        [[-6.4], [4.7]].forEach(([x0]) => {
          g.box(x0, 0, -1.25, 1.7, 0.12, 0.45, "ft");
          g.box(x0, 0, -0.8, 1.7, 0.23, 0.45, "ft");
        });
        g.wash(T([-6, 0.35, 0.3], [6, 0.35, 0.3], [4, 0.35, -1.6], [-4, 0.35, -1.6]), "#F2B49A", 0.18);
        g.person(...P(1.4, 0.35, 0.3), Math.abs(P(1.4, 0.35, 0.3)[1] - P(1.4, 2.1, 0.3)[1]));
        g.person(...P(-2.7, 0.35, -1.3), Math.abs(P(-2.7, 0.35, -1.3)[1] - P(-2.7, 2.1, -1.3)[1]));
        return g.out;
      }}
      overlay={
        <>
          <Dim a={topDim[0]} b={topDim[20]} pts={topDim} label="7,500 mm" />
          <Dim a={P(4.5, 3.0, 2.1)} b={P(4.5, 0.5, 2.1)} label="2,500 mm" v />
          <Chip x={990} y={226} text="LV-0204 · CURVED STAGE 7.5×2.5 M" to={topDim[19]} />
        </>
      }
    />
  );
}

/* ================= 3. COLUMN WRAP LV-0302 ================= */
export function ColumnWrapLV0302({ className, testId }: { className?: string; testId?: string }) {
  const P = camera({ yaw: 0, eye: 1.6, dist: 13, f: 1400, center: [0, 3, 0], at: [672, 330] });
  const r0 = 0.796;
  const H = (X: number, Z: number, h: number) => Math.abs(P(X, 0, Z)[1] - P(X, h, Z)[1]);
  return (
    <Scene
      className={className}
      testId={testId}
      title="Atrium with an LED-wrapped column, 1.6 metre diameter"
      build={(k) => {
        const g = Pen(k, 37, P);
        const T = g.T;
        const PI = Math.PI;
        for (let R = 3; R <= 9; R += 3) g.line(g.arc(R, 0, -0.2 * PI, 1.2 * PI, 48), 0.6, 0.4, 0);
        for (let i = -1; i <= 9; i++) {
          const a = (i * PI) / 8;
          g.line(T([1.2 * Math.cos(a), 0, 1.2 * Math.sin(a)], [9 * Math.cos(a), 0, 9 * Math.sin(a)]), 0.5, 0.35, 0);
        }
        g.wash(g.arc(1.3, 0, 0, 2 * PI, 30, 1), "#F2A688", 0.3);

        const gw = T([-9, 0, 9], [9, 0, 9], [9, 4, 9], [-9, 4, 9]);
        g.shape(gw, "#F3F5F1", 1.2);
        for (let x = -9; x <= 9; x += 1.5) g.line(T([x, 0, 9], [x, 4, 9]), 0.7, 0.8, 1);
        g.line(T([-9, 2.6, 9], [9, 2.6, 9]), 0.7);
        g.line(T([-2.5, 0, 9], [-2.5, 2.7, 9], [-0.5, 2.7, 9], [-0.5, 0, 9]), 1.2);

        [[-1], [1]].forEach(([s]) => {
          const q = T([s * 7.6, 5.4, -2], [s * 7.6, 5.4, 5.5], [s * 2.2, 5.4, 5.5], [s * 2.2, 5.4, -2]);
          g.shape(q, "#FBFCF8", 1.3);
          for (let i = 1; i < 5; i++) g.line([lerp(q[0], q[3], i / 5), lerp(q[1], q[2], i / 5)], 0.8, 0.8, 0);
          for (let j = 1; j < 4; j++) g.line([lerp(q[0], q[1], j / 4), lerp(q[3], q[2], j / 4)], 0.8, 0.8, 0);
          g.wash(q, "#B8C4C8", 0.18);
        });

        [[-7.4, 6.6], [-4.4, 8.2], [4.4, 8.2], [7.4, 6.6], [-6.4, 2.4], [6.4, 2.4]].forEach(([x, z]) =>
          g.box(x - 0.3, 0, z, 0.6, 5.0, 0.6, "fl")
        );

        const rail = g.arc(7, 3.35, -0.12 * PI, 1.12 * PI, 40);
        const slab = g.arc(7, 2.2, -0.12 * PI, 1.12 * PI, 40);
        const slab2 = g.arc(7, 1.9, -0.12 * PI, 1.12 * PI, 40);
        g.wash([...rail, ...slab.slice().reverse()], "#B8C4C8", 0.22);
        g.line(rail, 1.3);
        g.line(g.arc(7, 2.8, -0.12 * PI, 1.12 * PI, 40), 0.7, 0.7, 0);
        g.line(slab, 1.4);
        g.line(slab2, 1.1);
        for (let i = 0; i <= 34; i++) {
          const a = -0.12 * PI + (1.24 * PI * i) / 34;
          g.line(T([7 * Math.cos(a), 2.2, 7 * Math.sin(a)], [7 * Math.cos(a), 3.35, 7 * Math.sin(a)]), 0.6, 0.7, 0);
        }

        g.box(-8, 4.7, -0.5, 7.2, 0.7, 1, "fb");
        g.box(0.8, 4.7, -0.5, 7.2, 0.7, 1, "fb");
        const upper = [...g.arc(r0, 4.7, PI, 0, 20, -1), ...g.arc(r0, 3.4, 0, PI, 20, -1)];
        g.shape(upper, P2, 1.5);
        g.hatch(upper, 80, 5, 0.5, 0.25);
        const plinth = [...g.arc(r0 + 0.1, 0.4, PI, 0, 20, -1), ...g.arc(r0 + 0.1, 0, 0, PI, 20, -1)];
        g.shape(plinth, "#EEE9DD", 1.4);

        g.led({
          id: "s3",
          cols: 6,
          rows: 5,
          S: (u, v) => P(-r0 * Math.cos(PI * u), 3.4 - 3 * v, -r0 * Math.sin(PI * u)),
          marks: [
            [0, 1, "+"], [1, 0, "hatch"], [2, 1, "x"], [0, 4, "o"], [5, 4, "o"],
            [1, 4, "+"], [2, 3, "hatch"], [3, 4, "hatch"], [4, 3, "hatch"],
          ],
        });
        g.person(...P(-3.6, 0, 1.2), H(-3.6, 1.2, 1.75));
        g.person(...P(4.8, 0, 3.6), H(4.8, 3.6, 1.7));
        return g.out;
      }}
      overlay={
        <>
          <Dim a={P(-r0, 3.8, -r0)} b={P(r0, 3.8, -r0)} label="Ø 1,592 mm" />
          <Dim a={P(1.5, 3.4, 0)} b={P(1.5, 0.4, 0)} label="3,000 mm" v />
          <Chip x={826} y={190} text="LV-0302 · COLUMN WRAP Ø 1.6 M" to={P(0.55, 3.05, -0.55)} />
        </>
      }
    />
  );
}

/* ================= 4. CORNER FASCIA LV-0401 ================= */
export function CornerFasciaLV0401({ className, testId }: { className?: string; testId?: string }) {
  const P = camera({ yaw: -0.78, eye: 1.7, dist: 22, f: 1500, center: [0, 4.4, 0], at: [622, 330] });
  const H = (X: number, Z: number, h: number) => Math.abs(P(X, 0, Z)[1] - P(X, h, Z)[1]);
  return (
    <Scene
      className={className}
      testId={testId}
      fade={false}
      title="Building corner with a 90 degree wrap-around LED fascia"
      build={(k) => {
        const g = Pen(k, 51, P);
        const T = g.T;
        g.line(T([2, 0, -4.6], [20, 0, -4.6]), 1.0);
        g.line(T([-4.6, 0, 20], [-4.6, 0, 8], [-4.6, 0, 2]), 1.0);
        g.line(T([20, 0, -6], [2, 0, -6], [-2.4, 0, -5.2], [-6, 0, -2.4], [-6, 0, 20]), 1.1);
        g.wash(T([0, 0, 0], [-6, 0, 0], [-6, 0, 14], [0, 0, 14]), "#9C9484", 0.2);

        const wf = T([1.4, 0, 1.4], [12, 0, 1.4], [12, 4.2, 1.4], [1.4, 4.2, 1.4]);
        const wl = T([1.4, 0, 1.4], [1.4, 0, 12], [1.4, 4.2, 12], [1.4, 4.2, 1.4]);
        g.shape(wf, "#F3F5F1", 1.2);
        g.shape(wl, "#EEF1ED", 1.2);
        g.hatch(wl, 60, 8, 0.5, 0.25);
        for (let i = 0; i <= 9; i++) {
          const t = 1.4 + i * 1.18;
          g.line(T([t, 0, 1.4], [t, 4.2, 1.4]), 0.7, 0.8, 1);
          g.line(T([1.4, 0, t], [1.4, 4.2, t]), 0.7, 0.8, 1);
        }
        g.line(T([12, 2.6, 1.4], [1.4, 2.6, 1.4], [1.4, 2.6, 12]), 0.8);

        const so = T([0, 4.2, 0], [12, 4.2, 0], [12, 4.2, 1.4], [1.4, 4.2, 1.4], [1.4, 4.2, 12], [0, 4.2, 12]);
        g.shape(so, "#E6E0D3", 1.2);
        g.hatch(so, 15, 4, 0.55, 0.5);

        g.box(0, 4.2, 0, 12, 3.6, 12, "fl", { w: 1.6 });
        g.box(-0.12, 7.8, -0.12, 12.24, 0.28, 12.24, "fl");
        for (let t = 2; t < 12; t += 2) {
          g.line(T([t, 4.2, 0], [t, 7.8, 0]), 0.5, 0.35, 0);
          g.line(T([0, 4.2, t], [0, 7.8, t]), 0.5, 0.35, 0);
        }

        g.led({
          id: "s4a",
          cols: 8,
          rows: 3,
          frame: 3.2,
          S: (u, v) => P(8.64 * u, 7.55 - 2.88 * v, -0.12),
          marks: [
            [0, 0, "x"], [1, 1, "hatch"], [3, 0, "o"], [5, 0, "hatch"], [6, 0, "hatch"], [7, 0, "x"],
            [4, 1, "x"], [2, 2, "hatch"], [3, 2, "hatch"], [7, 2, "o"], [5, 2, "x"], [6, 1, "+"],
          ],
        });
        g.led({
          id: "s4b",
          cols: 8,
          rows: 3,
          frame: 3.2,
          S: (u, v) => P(-0.12, 7.55 - 2.88 * v, 8.64 * (1 - u)),
          marks: [
            [0, 0, "o"], [2, 0, "hatch"], [3, 0, "x"], [2, 1, "x"], [1, 2, "x"], [0, 2, "hatch"], [4, 2, "o"], [5, 1, "+"], [6, 0, "+"],
          ],
        });

        const cols = [[0.2, 11], [0.2, 8.3], [0.2, 5.6], [0.2, 2.9], [11, 0.2], [8.3, 0.2], [5.6, 0.2], [2.9, 0.2]].sort(
          (a, b) => b[0] + b[1] - (a[0] + a[1])
        );
        cols.forEach(([x, z]) => g.box(x, 0, z, 0.5, 4.2, 0.5, "fl"));
        g.box(0.1, 0, 0.1, 0.65, 4.2, 0.65, "fl");

        g.box(1.5, 0, -1.2, 9, 0.18, 0.6, "ft");
        g.box(2.2, 0, -0.6, 7.6, 0.36, 0.6, "ft");
        g.box(12.4, 0, -1.9, 3, 0.55, 1.3, "flt");
        g.box(-1.9, 0, 12.4, 1.3, 0.55, 3, "flt");
        g.shrub(...P(13.9, 0.55, -1.2), 16);
        g.shrub(...P(-1.2, 0.55, 13.9), 14);
        g.shrub(...P(-1.5, 0.05, 4.5), 13);
        g.person(...P(5.0, 0, -3.8), H(5.0, -3.8, 1.78));
        g.person(...P(5.9, 0, -3.5), H(5.9, -3.5, 1.72));
        return g.out;
      }}
      overlay={
        <>
          <Dim a={P(0, 8.35, -0.12)} b={P(8.64, 8.35, -0.12)} label="8,640 mm" />
          <Dim a={P(-0.12, 8.35, 0)} b={P(-0.12, 8.35, 8.64)} label="8,640 mm" />
          <Dim a={P(9.5, 7.55, -0.12)} b={P(9.5, 4.67, -0.12)} label="2,880 mm" v />
          <Chip x={905} y={154} text="LV-0401 · CORNER 90° FASCIA" to={P(5, 8.35, -0.12)} />
        </>
      }
    />
  );
}

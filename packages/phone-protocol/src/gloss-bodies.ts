/**
 * The glossy character bodies: soft 3D-looking shapes, each with its own fixed palette and face.
 *
 * `cursor` keeps its id so every saved bot that wears the default body draws the white mark without a data
 * migration; the others are new ids. Geometry is in a 200×200 box, the body centred and filling 184 units.
 */

export const GLOSS_BODY_IDS = ["pebble", "droplet", "softcube", "bean", "softstar", "puff", "bloom", "quad", "mound", "gem", "lozenge", "glint"] as const;

export type GlossBodyId = "cursor" | (typeof GLOSS_BODY_IDS)[number];

export type GlossEye =
  | { kind: "circle"; cx: number; cy: number; r: number }
  | { kind: "rect"; x: number; y: number; width: number; height: number; rx: number }
  /** A stroked curve: a closed or happy eye. */
  | { kind: "arc"; d: string; width: number };

export interface GlossBody {
  id: GlossBodyId;
  name: string;
  d: string;
  eyes: readonly GlossEye[];
  /** Top-left lit tone and bottom-right shade of the body gradient. */
  light: string;
  deep: string;
  ink: string;
  /** Opacity of the white sheen across the top, 0..1. */
  sheen: number;
  /** A hairline outline, for a pale body that would otherwise vanish on a light surface. */
  edge: boolean;
}

export const GLOSS_BODIES: Record<GlossBodyId, GlossBody> = {
  cursor: {
    id: "cursor",
    name: "Mark",
    d: "M 12.72 111.79 C 8 26.87 69.33 8 111.79 9.89 C 177.85 12.72 192 64.62 187.28 111.79 C 182.56 177.85 135.38 192 92.92 190.11 C 41.03 187.28 15.55 158.97 12.72 111.79 Z",
    eyes: [{ kind: "circle", cx: 67.45, cy: 102.36, r: 11.32 }, { kind: "rect", x: 116.51, y: 75.94, width: 20.76, height: 47.18, rx: 10.38 }],
    light: "#FFFFFF",
    deep: "#C4C4C9",
    ink: "#111113",
    sheen: 0.6,
    edge: true,
  },
  pebble: {
    id: "pebble",
    name: "Pebble",
    d: "M 12.72 111.79 C 8 26.87 69.33 8 111.79 9.89 C 177.85 12.72 192 64.62 187.28 111.79 C 182.56 177.85 135.38 192 92.92 190.11 C 41.03 187.28 15.55 158.97 12.72 111.79 Z",
    eyes: [{ kind: "rect", x: 67.45, y: 78.77, width: 16.98, height: 41.52, rx: 8.49 }, { kind: "rect", x: 110.85, y: 87.26, width: 16.98, height: 28.31, rx: 8.49 }],
    light: "#9BEBC6",
    deep: "#1E8A60",
    ink: "#0B2219",
    sheen: 0.35,
    edge: false,
  },
  droplet: {
    id: "droplet",
    name: "Droplet",
    d: "M 156.02 8 C 137.8 55.37 189.72 78.14 189.72 123.68 C 189.72 173.78 146.91 192 101.37 192 C 51.27 192 10.28 160.12 10.28 117.31 C 10.28 64.48 60.38 48.08 96.81 38.97 C 122.32 32.59 144.18 24.4 156.02 8 Z",
    eyes: [{ kind: "rect", x: 57.64, y: 108.2, width: 81.98, height: 18.22, rx: 9.11 }],
    light: "#FFA48A",
    deep: "#C93A2C",
    ink: "#3A0F0A",
    sheen: 0.35,
    edge: false,
  },
  softcube: {
    id: "softcube",
    name: "Soft cube",
    d: "M62.23 15.26 H137.77 A54.23 54.23 0 0 1 192 69.49 V130.51 A54.23 54.23 0 0 1 137.77 184.74 H62.23 A54.23 54.23 0 0 1 8 130.51 V69.49 A54.23 54.23 0 0 1 62.23 15.26 Z",
    eyes: [{ kind: "circle", cx: 66.11, cy: 102.42, r: 10.65 }, { kind: "circle", cx: 133.89, cy: 102.42, r: 10.65 }],
    light: "#C9BAFF",
    deep: "#5536C9",
    ink: "#1E1240",
    sheen: 0.35,
    edge: false,
  },
  bean: {
    id: "bean",
    name: "Bean",
    d: "M 11.79 93.36 C 8 30.76 62.06 9.9 104.74 19.38 C 133.2 25.07 144.58 40.25 171.13 34.56 C 197.69 29.81 192 85.77 186.31 114.23 C 176.82 171.13 125.61 190.1 81.98 186.31 C 34.56 182.52 15.59 144.58 11.79 93.36 Z",
    eyes: [{ kind: "arc", d: "M 55.42 110.43 Q 70.6 91.46 85.77 110.43", width: 6.64 }, { kind: "arc", d: "M 108.54 110.43 Q 123.71 91.46 138.89 110.43", width: 6.64 }],
    light: "#A9DDFF",
    deep: "#1F72C2",
    ink: "#0E2A44",
    sheen: 0.35,
    edge: false,
  },
  softstar: {
    id: "softstar",
    name: "Soft star",
    d: "M 89.1 31.39 Q 100 16.94 110.9 31.39 L 128.05 54.14 Q 134.05 62.08 143.45 65.33 L 170.4 74.61 Q 187.49 80.52 177.13 95.34 L 160.8 118.69 Q 155.09 126.84 154.91 136.79 L 154.4 165.29 Q 154.08 183.37 136.77 178.09 L 109.52 169.78 Q 100 166.87 90.48 169.78 L 63.23 178.09 Q 45.92 183.37 45.6 165.29 L 45.09 136.79 Q 44.91 126.84 39.2 118.69 L 22.87 95.34 Q 12.51 80.52 29.6 74.61 L 56.55 65.33 Q 65.95 62.08 71.95 54.14 Z",
    eyes: [{ kind: "arc", d: "M 71.04 115.76 Q 81.26 124.28 91.48 115.76", width: 5.96 }, { kind: "arc", d: "M 108.52 115.76 Q 118.74 124.28 128.96 115.76", width: 5.96 }],
    light: "#FFE89A",
    deep: "#D98E1C",
    ink: "#4A2E05",
    sheen: 0.4,
    edge: false,
  },
  puff: {
    id: "puff",
    name: "Puff",
    d: "M 185.72 100 A 35.7 29.24 0 0 1 160.61 149.64 A 35.7 29.24 0 0 1 100 170.2 A 35.7 29.24 0 0 1 39.39 149.64 A 35.7 29.24 0 0 1 14.28 100 A 35.7 29.24 0 0 1 39.39 50.36 A 35.7 29.24 0 0 1 100 29.8 A 35.7 29.24 0 0 1 160.61 50.36 A 35.7 29.24 0 0 1 185.72 100 Z",
    eyes: [{ kind: "rect", x: 70, y: 82, width: 17, height: 36, rx: 8.5 }, { kind: "rect", x: 113, y: 82, width: 17, height: 36, rx: 8.5 }],
    light: "#DCE8FF",
    deep: "#5F82D1",
    ink: "#14213D",
    sheen: 0.4,
    edge: false,
  },
  bloom: {
    id: "bloom",
    name: "Bloom",
    d: "M 62.28 34.68 A 40 40 0 0 1 137.72 34.68 A 40 40 0 0 1 175.43 100 A 40 40 0 0 1 137.72 165.32 A 40 40 0 0 1 62.28 165.32 A 40 40 0 0 1 24.57 100 A 40 40 0 0 1 62.28 34.68 Z",
    eyes: [{ kind: "circle", cx: 80, cy: 104, r: 11 }, { kind: "circle", cx: 120, cy: 104, r: 11 }],
    light: "#FFC4DE",
    deep: "#CF467F",
    ink: "#3D0F22",
    sheen: 0.35,
    edge: false,
  },
  quad: {
    id: "quad",
    name: "Trefoil",
    d: "M 47.51 80.45 A 54 54 0 1 1 152.49 80.45 A 54 54 0 1 1 100 171.36 A 54 54 0 1 1 47.51 80.45 Z",
    eyes: [{ kind: "rect", x: 74, y: 86, width: 17, height: 36, rx: 8.5 }, { kind: "rect", x: 109, y: 86, width: 17, height: 36, rx: 8.5 }],
    light: "#CDEFA6",
    deep: "#4E9A2A",
    ink: "#14290A",
    sheen: 0.35,
    edge: false,
  },
  mound: {
    id: "mound",
    name: "Mound",
    d: "M 71.54 72.5 Q 100 26 128.46 72.5 L 163.34 129.5 Q 191.8 176 134.88 176 L 65.12 176 Q 8.2 176 36.66 129.5 Z",
    eyes: [{ kind: "circle", cx: 85, cy: 130, r: 10 }, { kind: "circle", cx: 115, cy: 130, r: 10 }],
    light: "#FFD0A0",
    deep: "#D8692A",
    ink: "#3D1A06",
    sheen: 0.35,
    edge: false,
  },
  gem: {
    id: "gem",
    name: "Gem",
    d: "M 184.13 84 Q 194 100 184.13 116 L 156.87 160.21 Q 147 176.21 127.26 176.21 L 72.74 176.21 Q 53 176.21 43.13 160.21 L 15.87 116 Q 6 100 15.87 84 L 43.13 39.79 Q 53 23.79 72.74 23.79 L 127.26 23.79 Q 147 23.79 156.87 39.79 Z",
    eyes: [{ kind: "arc", d: "M 60 108 Q 75 90 90 108", width: 6.5 }, { kind: "arc", d: "M 110 108 Q 125 90 140 108", width: 6.5 }],
    light: "#A8EFE4",
    deep: "#1E9C8C",
    ink: "#08302B",
    sheen: 0.4,
    edge: false,
  },
  lozenge: {
    id: "lozenge",
    name: "Lozenge",
    d: "M 85.27 31.84 Q 111.13 12.63 131.43 37.11 L 172.03 86.06 Q 192.33 110.53 166.47 129.74 L 114.73 168.16 Q 88.87 187.37 68.57 162.89 L 27.97 113.94 Q 7.67 89.47 33.53 70.26 Z",
    eyes: [{ kind: "rect", x: 78, y: 80, width: 16, height: 34, rx: 8 }, { kind: "rect", x: 108, y: 76, width: 16, height: 34, rx: 8 }],
    light: "#FFB8BD",
    deep: "#C9303E",
    ink: "#3D0A0E",
    sheen: 0.35,
    edge: false,
  },
  glint: {
    id: "glint",
    name: "Glint",
    d: "M 88.52 20.18 Q 100 -4.2 111.48 20.18 Q 122.96 44.57 148.32 35.44 Q 173.68 26.32 164.56 51.68 Q 155.43 77.04 179.82 88.52 Q 204.2 100 179.82 111.48 Q 155.43 122.96 164.56 148.32 Q 173.68 173.68 148.32 164.56 Q 122.96 155.43 111.48 179.82 Q 100 204.2 88.52 179.82 Q 77.04 155.43 51.68 164.56 Q 26.32 173.68 35.44 148.32 Q 44.57 122.96 20.18 111.48 Q -4.2 100 20.18 88.52 Q 44.57 77.04 35.44 51.68 Q 26.32 26.32 51.68 35.44 Q 77.04 44.57 88.52 20.18 Z",
    eyes: [{ kind: "rect", x: 72, y: 83, width: 17, height: 34, rx: 8.5 }, { kind: "rect", x: 111, y: 83, width: 17, height: 34, rx: 8.5 }],
    light: "#E4CCFF",
    deep: "#8A4FD8",
    ink: "#241040",
    sheen: 0.4,
    edge: false,
  },
};

export function isGlossBody(value: unknown): value is GlossBodyId {
  return typeof value === "string" && Object.hasOwn(GLOSS_BODIES, value);
}

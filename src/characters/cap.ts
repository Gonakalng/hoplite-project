import { poly, Pt } from "./svg";

const rad = (deg: number) => (deg * Math.PI) / 180;
const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const steps = (from: number, to: number, n: number) =>
  Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);

export type CapOptions = {
  /** Radius of the cap opening, head units. */
  radius: number;
  /** Height of the crown above the band. */
  height: number;
  /** How far the cap is turned sideways; the visor points this way. */
  turnDeg: number;
  /** Camera elevation; small positive values look slightly down on the cap. */
  elevationDeg: number;
  /** Screen y of the centre of the band. */
  baseY: number;
  brimLength: number;
};

/**
 * Projects a simple 3D snapback (dome crown and flat brim) so the cap can be
 * turned to any angle and keep believable seams, visor and logo placement.
 */
export const capGeometry = ({
  radius: R,
  height: H,
  turnDeg,
  elevationDeg,
  baseY,
  brimLength: L,
}: CapOptions) => {
  const turn = rad(turnDeg);
  const e = rad(elevationDeg);
  const project = (x: number, y: number, z: number): Pt => [
    x,
    baseY - y * Math.cos(e) + z * Math.sin(e),
  ];
  // Azimuth is measured from the cap's own front; `u` is the angle up the dome.
  const onDome = (azimuth: number, u: number): Pt => {
    const a = azimuth + turn;
    return project(
      R * Math.cos(u) * Math.sin(a),
      H * Math.sin(u),
      R * Math.cos(u) * Math.cos(a),
    );
  };

  const apparentHeight = Math.hypot(H * Math.cos(e), R * Math.sin(e));
  const top = steps(Math.PI, 0, 48).map(
    (t): Pt => [R * Math.cos(t), baseY - apparentHeight * Math.sin(t)],
  );
  const frontBand = steps(Math.PI / 2, -Math.PI / 2, 48).map((w) =>
    project(R * Math.sin(w), 0, R * Math.cos(w)),
  );

  const brimPoint = (phi: number, reach: number): Pt => {
    const r = R + L * reach * Math.pow(Math.max(0, Math.cos(phi)), 0.75);
    const a = phi + turn;
    return project(r * Math.sin(a), -0.05 * (r - R), r * Math.cos(a));
  };
  const phis = steps(-Math.PI / 2, Math.PI / 2, 64);
  const outer = phis.map((p) => brimPoint(p, 1));
  const attach = [...phis].reverse().map((p) => brimPoint(p, 0));

  const frame = (azimuth: number, u: number) => {
    const a = azimuth + turn;
    const [cx, cy] = onDome(azimuth, u);
    const len = Math.hypot(R * Math.sin(u), H * Math.cos(u));
    const ex = [Math.cos(a), -Math.sin(a) * Math.sin(e)];
    const ey = [
      (R * Math.sin(u) * Math.sin(a)) / len,
      (H * Math.cos(u) * Math.cos(e) +
        R * Math.sin(u) * Math.cos(a) * Math.sin(e)) /
        len,
    ];
    return `matrix(${r3(ex[0])} ${r3(ex[1])} ${r3(ey[0])} ${r3(ey[1])} ${r1(cx)} ${r1(cy)})`;
  };

  const panelSeams = [0, 60, 120, 180, 240, 300].map(rad);
  const visible = (azimuth: number, min: number) =>
    Math.cos(azimuth + turn) > min;

  // Rear opening of the snapback: an arch on the back panel above the strap.
  const W = 0.46;
  const U = 0.56;
  const strapU = 0.14;
  const back = visible(Math.PI, 0.08)
    ? {
        opening: poly([
          ...steps(0, Math.PI, 32).map((t) =>
            onDome(Math.PI + W * Math.cos(t), U * Math.sin(t)),
          ),
          ...steps(-W, W, 12).map((w) => onDome(Math.PI + w, 0)),
        ]),
        strap: poly([
          ...steps(-W - 0.06, W + 0.06, 24).map((w) =>
            onDome(Math.PI + w, strapU),
          ),
          ...steps(W + 0.06, -W - 0.06, 24).map((w) => onDome(Math.PI + w, 0)),
        ]),
        snaps: steps(-W * 0.72, W * 0.72, 5).map((w) => ({
          at: onDome(Math.PI + w, strapU / 2),
          squash: Math.max(0.2, Math.cos(Math.PI + w + turn)),
        })),
      }
    : null;

  return {
    crown: poly([...top, ...frontBand]),
    brimTop: poly([...outer, ...attach]),
    brimEdge: poly([
      ...outer,
      ...[...outer].reverse().map(([x, y]): Pt => [x, y + 6]),
    ]),
    brimStitches: [0.9, 0.78].map((reach) =>
      poly(
        phis.slice(5, -5).map((p) => brimPoint(p, reach)),
        false,
      ),
    ),
    bandStitch: poly(
      steps(Math.PI / 2, -Math.PI / 2, 40).map((w) =>
        project(R * Math.sin(w), 12, R * Math.cos(w)),
      ),
      false,
    ),
    seams: panelSeams
      .filter((a) => visible(a, 0.02))
      .map((a) =>
        poly(
          // The back seam starts above the strap opening.
          steps(Math.abs(a - Math.PI) < 1e-6 ? U : 0, Math.PI / 2, 24).map(
            (u) => onDome(a, u),
          ),
          false,
        ),
      ),
    eyelets: panelSeams
      .map((a) => a + rad(30))
      .filter((a) => visible(a, 0.25))
      .map((a) => ({ at: onDome(a, 0.66), squash: Math.cos(a + turn) })),
    button: project(0, H, 0),
    // Only set while the panel faces the viewer; hidden at grazing angles,
    // where the flat patch would poke past the dome.
    logo: visible(0, 0.3) ? frame(0, 0.42) : null,
    sideBadge: visible(rad(-100), 0.3) ? frame(rad(-100), 0.22) : null,
    back,
  };
};

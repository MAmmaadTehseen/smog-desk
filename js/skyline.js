// The city silhouettes behind the smog chart, drawn as SVG paths on a 1000 by 260 field
// with the ground at the bottom. They are simple drawings, not survey outlines.
const W = 1000;
const H = 260;

const box = (x, width, height) => `M${x} ${H}V${H - height}h${width}V${H}Z`;
const dome = (cx, base, r) => `M${cx - r} ${base}c${-r * 0.35} ${-r * 0.75} ${r * 0.25} ${-r * 1.25} ${r} ${-r * 1.7}c${r * 0.75} ${r * 0.45} ${r * 1.35} ${r * 0.95} ${r} ${r * 1.7}Z`;
const minaret = (x, height, w = 7) => {
  const top = H - height;
  return `${box(x - w / 2, w, height)}M${x - w} ${top + 26}h${w * 2}v5h${-w * 2}ZM${x - w * 0.85} ${top}h${w * 1.7}v4h${-w * 1.7}ZM${x - w * 0.6} ${top}Q${x - w * 0.7} ${top - 9} ${x} ${top - 17}Q${x + w * 0.7} ${top - 9} ${x + w * 0.6} ${top}Z`;
};
const tank = (x, height) => `${box(x + 3, 2, height - 12)}${box(x + 15, 2, height - 12)}M${x} ${H - height}h20v14h-20Z`;
const pylon = (x, height) => `M${x - 13} ${H}L${x - 2} ${H - height}h4L${x + 13} ${H}h-3L${x} ${H - height + 14}L${x - 10} ${H}ZM${x - 17} ${H - height + 16}h34v2.5h-34ZM${x - 13} ${H - height + 30}h26v2.5h-26Z`;
const chimney = (x, height) => `M${x - 7} ${H}L${x - 4} ${H - height}h8L${x + 7} ${H}Z`;
const tree = (x, r) => `${box(x - 1.5, 3, r * 1.6)}M${x - r} ${H - r * 1.7}a${r} ${r * 0.95} 0 1 1 ${r * 2} 0a${r} ${r * 0.6} 0 1 1 ${-r * 2} 0Z`;

/** Rows of flat-roofed houses. The steps repeat, but not in time with the chart's hours. */
function town(from, to, base, seed) {
  let path = "";
  let x = from;
  let step = seed;
  while (x < to) {
    step = (step * 73 + 41) % 101;
    const width = 20 + (step % 27);
    const height = base + (step % 5) * 7;
    path += box(x, width + 1, height);
    if (step % 4 === 0) path += box(x + 4, 7, height + 9);
    if (step % 11 === 0) path += tank(x + 3, height + 24);
    x += width;
  }
  return path;
}

/** Minar-e-Pakistan: a tower that narrows from petal-like slabs, with a small dome. */
function minarEPakistan(x) {
  return `M${x - 34} ${H}Q${x - 14} ${H - 26} ${x - 11} ${H - 62}L${x - 7} ${H - 186}h14L${x + 11} ${H - 62}Q${x + 14} ${H - 26} ${x + 34} ${H}Z`
    + `M${x - 15} ${H - 78}h30v6h-30ZM${x - 14} ${H - 122}h28v5h-28ZM${x - 14} ${H - 190}h28v7h-28ZM${x - 6} ${H - 190}v-13h12v13Z${dome(x, H - 202, 7)}`;
}

/** Badshahi Mosque: three domes over a long prayer hall, with a tall minaret at each end. */
function badshahi(x) {
  return `${box(x - 78, 156, 52)}${box(x - 20, 40, 70)}${dome(x, H - 70, 23)}${dome(x - 49, H - 52, 17)}${dome(x + 49, H - 52, 17)}`
    + `${minaret(x - 98, 138, 9)}${minaret(x + 98, 138, 9)}`;
}

/** Mazar-e-Quaid: a white cube with sloping walls and a plain round dome. */
function mazarEQuaid(x) {
  return `M${x - 66} ${H}v-14h132v14ZM${x - 48} ${H - 14}L${x - 40} ${H - 92}h80L${x + 48} ${H - 14}ZM${x - 36} ${H - 92}a36 40 0 0 1 72 0Z`;
}

/** Faisal Mosque: a folded tent shape between four thin minarets. */
function faisalMosque(x) {
  const thin = (at, height) => `M${at - 4} ${H}V${H - height + 30}L${at} ${H - height}L${at + 4} ${H - height + 30}V${H}Z`;
  return `M${x - 84} ${H}L${x - 58} ${H - 40}L${x - 34} ${H - 34}L${x} ${H - 104}L${x + 34} ${H - 34}L${x + 58} ${H - 40}L${x + 84} ${H}Z${thin(x - 92, 190)}${thin(x + 92, 190)}${thin(x - 62, 172)}${thin(x + 62, 172)}`;
}

const LANDMARKS = {
  lahore: () => minarEPakistan(300) + badshahi(690),
  karachi: () => mazarEQuaid(640) + box(210, 34, 172) + box(250, 26, 138) + box(330, 30, 156) + box(860, 30, 148),
  islamabad: () => faisalMosque(620),
};
// Elsewhere: an ordinary town with a neighbourhood mosque, water tanks and a brick kiln.
const ordinary = () => `${box(600, 74, 46)}${dome(637, H - 46, 19)}${minaret(590, 118)}${minaret(684, 118)}${chimney(250, 128)}`;

export const SKYLINE = {
  width: W,
  height: H,
  /** Two layers: the far one is drawn paler. */
  paths(cityId) {
    const landmark = (LANDMARKS[cityId] || ordinary)();
    return {
      far: town(-5, W, 40, 17) + pylon(120, 116) + pylon(470, 104) + pylon(905, 110) + landmark,
      near: town(-12, W, 17, 58) + tree(60, 16) + tree(396, 19) + tree(424, 13) + tree(806, 18) + tree(956, 15),
    };
  },
};

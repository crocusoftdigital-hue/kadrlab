// KadrLab — shot ideyaları və kamera hərəkətləri
const deg = Math.PI / 180;

export function shotIdeas(room, cam) {
  const { W, D, H } = room;
  const here = [
    { icon: '🏞️', title: 'Geniş plan', desc: 'Məkanı tam göstərir — açılış kadrı üçün.', set: { lens: 16, y: Math.min(1.35, H - 0.3), pitch: -3, roll: 0 } },
    { icon: '🎬', title: 'Orta plan', desc: 'Təbii baxış, insan gözünə yaxın.', set: { lens: 35, y: 1.5, pitch: -2, roll: 0 } },
    { icon: '🔍', title: 'Yaxın plan / detal', desc: 'Fonu sıxır, detala fokus.', set: { lens: 85, y: 1.3, pitch: -6, roll: 0 } },
    { icon: '⬆️', title: 'Aşağı bucaq', desc: 'Kamera dizdən aşağı, yuxarı baxır — məkan böyük görünür.', set: { lens: 20, y: 0.45, pitch: 10, roll: 0 } },
    { icon: '⬇️', title: 'Yuxarı bucaq', desc: 'Yuxarıdan aşağı — otağın planını hiss etdirir.', set: { lens: 18, y: Math.max(1.6, H - 0.35), pitch: -22, roll: 0 } },
    { icon: '↗️', title: 'Holland bucağı', desc: 'Əyik üfüq — gərginlik, dinamika.', set: { lens: 28, y: 1.4, pitch: -2, roll: 12 } },
    { icon: '📱', title: 'Telefon POV', desc: 'Telefonun əsas kamerası kimi (26 mm), göz səviyyəsi.', set: { lens: 26, y: 1.6, pitch: 0, roll: 0 } },
  ];
  const ins = 0.3;
  const corners = [[ins, ins], [W - ins, ins], [W - ins, D - ins], [ins, D - ins]];
  const best = corners.map(([x, z], i) => {
    const [tx, tz] = corners[(i + 2) % 4];
    return {
      icon: '📐', title: `Künc ${i + 1} → diaqonal`, desc: 'Otağı ən böyük göstərən klassik interyer kadrı.',
      set: { x, z, yaw: yawTo(x, z, tx, tz), lens: 16, y: 1.2, pitch: -3, roll: 0 },
    };
  });
  const walls = [
    [W / 2, D - ins, W / 2, 0, 'divar 1–2'],
    [ins, D / 2, W, D / 2, 'divar 2–3'],
    [W / 2, ins, W / 2, D, 'divar 3–4'],
    [W - ins, D / 2, 0, D / 2, 'divar 4–1'],
  ].map(([x, z, tx, tz, n]) => ({
    icon: '🖼️', title: `Simmetrik: ${n}`, desc: 'Divara düz baxış, mərkəzdə simmetrik kompozisiya.',
    set: { x, z, yaw: yawTo(x, z, tx, tz), lens: 20, y: 1.3, pitch: 0, roll: 0 },
  }));
  void cam;
  return { here, best: [...best, ...walls] };
}

export function yawTo(x, z, tx, tz) {
  return Math.atan2(-(tx - x), -(tz - z)) / deg;
}

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// hərəkət: start vəziyyətindən t∈[0,1] üçün yeni vəziyyət
export const MOVES = [
  { id: 'dollyIn', icon: '⏩', title: 'Dolly-in', desc: 'Kamera irəli sürüşür (0.8 m)', dur: 4, fn: (s, t) => fwd(s, 0.8 * ease(t)) },
  { id: 'dollyOut', icon: '⏪', title: 'Dolly-out', desc: 'Kamera geri çəkilir', dur: 4, fn: (s, t) => fwd(s, -0.8 * ease(t)) },
  { id: 'truckL', icon: '⬅️', title: 'Sola yan hərəkət', desc: 'Truck — yana sürüşmə, paralaks', dur: 4, fn: (s, t) => side(s, -0.8 * ease(t)) },
  { id: 'truckR', icon: '➡️', title: 'Sağa yan hərəkət', desc: 'Truck sağa', dur: 4, fn: (s, t) => side(s, 0.8 * ease(t)) },
  { id: 'pedUp', icon: '⏫', title: 'Pedestal yuxarı', desc: 'Kamera şaquli qalxır', dur: 4, fn: (s, t) => ({ ...s, y: s.y + 0.6 * ease(t) }) },
  { id: 'pan', icon: '↔️', title: 'Pan', desc: 'Yerində sağa dönmə (40°)', dur: 5, fn: (s, t) => ({ ...s, yaw: s.yaw - 40 * ease(t) }) },
  { id: 'tilt', icon: '↕️', title: 'Tilt', desc: 'Yuxarıdan aşağı baxış', dur: 4, fn: (s, t) => ({ ...s, pitch: s.pitch + 15 - 30 * ease(t) }) },
  { id: 'orbit', icon: '🔄', title: 'Orbit (qövs)', desc: '2 m qarşıdakı nöqtə ətrafında 25°', dur: 6, fn: (s, t) => orbit(s, 2, -25 * ease(t)) },
  { id: 'vertigo', icon: '🌀', title: 'Dolly zoom', desc: 'Geri çəkil + zoom (Vertigo effekti)', dur: 5, fn: (s, t) => vertigo(s, ease(t)) },
  { id: 'crane', icon: '🏗️', title: 'Kran', desc: 'Aşağıdan yuxarı qalxıb aşağı baxır', dur: 6, fn: (s, t) => { const e = ease(t); return fwd({ ...s, y: 0.5 + e * 1.6, pitch: 8 - e * 26 }, 0.5 * e); } },
];

function fwd(s, d) {
  const y = s.yaw * deg;
  return { ...s, x: s.x - Math.sin(y) * d, z: s.z - Math.cos(y) * d };
}
function side(s, d) {
  const y = s.yaw * deg;
  return { ...s, x: s.x + Math.cos(y) * d, z: s.z - Math.sin(y) * d };
}
function orbit(s, r, a) {
  const y = s.yaw * deg;
  const tx = s.x - Math.sin(y) * r, tz = s.z - Math.cos(y) * r;
  const ny = (s.yaw + a) * deg;
  return { ...s, x: tx + Math.sin(ny) * r, z: tz + Math.cos(ny) * r, yaw: s.yaw + a };
}
function vertigo(s, e) {
  const d0 = 2.2; // obyektə məsafə
  const back = 1.0 * e;
  const lens = s.lens * (d0 + back) / d0;
  return { ...fwd(s, -back), lens };
}

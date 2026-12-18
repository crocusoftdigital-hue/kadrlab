// KadrLab — "kamera burada" nişanı: 1-ci şəkildə toxunulan nöqtə
export function pinSvg(pin) {
  if (!pin) return '';
  const x = (pin.u * 100).toFixed(2), y = (pin.v * 100).toFixed(2);
  return `<div class="pin" style="left:${x}%;top:${y}%">
    <svg viewBox="0 0 40 52" width="40" height="52" aria-hidden="true">
      <ellipse cx="20" cy="49" rx="9" ry="3" fill="rgba(0,0,0,.45)"/>
      <path d="M20 48 L20 30" stroke="#fff" stroke-width="2.5"/>
      <path d="M12 48 L20 30 L28 48" fill="none" stroke="#fff" stroke-width="2"/>
      <rect x="6" y="12" width="22" height="16" rx="3" fill="#ef4444" stroke="#fff" stroke-width="2"/>
      <path d="M28 16 l8 -4 v16 l-8 -4z" fill="#ef4444" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="17" cy="20" r="4" fill="#0b0d10"/>
    </svg><span>Kamera</span></div>`;
}

// KadrLab — şəkil yükləmə (kiçildir, oriyentasiyanı brauzer düzəldir)
let uid = 1;
export function loadPhoto(src, name = 'Şəkil') {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 2048;
      const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      if (typeof src !== 'string') URL.revokeObjectURL(img.src);
      resolve({ id: uid++, name, canvas: cv, w: cv.width, h: cv.height, url: cv.toDataURL('image/jpeg', 0.88), yaw: 0, pitch: 0 });
    };
    img.onerror = reject;
    img.src = typeof src === 'string' ? src : URL.createObjectURL(src);
  });
}

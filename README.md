# KadrLab — kamera buradan necə görəcək? 🎥

Kameranı (video/foto kamera) otaqda bir yerə qoymamışdan əvvəl, **oradan necə görəcəyini** telefonla yoxla.

- **Tam pulsuz, AI yoxdur.** Hər şey brauzerdə, sadə şəkil riyaziyyatı ilə hesablanır.
- **Telefonda və kompüterdə işləyir.** Veb sayt kimi açılır, "Ana ekrana əlavə et" ilə tətbiq kimi quraşdırılır.
- **Şəkillər heç yerə göndərilmir.**

🌐 Onlayn: https://crocusoftdigital-hue.github.io/kadrlab/

## 3 addım

1. **Kamera harada dayanacaq?** — o yeri uzaqdan çək və şəkildə kameranın duracağı nöqtəyə toxun (istəyə görə).
2. **O yerdən telefonla çək** — həmin nöqtədə dayan: **düz**, sonra bir az **sola** və **sağa** dönüb çək (1–3 şəkil). Tətbiq onları avtomatik birləşdirir.
3. **Kamera belə görəcək** — obyektiv (16–85 mm), format (16:9, 9:16, kino, 4:3, 1:1) və hazır kadr ideyaları. 📸 ilə kadrları saxla və yüklə.

Barmaqla sürüşdürüb kadrı yönəldə, iki barmaqla zoom edə bilərsən.

## Texnika

- Sol/sağ şəkillər düz şəkillə **silindrik proyeksiya + kənar korrelyasiyası** ilə avtomatik uyğunlaşdırılır (`js/solver.js`).
- Eyni nöqtədən çəkilmiş şəkillər sferik panorama kimi yığılır və virtual kamera istənilən obyektivlə oradan "baxır" (`js/scene.js`, Three.js).
- Telefonun 1× kamerası (26 mm ekvivalent) fərz olunur.

## İşə salmaq

**macOS:** `KadrLab-baslat.command` faylına iki dəfə kliklə.

Və ya terminalda (asılılıq yoxdur):

```bash
node server.mjs        # və ya: python3 -m http.server 8080
```

Kompüterdə: http://localhost:8080 · Telefonda (eyni Wi-Fi): `http://<kompüterin-IP-si>:8080`

## Struktur

```
index.html          səhifə
css/style.css       dizayn
js/main.js          3 addımlı axın
js/solver.js        şəkilləri avtomatik birləşdirmə
js/scene.js         kamera ekranı (Three.js)
js/shots.js         kadr ideyaları, obyektivlər, formatlar
js/editor.js        şəkil yükləmə
js/map.js           "Kamera burada" nişanı
demo/               nümunə şəkillər
tools/              nümunə şəkilləri yaradan səhifə
vendor/             three.js
```

Lisenziya: MIT

# KadrLab — kameranı otaqda sına 🎥

Otağın bir neçə şəklini çək, kameranı istədiyin nöqtəyə qoy və həmin yerdən **kameranın nə görəcəyini** əvvəlcədən gör: obyektiv, hündürlük, bucaq, shot ideyaları və kamera hərəkətləri.

- **Tam pulsuz, AI yoxdur.** Hər şey riyaziyyatla, brauzerin içində hesablanır. Heç bir server, açar və ya token lazım deyil.
- **Telefonda və kompüterdə işləyir.** Veb sayt kimi açılır, istəsən "Ana ekrana əlavə et" ilə tətbiq kimi quraşdırılır (PWA).
- **Şəkillər heç yerə göndərilmir.** Hər şey sənin cihazında qalır.

## Necə işləyir?

1. **Otağın ölçüləri.** En, uzunluq, hündürlük (metr). Künclər plan üzərində 1 → 2 → 3 → 4 ardıcıllığı ilə nömrələnir.
2. **Şəkillər.** Telefonun 1× kamerası ilə, otağın künclərini tutaraq çək:
   - A: kameranı qoymaq istədiyin yer görünsün,
   - B: həmin yerdə dayanıb əks tərəfə (kameranın baxacağı tərəfə),
   - C, D: sağ və sol künclər.
3. **Kalibrləmə.** Hər şəkil üçün "nəyə baxır" seç (divar və ya künc), sonra rəngli nöqtələri şəkildəki künclərə və döşəmə/tavan xətlərinə sürüşdür. Yaşıl qırıq xətlər otağın sərhədləri ilə üst-üstə düşəndə şəkil hazırdır.
4. **Kamera nöqtəsi.** Planda toxun, ya da şəkil üzərində "📍 Kamera nöqtəsini seç" ilə döşəməyə toxun. Kamera həmin yerdən şəklin çəkildiyi tərəfə baxacaq.
5. **Sına.** Obyektivi (12–135 mm), hündürlüyü, tilt və roll bucağını dəyiş. Shot ideyalarını yoxla, kameranı bir az hərəkət etdir (dolly, truck, pan, orbit, dolly zoom və s.), kadrları storyboard-a saxla, hərəkəti video kimi yaz.

### Texnika

- **Perspektiv kalibrləmə (PnP):** şəkildə işarələnmiş künc və xətlərdən telefonun yeri, istiqaməti və fokus məsafəsi Levenberg–Marquardt üsulu ilə tapılır (`js/solver.js`).
- **Proyektiv teksturalama:** otaq sadə 3D qutu kimi qurulur və hər şəkil proyektor kimi divarlara, döşəməyə, tavana və əşyalara "yansıdılır". Hər piksel üçün virtual kameranın baxış bucağına ən yaxın şəkil seçilir, gizli sahələr dərinlik xəritəsi ilə ayrılır (`js/scene.js`).
- **Boz şəbəkə** — heç bir şəklin görmədiyi sahədir. "Örtük %" kadrın neçə faizinin şəkillərlə örtüldüyünü göstərir.

### Məhdudiyyətlər

- Divan, masa kimi əşyalar əlavə edilməsə, divara/döşəməyə "yapışmış" görünür. Sadə qutu kimi əlavə et — həcmli görünəcək.
- Kamera şəkillərin çəkildiyi yerlərdən çox uzaqlaşdıqca təhrif artır. "Bir az hərəkət" üçün idealdır.
- iPhone HEIC şəkilləri bəzi kompüter brauzerlərində açılmaya bilər — JPEG kimi göndər (telefonda birbaşa işləyir).

## İşə salmaq

**macOS-da ən asanı:** `KadrLab-baslat.command` faylına iki dəfə kliklə — server açılır və brauzer avtomatik açılır.

Və ya terminalda (heç bir asılılıq yoxdur):

```bash
cd kadrlab
node server.mjs
# və ya: python3 -m http.server 8080
```

Kompüterdə: <http://localhost:8080>
Telefonda (eyni Wi-Fi şəbəkəsində): `http://<kompüterin-IP-si>:8080`
(macOS-da IP: `ipconfig getifaddr en0`)

## Struktur

```
index.html            əsas səhifə
css/style.css         dizayn
js/main.js            tətbiqin məntiqi, UI
js/solver.js          kamera pozasının hesablanması (PnP, LM)
js/scene.js           Three.js səhnəsi, proyektiv teksturalama
js/map.js             yuxarıdan plan
js/editor.js          şəkil üzərində işarələmə
js/shots.js           shot ideyaları və kamera hərəkətləri
demo/                 demo otaq (sintetik şəkillər)
tools/demo-gen.html   demo şəkilləri yaradan səhifə
vendor/               three.js (r170)
```

Lisenziya: MIT

# Стиль артов карт — описание 1 в 1

Разбор всех 105 иллюстраций в `nemesis/client/art/` (сгенерированы для этой игры, сканов
настольных артов в проекте нет). Ниже — то, что у них общее; по этому списку проверяется любой
новый арт.

## 1. Формат

* 512×256, JPEG (~20–35 КБ), 2:1, sRGB, без рамок, подписей, текста и водяных знаков.
* Ни одного человека, руки или силуэта в кадре; максимум — кровяные разводы и мусор на полу.

## 2. Композиция

* Один предмет, по центру, лежит или стоит **на металлической поверхности** (плиты пола, стол,
  полка). Камера — сверху под 25–45°, предмет в три четверти.
* Предмет **крупный**: обычно занимает 40–90 % ширины и 45–85 % высоты кадра, часто обрезается
  краем кадра (`handgun`, `energyPistol`, `medkit`, `battleSuit`). Пустого пола вокруг — немного:
  полоса поверхности под предметом и тёмные поля по краям.
* Никакой «широкой панорамы комнаты»: коридор/окно/дверь — только как сжатый фон за предметом.
* Силуэт читается сразу: узнаваемая геометрия, чуть утрированные пропорции (иконка, а не фото).

## 3. Рендер

* Основа — стилизованный 3D-рендер hard-surface, **поверх которого прорисована живопись**:
  тёмный контур по силуэту и по стыкам деталей, 2–4 ступени тона вместо плавного градиента,
  матовые материалы без «пластикового» глянца.
* Кромки и фаски подчёркнуты светлым бликом (белая или цветная узкая полоса по ребру).
* Поверхность предмета чистая: тонкие царапины, потёртости, редкие пятна; **без** фотографической
  грязи, шума, зерна, швов текстур.
* Плавных «мыльных» градиентов нет: свет ложится ступенями, тени плотные, почти чёрные.

## 4. Свет

* Один сильный направленный ключевой свет сбоку/сверху: даёт яркий блик на предмете и
  **нарисованное пятно света на поверхности под ним** (овальный ореол, `flashbang`, `grenade`).
* Второй источник — цветной акцент сцены: бирюзовый, зелёный, красный или янтарный, заливает пол
  или стену с одной стороны (`stimulants` — зелёный, `energyPistol`/`handgun` — синий + красный).
* Углы и дальний план уходят в почти чёрный (медианная яркость кадра ≈ 0,12 из 1, тёмных пикселей
  ≈ 6 %). Предмет — самое яркое пятно в кадре.

## 5. Палитра

* База: графит, тёмно-синий, чёрный, реже тёмно-зелёный.
* Акцент: **один** насыщенный цвет на карту (`stimulants` — зелёный, `energyCharge` — голубой,
  `flashbang` — красный, `sixShooterCartridge` — янтарный).
* Материал предмета: нейтральный серый, белый, бежевый или тёмный металл; светящиеся элементы
  (кнопки, ампулы, экраны, ячейки) — единственные источники насыщенного цвета на самом предмете.

## 6. Фон

* Простая тёмная геометрия корабля: панели, трубы, восьмиугольное окно или проём со светящимся
  стеклом, настенная лампа. Деталей мало, они низкоконтрастные.
* Пол/стол — плиты с парой трещин и мелким мусором, нарисованных «мазками», без отражений.
* Запрещено: боке, размытие глубины резкости, «мокрый» глянцевый пол, дымка с лучами, линзовые
  блики, фотореалистичная шероховатость, длинные коридоры с перспективой в точку схода.

## 7. Числовые ориентиры (по 100 старым артам предметов)

| Показатель | Медиана | 10–90 % |
|---|---|---|
| средняя яркость кадра | 0,12 | 0,08–0,19 |
| средняя насыщенность (HSL S) | 0,12 | 0,07–0,17 |
| «плотность деталей» (mean edge) | 0,34 | 0,21–0,50 |
| доля почти чёрных пикселей | 6 % | 4–9 % |

## 8. Эталоны, на которые надо смотреть

`medkit`, `handgun`, `energyPistol`, `stimulants`, `energyCharge`, `grenade`, `flashbang`,
`battleSuit`, `antiseptic`, `motionScanner`, `sixShooterCartridge`.

## 9. Рабочий промт (по нему нарисованы `bandages`, `alcohol`, `decoy`, `reconDrone`, `extendedMag`)

```text
Video game item card illustration, 512x256, 2:1, hand-painted concept art over a stylized
hard-surface 3D render: one large matte sci-fi prop in three-quarter view, centred, resting on the
metal floor plating or table of a dark derelict spaceship; camera 25-45 degrees above the surface,
the prop fills 50-80% of the frame and may be cropped by its edges; thin dark contour line along the
silhouette and part seams, shading in 2-4 flat tone steps instead of smooth gradients, matte metal /
plastic / cloth / glass, narrow bright highlight along the bevels; one strong key light from the
side or above with a painted oval pool of light on the surface beneath the prop, corners and far
background falling to near-black; exactly one saturated accent colour per card (teal, green, red or
amber) carried by glowing details - buttons, vials, screens, cells, lenses - while the prop itself
stays neutral grey, white, beige or dark metal; background only as plain dark ship geometry: flat
panels, pipes, an octagonal window or doorway glowing in the accent colour, a wall lamp, low
contrast, sparse painted scratches and debris, no reflections; muted dark palette, graphite and
blue-black shadows, the prop is the brightest thing in the frame; no photorealism, no bokeh, no
depth-of-field blur, no glossy wet floor, no volumetric light rays, no dust motes, no film grain, no
lens flare, no vignette, no frame, no text, no logos, no people, no hands.

The prop: <предмет + строки о стилизации>
```

Строки о стилизации предмета, без которых получается «слишком реалистично»:

* ткань/мягкие материалы — `simplified chunky folds ... painted as a stylized game asset with flat
  tone steps, not photographic fabric texture, no visible gauze mesh pattern`;
* стекло — `painted in broad flat tone blocks with a few painted edge highlights, no photographic
  refraction, no wet glossy highlights`;
* техника — `simplified chunky mechanical parts painted as a stylized game asset with flat tone
  steps, no photographic surface detail`;
* `NO text or typography anywhere` — кроме «Алкоголя»: на его этикетке намеренно напечатан
  крестик и строки `MEDICAL ALCOHOL` / `70% v/v` (согласованный владельцем вариант,
  `alcohol.jpg`). На остальных картах текста быть не должно.

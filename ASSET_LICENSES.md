# Реестр ассетов Pixel Forge Arena

Дата ревизии: 18 августа 2026 года.

## Что входит в игровую сборку

В текущем `dist/` используются CC0-текстуры материалов Lynocs, CC0-иконки
Kenney и музыкальный трек `Clash Defiant` по лицензии CC BY 4.0. Дополнительные
материалы, часть UI, визуальные эффекты, музыка кузницы и звуки генерируются
кодом проекта. Фоны созданы владельцем проекта в ChatGPT.

| Компонент | Реализация | Источник / права |
|---|---|---|
| Текстуры материалов | `src/render/generateMaterialTextures.ts` | оригинальный код проекта |
| Текстуры материалов Lynocs | `public/assets/material-sources/*.png` | Texture Pack by Lynocs, CC0 1.0 |
| UI-иконки Kenney | `public/assets/icons/kenney-game-icons/*.png` | Kenney Game Icons, CC0 1.0 |
| Дополнительные UI-иконки | `src/render/shopIcons.ts` | оригинальные векторные примитивы проекта |
| Фоны кузницы и боссов | `public/assets/backgrounds/*.webp` | созданы владельцем проекта в ChatGPT |
| Процедурный фон-фолбэк и VFX | Phaser Graphics в `src/render/` и `src/scenes/` | оригинальный код проекта |
| Музыка кузницы и главного экрана | `src/render/musicManager.ts` | синтезируется оригинальным алгоритмом проекта |
| Музыка боя | `public/assets/audio/clash-defiant.mp3` (65-секундный фрагмент исходной записи без перекодирования; полный источник хранится в `source-assets/audio/`) | «Clash Defiant» — Kevin MacLeod (incompetech.com), CC BY 4.0, ISRC USUAN1600003 |
| Звуковые эффекты | `src/render/gameAudio.ts` | синтезируются Web Audio API |

Атрибуция боевой музыки:

> Clash Defiant by Kevin MacLeod (incompetech.com). Licensed under Creative
> Commons: By Attribution 4.0 License — https://creativecommons.org/licenses/by/4.0/

Страница композиции: https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1600003

## Материалы карточки

`release-assets/source/*.svg` созданы вручную из оригинальных форм и палитры
проекта. PNG в `release-assets/` являются экспортами этих SVG. Скриншоты —
снимки самой игры.

## Не входит в релиз

Каталог `source-assets/` содержит рабочие референсы и не копируется Vite в
`dist/`, не попадает в `release/pixel-forge-arena-yandex.zip` и не должен
загружаться в Консоль Яндекс Игр.

# Credits / 致谢

Emberline's code, visuals and sound effects are all made in code. The one bundled audio file is the background music below (`assets/audio/`, embedded into `index.html` at build time).

烬线的代码、画面和音效全部由代码生成。随游戏分发的音频只有下面这首背景音乐（`assets/audio/`，打包时内嵌进 `index.html`）。

## Music / 音乐

| File | Use | Source | Notes |
| --- | --- | --- | --- |
| `bgm_orbit.mp3` | Title screen and matches / 封面与对局 | "A Quiet Orbit", AI-generated with Google Gemini's music tool (Lyria) from a prompt written for this game, 2026-12-11 | Instrumental. Use is subject to Google's Gemini terms; Google embeds an inaudible SynthID watermark in generated audio. Edited for the game: gentle compression, end fade removed, 6 s crossfade into a seamless 147 s loop, normalised to −18 LUFS, 128 kbps MP3 |

背景音乐《A Quiet Orbit》由 Google Gemini 的音乐生成工具（Lyria）按为本游戏写的提示词生成（AI 生成内容），纯器乐。使用受 Google Gemini 条款约束，生成的音频带不可听的 SynthID 水印。为游戏做了加工：轻度压缩、去掉结尾淡出、首尾 6 秒交叉淡化成 147 秒无缝循环、统一到 −18 LUFS、128 kbps MP3。

## Sound effects / 音效

Every sound effect (weapon fire, hull and shield hits, explosions) is synthesised live with the Web Audio API; the voices are defined in `src/ui/sound/voices.js`.

所有音效（武器开火、命中舰体与护盾、爆炸）都用 Web Audio 现场合成，音色定义在 `src/ui/sound/voices.js`。

## Numerical routines / 数学函数

The deterministic math routines in `src/sim/detmath.js` adapt algorithms from fdlibm.
`src/sim/detmath.js` 中的确定性数学函数移植自 fdlibm。

```
Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.

Developed at SunPro, a Sun Microsystems, Inc. business.
Permission to use, copy, modify, and distribute this
software is freely granted, provided that this notice
is preserved.
```

# Credits / 致谢

Emberline's code, visuals and most sound effects are made in code. The audio files below are bundled with the game (see `assets/audio/`, embedded into `index.html` at build time).

烬线的代码、画面和大部分音效都由代码生成。下面这些音频素材随游戏分发（`assets/audio/`，打包时内嵌进 `index.html`）。

## Music / 音乐

| File | Use | Source | License |
| --- | --- | --- | --- |
| `bgm_menu.mp3` | Title screen / 封面 | "Observing the Star" by **yd** — <https://opengameart.org/content/another-space-background-track> | CC0 1.0 |
| `bgm_battle.mp3` | Match / 对局 | "Starfield Clash – Folia Variations": La Folia ground bass (public domain); melody and arrangement written with AI assistance; performed with VSCO-2 Community Edition samples | Composition: public domain ground + original; samples CC0 1.0 |
| `bgm_finale.mp3` | Final battle / 终局决战 | "Final Reckoning – Dies Irae Motif": Gregorian chant *Dies irae* (public domain) as motif; development and arrangement written with AI assistance; performed with VSCO-2 Community Edition samples | Motif public domain + original; samples CC0 1.0 |

- VSCO-2 Community Edition by Versilian Studios — <https://github.com/sgossner/VSCO-2-CE> (CC0 1.0).
- Scores: `tools/audio/scores/`; renderer: bgm-sourcing `render_score.py`, seed 7.

## Sound effects / 音效

Rendered with **earshot** (MIT, Leonxlnx/earshot @7a7f7c5), whose realistic designs are re-synthesised from public-domain recordings. Output is free to use without attribution; the source recordings are listed for traceability.

用 earshot（MIT）渲染：它的写实设计从公有领域录音重合成，渲染结果可商用、不用署名；下面列出原始录音以便追溯。

| File | Use | earshot design / seed | Processing | Source recordings (all CC0 1.0) |
| --- | --- | --- | --- | --- |
| `sfx_cannon.wav` | Kinetic cannon fire / 动能炮开火 | `explosion/near`, seed 41 | 0.46 s, −3 semitones, low-pass 3 kHz | "Small Explosion" by lorenzgillner — <https://freesound.org/people/lorenzgillner/sounds/271979> |
| `sfx_explosion_large.wav` | Large / capital ship explosion / 大型、主力舰爆炸 | `explosion/far`, seed 1 | 1.23 s, low-pass 3.5 kHz | "Distant Explosion" by BBQGiraffe <https://freesound.org/people/BBQGiraffe/sounds/523224>; "Explosion far Away #1" by BigSoundBank <https://bigsoundbank.com/explosion-far-away-s1023.html>; "Huge Explosion - Thunder - Exploding" by dmstudio <https://freesound.org/people/dmstudio/sounds/320782>; "OverheadExplosion.wav" by noirenex <https://freesound.org/people/noirenex/sounds/159402> |
| `sfx_explosion_home.wav` | Flagship / home planet destroyed / 旗舰、母星毁灭 | `thunder/roll`, seed 1 | 3.6 s, low-pass 3 kHz | "Forest Thunder" by Electroviolence <https://freesound.org/people/Electroviolence/sounds/234536>; "Thunder" by Fission9 <https://freesound.org/people/Fission9/sounds/465314> |

All other sounds (missiles, beams, small explosions, warhead hits) are synthesised live with the Web Audio API in `src/ui/audio.js`.

其余音效（导弹、光束、小型爆炸、弹头命中）由 `src/ui/audio.js` 用 Web Audio 现场合成。

Sourcing notes: `sfx/SOURCING_LOG.md`.

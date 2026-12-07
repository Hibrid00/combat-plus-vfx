# Combat+ VFX

Effects for [Combat+ for Atlas VTT](https://github.com/dewwwwwws-stack) in Obsidian: Combat+'s rolls shown with Atlas' 3D dice, and sound for every spell and attack. Every time Combat+ casts something (an area, a Fire Bolt, an effect on a creature, an attack with an animation) a sound plays for the same element Combat+ picked for the animation.

> **Unofficial add-on.** It isn't made by Combat+'s author. It needs Combat+ installed and enabled, and it never changes Combat+: it listens for its casts and rolls and adds dice and sound. Disable it and Combat+ works exactly as before.

## What it does

- **Atlas' 3D dice for Combat+'s rolls:** Combat+ rolls attacks, damage and saves on its own and only shows the result on its card. Combat+ VFX throws the same rolls with Atlas' animated dice, with exactly the faces and totals Combat+ rolled: the attack d20, then the damage on a hit; for an area, the damage and each creature's save. They also go to Atlas' dice log.
- **Damage applied by itself:** an attack that beats the AC, or a saving-throw spell (full on a fail, half on a save), takes the HP off once the dice land, without pressing *Apply damage*. Player-rolled saves and Legendary Resistance are left for you.
- **Concentration:** each caster holds one concentration spell; casting another ends the first. When they take damage they roll a Constitution save with Atlas' dice (DC 10 or half the damage, up to 30). On a failed save or at 0 HP the spell comes off the map.
- **Lasting areas that keep hurting:** Moonbeam, Spirit Guardians, Cloudkill… stay on the map (also when cast from a statblock line, read from the spell's SRD note) and roll when they appear, when a creature enters them or the area is moved onto it, and at the start or end of a creature's turn inside, as the spell says. Once per creature per turn.
- **Sound chains:** build-up → launch → impact. The bow is drawn, the animation starts as the arrow is shot, and the hit plays when it lands. A Fire Bolt charges, flies and bursts; a Fireball charges and explodes; a sword swings and clangs. The build-up holds the animation back a little (at most 0.9 s, adjustable, or turn it off).
- **Elements, matched to Combat+'s animations:** fire, cold, lightning, thunder, acid, poison, necrotic, radiant, force, psychic, earth, water, wind and fog, nature and plants, darkness, explosions, healing, buffs and enchantments, shield, teleport, weapons (normal, heavy, light), unarmed hits and bows.
- **Every JB2A animation Combat+ downloads has a sound:** the plugin reads the JB2A file Combat+ picked (Fireball, Entangle, Darkness, Gust of Wind, Moonbeam, markers, runes…), then the spell's name (English or Spanish), then the effect's colour.
- **Free sound pack:** downloaded automatically the first time into a `Combat+ Sounds` folder in your vault (about 2 MB, CC BY / CC0, credits in `CREDITS.md`). Anything without a file is synthesised on the fly.
- **Your own sounds:** drop files into the folder named after the element and stage, e.g. `fire_buildup.mp3`, `fire_launch-1.ogg`, `fire_impact-2.wav`, `fire_loop.ogg`, or just `fire.mp3`. With `-1`, `-2`… a variant is picked at random. Your files are never overwritten.
- **Settings:** volume, build-up on/off, projectile flight time, and buttons to hear each element as an area, a projectile or a melee hit.

Interface in English and Spanish (follows Obsidian's language).

## Install (beta, with BRAT)

1. Install and enable **Combat+ for Atlas VTT**.
2. Install **BRAT** from Obsidian's community plugins.
3. BRAT → *Add beta plugin* → paste `https://github.com/Hibrid00/combat-plus-vfx`.
4. Enable **Combat+ VFX** in *Settings → Community plugins*. The sound pack downloads on its own.

Manual install: copy `main.js` and `manifest.json` from the latest release to `<your vault>/.obsidian/plugins/combat-plus-vfx/`.

## Notes

- Sounds play on the computer running Obsidian (the GM's), not on Atlas Online players' browsers.
- Templates drawn by hand with Atlas' ruler don't go through Combat+, so they have no sound.

## License

Code: MIT. Sounds: see [`sounds/CREDITS.md`](sounds/CREDITS.md).

---

### En español

Enseña las tiradas de Combat+ for Atlas VTT con los dados 3D de Atlas (ataque, daño y salvaciones, con los mismos resultados que sacó Combat+), aplica el daño solo, lleva la concentración (salvación de Constitución al recibir daño; si falla, el conjuro desaparece del mapa) y hace que las áreas que duran, como Rayo de luna, vuelvan a tirar al inicio o final del turno, al entrar en ellas o al mover el área. Además le pone sonido: cada conjuro, área o ataque con animación suena según su elemento (fuego, frío, rayo, agua, viento, plantas, oscuridad, explosiones, curación, arco, espada…; cada animación de JB2A tiene el suyo), con cadenas de preparación, lanzamiento e impacto. Descarga solo un pack de sonidos libres la primera vez, y puedes añadir los tuyos en la carpeta `Combat+ Sounds`. La interfaz sale en el idioma de Obsidian.
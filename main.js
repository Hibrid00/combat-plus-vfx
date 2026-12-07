/* Combat+ VFX — sound effects and Atlas' 3D dice for Combat+ for Atlas VTT (unofficial add-on).
 *
 * Every time Combat+ casts something (an area, a bolt, an effect on a creature, an attack with an animation) this
 * plays a sound for the same element Combat+ used for the animation: fire, cold, lightning, thunder, acid, poison,
 * necrotic, radiant, force, psychic, earth, healing, shield, teleport, weapons and bows.
 *
 * Sound files, in the sounds folder:
 *   <element>_buildup  before the animation (charging the spell, drawing the bow)
 *   <element>_launch   when the animation starts
 *   <element>_impact   when it lands (after the bolt's flight, or right away for an area)
 *   <element>_loop     a lasting effect
 *   <element>          one single sound
 * With -1, -2… one variant is picked at random. Anything missing is synthesised with Web Audio.
 * The free sound pack is downloaded from GitHub the first time (or from the settings).
 *
 * It never changes Combat+: it wraps its cast() method and puts it back when disabled. */
const { Plugin, PluginSettingTab, Setting, Notice, TFolder, TFile, requestUrl, normalizePath } = require("obsidian");

const REPO = "Hibrid00/combat-plus-vfx";
let LANG = "en";
function detectLang(pref) {
  if (pref === "en" || pref === "es") return pref;
  let l = "";
  try { l = window.localStorage.getItem("language") || ""; } catch (e) {}
  try { if (!l) l = document.documentElement.lang || ""; } catch (e) {}
  try { if (!l) l = require("obsidian").moment?.locale?.() || ""; } catch (e) {}
  try { if (!l) l = navigator.language || ""; } catch (e) {}
  return /^es/i.test(l) ? "es" : "en";
}
const L = (en, es) => (LANG === "es" ? es : en);

const ELEMENTS = ["fire", "cold", "lightning", "thunder", "acid", "poison", "necrotic", "radiant", "force", "psychic", "earth", "water", "wind", "nature", "darkness", "explosion", "healing", "buff", "shield", "teleport", "weapon", "heavy", "light", "unarmed", "arrow", "generic"];
const LABEL = {
  fire: ["Fire", "Fuego"], cold: ["Cold", "Frío"], lightning: ["Lightning", "Rayo"], thunder: ["Thunder", "Trueno"],
  acid: ["Acid", "Ácido"], poison: ["Poison", "Veneno"], necrotic: ["Necrotic", "Necrótico"], radiant: ["Radiant", "Radiante"],
  force: ["Force / arcane", "Fuerza / arcano"], psychic: ["Psychic", "Psíquico"], earth: ["Earth", "Tierra"],
  water: ["Water", "Agua"], wind: ["Wind / fog", "Viento / niebla"], nature: ["Nature / plants", "Naturaleza / plantas"],
  darkness: ["Darkness / shadow", "Oscuridad / sombra"], explosion: ["Explosion", "Explosión"], buff: ["Buff / enchantment", "Mejora / encantamiento"],
  healing: ["Healing", "Curación"], shield: ["Shield / protection", "Escudo / protección"], teleport: ["Teleport", "Teletransporte"],
  weapon: ["Weapon", "Arma"], heavy: ["Heavy weapon", "Arma pesada"], light: ["Light weapon", "Arma ligera"], unarmed: ["Unarmed / slam", "Sin armas / golpe"],
  arrow: ["Bow / projectile", "Arco / proyectil"], generic: ["Generic", "Genérico"],
};
const label = (k) => L(LABEL[k][0], LABEL[k][1]);
const FALLBACK = { heavy: "weapon", light: "weapon", unarmed: "heavy", acid: "poison", poison: "acid", thunder: "lightning", explosion: "fire", darkness: "necrotic", buff: "healing", water: "acid", nature: "earth" };
const DEFAULTS = { language: "auto", enabled: true, volume: 0.7, folder: "Combat+ Sounds", synth: true, impactDelay: 450, buildup: true, maxBuildup: 900, autoDownload: true, packVersion: "", dice3d: true, diceGap: 900, autoDamage: true, concentration: true, lastingRolls: true, conc: {} };
const AUDIO_EXT = /\.(mp3|ogg|opus|wav|m4a|webm|flac)$/i;

/* ── an effect's element: the JB2A file Combat+ picked, then its name, then its colour ── */
// JB2A animations named after a spell or a thing, matched on the file path first.
const JB2A = [
  [/Arms_?Of_?Hadar|\/Darkness\/|Black_?Tentacles|BlackHole|Annihilation|\/Bats/i, "darkness"],
  [/Entangle|\/Web\/|\/Nature\/|PlantGrowth|VineNature|SwirlingLeaves/i, "nature"],
  [/Gust_?Of_?Wind|Wind_?Wall|Whirlwind|\/Wind\/|Fog_?Cloud|\/Fog\/|\/Smoke\/|Feathers/i, "wind"],
  [/Grease|\/Liquid\/|Water/i, "water"],
  [/Ray_?Of_?Frost|Sleet_?Storm|Cone_?Of_?Cold|Snowflake/i, "cold"],
  [/Sacred_?Flame|Moonbeam/i, "radiant"],
  [/Flaming_?Sphere|\/Lava\//i, "fire"],
  [/Fireworks|\/Explosion\/|Shrapnel|Muzzle_?Flash|FractureFlask/i, "explosion"],
  [/Disintegrate|Wall_?Of_?Force|Arcane_?Hand/i, "force"],
  [/Antilife|Abjuration/i, "shield"],
  [/Toll_?The_?Dead|Necromancy/i, "necrotic"],
  [/Unarmed|AttackFist/i, "unarmed"],
  [/Sneak_?Attack|Cloud_?Of_?Daggers|Bite|Claw|Pincer/i, "light"],
  [/\/Portals\//i, "teleport"],
  [/Asteroid/i, "earth"],
  [/DizzyStars|Horror|Fear/i, "psychic"],
  [/Bless|Bardic|Hunters_?Mark|Detect_?Magic|\/Sleep\/|Dancing_?Lights|Fireflies|Butterflies|Fairies|Music|Twinkling|MarkerHeart/i, "buff"],
];
// JB2A families with no element of their own: markers, runes, token rings, UI.
const JB2A_FAMILY = /Generic\/(Marker|Magic_Signs|Conditions|Particles|Token_Stage|Token_Border|On_Token|UI|Eyes|Zoning|Item|Twinkling_Stars|Celestial_Bodies)\/|TMFX\//i;
const BY_TEXT = [
  [/heal|cure|regenerat|restoration|raise.?dead|resurrect|spare.?the.?dying|aura.?of.?life|reincarnat|curaci|aliento|second.?wind|lay.?on|goodberry|revivify|cura /i, "healing"],
  [/misty.?step|teleport|banish|plane.?shift|\bgate\b|word.?of.?recall|ethereal|dimension.?door|thunder.?step|blink|paso.?brumoso|teletransport/i, "teleport"],
  [/shield|abjuration|mage.?armor|sanctuary|protection|antilife|escudo|armadura.?de.?mago|santuario/i, "shield"],
  [/lightning|shocking|witch.?bolt|call.?lightning|chain.?light|\brayos?\b|rel[aá]mpago|el[eé]ctric/i, "lightning"],
  [/thunder|shatter|storm.?of.?vengeance|outpulse|trueno|onda.?atronadora|atronador/i, "thunder"],
  [/sacred.?flame|moonbeam|sunburst|daylight|shining.?smite|llama.?sagrada|rayo.?de.?luna/i, "radiant"],
  [/explosi|fireworks|bomb|shrapnel|detonat|petard/i, "explosion"],
  [/fire(?!fl|wo)|flam|searing|heat.?metal|incendiar|dragon.?s.?breath|burn|scorch|inferno|hellish|meteor|fuego|llama|ardiente/i, "fire"],
  [/\bice\b|ice_|icy|cold|frost|snow|sleet|freez|chill|hielo|fr[ií]o|escarcha|aguanieve/i, "cold"],
  [/acid|vitriol|[aá]cido/i, "acid"],
  [/poison|toxic|cloudkill|contagion|sickness|venom|stinking|veneno|t[oó]xic/i, "poison"],
  [/darkness|hadar|tentacle|hunger|shadow|oscuridad|sombra|tent[aá]culo/i, "darkness"],
  [/necro|skull|\bharm\b|undead|speak.?with.?dead|power.?word.?kill|blight|chill.?touch|inflict|death|vampir|necr[oó]tic|drain|toll.?the.?dead/i, "necrotic"],
  [/radiant|sacred|guiding|holy|divine|sunbeam|dawn|spirit.?guardian|radiante|sagrad/i, "radiant"],
  [/psychic|horror|mind|phantasmal|weird|befuddle|mockery|laughter|confusion|stun|dominate|hold.?(person|monster)|suggestion|compulsion|modify.?memory|enthrall|calm.?emotions|\bcommand\b|\bgeas\b|dissonant|fear|ps[ií]quic|miedo/i, "psychic"],
  [/water|wave|tidal|tsunami|splash|grease|agua|\bola\b|maremoto|grasa/i, "water"],
  [/gust|wind|whirlwind|tornado|fog|mist\b|viento|r[aá]faga|torbellino|niebla/i, "wind"],
  [/entangle|insect|barkskin|shillelagh|druidcraft|\bvines?\b|plant|thorn|spike.?growth|briar|\bweb\b|enredar|enredadera|planta|espina|telara[nñ]a/i, "nature"],
  [/ground.?crack|earth|stone|rock|tierra|piedra|roca/i, "earth"],
  [/arrow|weapon_attacks\/ranged|javelin|sling|dart|crossbow|bow\b|flecha|jabalina|virote|ballesta|arco/i, "arrow"],
  [/unarmed|punch|fist|slam|kick|pu[nñ]etazo|patada|sin.?armas|embest/i, "unarmed"],
  [/great.?sword|great.?axe|maul|halberd|glaive|\bpike|war.?hammer|heavy|mandoble|gran.?hacha|alabarda|martillo/i, "heavy"],
  [/dagger|short.?sword|rapier|scimitar|claw|\bbite|knife|daga|espada.?corta|estoque|cimitarra|garra|mordisco|cuchillo/i, "light"],
  [/slash|sword|axe|melee|club|mace|hammer|espada|hacha|maza|weapon_attacks/i, "weapon"],
  [/bless|dancing.?lights|\baid\b|heroism|enhance.?ability|enlarge|longstrider|\bjump\b|\bfly\b|levitat|feather.?fall|invisib|\bblur\b|mirror.?image|resistance|true.?strike|magic.?weapon|beacon.?of.?hope|warding|freedom.?of|darkvision|\bbane\b|bardic|inspiration|hunter.?s.?mark|\bhex\b|detect|sleep|faerie|guidance|haste|\bslow\b|charm|enchant|bendici|perdici|inspiraci|marca.?del.?cazador|maleficio|detectar|dormir|sue[nñ]o|encant|celeridad|lentitud/i, "buff"],
  [/force|magic.?missile|disintegrat|chromatic|prismatic|colou?r.?spray|counterspell|dispel|antimagic|telekinesis|reverse.?gravity|sorcerous.?burst|starry.?wisp|eldritch|arcane|energy|misil|fuerza/i, "force"],
];
function hueOf(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ""));
  if (!m) return null;
  const n = parseInt(m[1], 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.08) return { h: 0, s: 0, l: (mx + mn) / 2 };
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return { h, s: d / (1 - Math.abs(mx + mn - 1) || 1), l: (mx + mn) / 2 };
}
function elementOf(e) {
  if (e.look && ELEMENTS.includes(e.look)) return e.look;
  const file = String(e.file ?? "").replace(/\\/g, "/"), name = String(e.name ?? "");
  for (const [re, el] of BY_TEXT) if (re.test(name) && /arrow|heavy|light|unarmed|weapon|healing|teleport|shield/.test(el)) return el;
  for (const [re, el] of JB2A) if (re.test(file)) return el;
  for (const [re, el] of BY_TEXT) if (re.test(file)) return el;
  if (JB2A_FAMILY.test(file)) return "buff";
  for (const [re, el] of BY_TEXT) if (re.test(name)) return el;
  const c = hueOf(e.colour);
  if (c && c.s > 0.15) {
    if (c.h < 45 || c.h >= 340) return "fire";
    if (c.h < 65) return "radiant";
    if (c.h < 150) return "healing";
    if (c.h < 215) return "cold";
    if (c.h < 250) return "lightning";
    return c.l < 0.35 ? "necrotic" : "psychic";
  }
  return "generic";
}

/* ── Web Audio synthesis (when there's no file) ── */
class Synth {
  constructor() { this.ctx = null; this.noiseBuf = null; }
  get() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (this.ctx.state === "suspended") void this.ctx.resume();
    if (!this.noiseBuf) {
      const len = this.ctx.sampleRate * 3, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    }
    return this.ctx;
  }
  close() { try { void this.ctx?.close(); } catch {} this.ctx = null; this.noiseBuf = null; }
  out(vol) {
    const c = this.get(), g = c.createGain(), comp = c.createDynamicsCompressor();
    g.gain.value = vol; comp.threshold.value = -10; comp.ratio.value = 6;
    g.connect(comp); comp.connect(c.destination);
    return g;
  }
  noise(dest, t0, dur, { type = "lowpass", f0 = 1000, f1 = f0, q = 0.7, a = 0.01, peak = 1, rel = dur } = {}) {
    const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20, f0), t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(a + 0.02, rel));
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t0, Math.random() * 2); s.stop(t0 + dur + 0.1);
  }
  tone(dest, t0, dur, { type = "sine", f0 = 440, f1 = f0, a = 0.01, peak = 0.5, detune = 0 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.detune.value = detune;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  whoosh(d, t, len = 0.35, lo = 300, hi = 2200, peak = 0.6) { this.noise(d, t, len, { type: "bandpass", f0: lo, f1: hi, q: 1.2, a: len * 0.6, peak, rel: len }); }
  boom(d, t, size = 1) {
    this.noise(d, t, 1.6 * size, { type: "lowpass", f0: 900, f1: 80, q: 0.8, a: 0.01, peak: 1, rel: 1.5 * size });
    this.tone(d, t, 0.8 * size, { f0: 90, f1: 35, peak: 0.9 });
  }
  /** Only the missing part: stage "launch" (a whoosh) or "impact" (the element's hit). */
  stage(el, stage, vol, at, big) {
    const c = this.get(), d = this.out(vol), t = c.currentTime + 0.02 + Math.max(0, at);
    if (stage === "launch") { this.whoosh(d, t, 0.4, 400, el === "arrow" ? 3000 : 1800, 0.45); return; }
    const s = big ? 1.2 : 0.7;
    switch (el) {
      case "fire":
        this.whoosh(d, t, 0.25, 200, 1200, 0.5);
        this.boom(d, t + 0.05, s);
        for (let i = 0; i < 14; i++) this.noise(d, t + 0.15 + Math.random() * 1.2 * s, 0.04, { type: "highpass", f0: 2500, q: 0.5, a: 0.002, peak: 0.25 * Math.random() + 0.05, rel: 0.04 });
        this.noise(d, t + 0.1, 1.4 * s, { type: "bandpass", f0: 700, f1: 300, q: 0.6, a: 0.3, peak: 0.35, rel: 1.4 * s });
        break;
      case "cold":
        this.noise(d, t, 0.9 * s, { type: "highpass", f0: 4000, f1: 7000, q: 0.5, a: 0.02, peak: 0.35, rel: 0.9 * s });
        [1760, 2349, 2637, 3136, 3520].forEach((f, i) => this.tone(d, t + i * 0.06, 1.2 * s, { f0: f * (1 + (Math.random() - 0.5) * 0.01), peak: 0.12, a: 0.005 }));
        this.noise(d, t + 0.02, 0.12, { type: "bandpass", f0: 3000, q: 3, a: 0.002, peak: 0.6, rel: 0.12 });
        break;
      case "lightning":
        this.noise(d, t, 0.12, { type: "highpass", f0: 1500, q: 0.5, a: 0.002, peak: 1, rel: 0.12 });
        this.tone(d, t, 0.5, { type: "sawtooth", f0: 120, f1: 60, peak: 0.25 });
        this.tone(d, t, 0.5, { type: "square", f0: 3000, f1: 400, peak: 0.08 });
        this.noise(d, t + 0.15, 1.8 * s, { type: "lowpass", f0: 500, f1: 60, q: 0.7, a: 0.15, peak: 0.7, rel: 1.8 * s });
        break;
      case "thunder":
        this.noise(d, t, 0.06, { type: "lowpass", f0: 3000, q: 0.7, a: 0.002, peak: 1, rel: 0.06 });
        this.boom(d, t, s * 1.3);
        this.noise(d, t + 0.1, 2 * s, { type: "lowpass", f0: 300, f1: 50, q: 1, a: 0.2, peak: 0.6, rel: 2 * s });
        break;
      case "water":
        this.noise(d, t, 0.6 * s, { type: "lowpass", f0: 1800, f1: 300, q: 1, a: 0.01, peak: 0.6, rel: 0.6 * s });
        for (let i = 0; i < 8; i++) { const f = 150 + Math.random() * 300; this.tone(d, t + 0.05 + Math.random() * 0.7 * s, 0.12, { f0: f, f1: f * 2.5, peak: 0.18 }); }
        break;
      case "wind":
        this.whoosh(d, t, 1.2 * s, 200, 1400, 0.5);
        this.noise(d, t + 0.2, 1.4 * s, { type: "bandpass", f0: 600, f1: 250, q: 2, a: 0.4, peak: 0.3, rel: 1.4 * s });
        break;
      case "nature":
        for (let i = 0; i < 18; i++) this.noise(d, t + Math.random() * 0.9 * s, 0.06, { type: "bandpass", f0: 1500 + Math.random() * 3000, q: 1.5, a: 0.003, peak: 0.25, rel: 0.06 });
        this.tone(d, t, 0.6, { f0: 110, f1: 70, peak: 0.25 });
        break;
      case "explosion":
        this.boom(d, t, s * 1.4);
        this.noise(d, t, 0.3, { type: "highpass", f0: 1500, q: 0.5, a: 0.003, peak: 0.6, rel: 0.3 });
        break;
      case "buff":
        [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => this.tone(d, t + i * 0.07, 0.9, { f0: f, a: 0.01, peak: 0.12 }));
        this.noise(d, t, 0.9, { type: "highpass", f0: 6000, q: 0.5, a: 0.3, peak: 0.08, rel: 0.9 });
        break;
      case "unarmed":
        this.noise(d, t, 0.15, { type: "lowpass", f0: 600, f1: 120, q: 1, a: 0.003, peak: 0.8, rel: 0.15 });
        this.tone(d, t, 0.2, { f0: 120, f1: 60, peak: 0.5 });
        break;
      case "acid": case "poison":
        this.noise(d, t, 1 * s, { type: "bandpass", f0: 1200, f1: 600, q: 0.8, a: 0.05, peak: 0.3, rel: 1 * s });
        for (let i = 0; i < 12; i++) { const f = 250 + Math.random() * 500; this.tone(d, t + Math.random() * 0.9 * s, 0.09, { f0: f, f1: f * 2.2, peak: 0.22 }); }
        break;
      case "necrotic": case "darkness":
        [55, 58.3, 82.4].forEach((f) => this.tone(d, t, 1.6 * s, { type: "sawtooth", f0: f, f1: f * 0.9, a: 0.25, peak: 0.12 }));
        this.noise(d, t, 1.4 * s, { type: "bandpass", f0: 400, f1: 1500, q: 2, a: 0.9, peak: 0.3, rel: 1.4 * s });
        break;
      case "radiant":
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => { this.tone(d, t + i * 0.03, 1.6 * s, { f0: f, a: 0.25, peak: 0.13 }); this.tone(d, t + i * 0.03, 1.6 * s, { f0: f * 2, a: 0.3, peak: 0.04 }); });
        this.noise(d, t, 0.8, { type: "highpass", f0: 6000, q: 0.5, a: 0.3, peak: 0.12, rel: 0.8 });
        break;
      case "force": case "shield": case "teleport":
        this.tone(d, t, 0.5, { type: "triangle", f0: 900, f1: 180, peak: 0.4 });
        this.tone(d, t, 0.6, { f0: 1800, f1: 600, peak: 0.12 });
        this.noise(d, t, 0.3, { type: "bandpass", f0: 800, f1: 300, q: 1.5, a: 0.01, peak: 0.5, rel: 0.3 });
        if (big) this.boom(d, t + 0.05, 0.6);
        break;
      case "psychic": {
        const o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), g = c.createGain();
        o.frequency.value = 330; m.frequency.value = 7; mg.gain.value = 60;
        m.connect(mg); mg.connect(o.frequency); o.connect(g); g.connect(d);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3 * s);
        o.start(t); m.start(t); o.stop(t + 1.4 * s); m.stop(t + 1.4 * s);
        this.tone(d, t, 1.2 * s, { f0: 660, f1: 440, a: 0.3, peak: 0.08, detune: 20 });
        break;
      }
      case "earth":
        this.boom(d, t, s);
        for (let i = 0; i < 10; i++) this.noise(d, t + 0.1 + Math.random() * 0.8, 0.07, { type: "bandpass", f0: 300 + Math.random() * 600, q: 2, a: 0.003, peak: 0.35, rel: 0.07 });
        break;
      case "healing":
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { this.tone(d, t + i * 0.11, 1.1, { f0: f, a: 0.01, peak: 0.16 }); this.tone(d, t + i * 0.11, 0.8, { f0: f * 3, a: 0.01, peak: 0.03 }); });
        this.noise(d, t, 1.2, { type: "highpass", f0: 5000, q: 0.5, a: 0.4, peak: 0.08, rel: 1.2 });
        break;
      case "weapon": case "heavy": case "light":
        this.noise(d, t, 0.12, { type: "lowpass", f0: 1200, f1: 200, q: 1, a: 0.003, peak: 0.6, rel: 0.12 });
        break;
      case "arrow":
        this.noise(d, t, 0.1, { type: "lowpass", f0: 900, f1: 150, q: 1.2, a: 0.003, peak: 0.7, rel: 0.1 });
        this.tone(d, t, 0.15, { f0: 180, f1: 90, peak: 0.4 });
        break;
      default:
        this.whoosh(d, t, 0.4, 300, 1600, 0.5);
        if (big) this.boom(d, t + 0.2, 0.6);
    }
  }
}


/* ── Atlas' 3D dice for Combat+'s rolls ──
 * Combat+ rolls its dice itself and shows only the result on its card. While Combat+ rolls, the random numbers it
 * draws are recorded; then the same rolls are shown with Atlas' animated dice, which give the same faces and totals. */
const DICE_RE = /(\d+)d(\d+)/g;
function diceTermsOf(text) {
  const out = [];
  for (const m of String(text ?? "").matchAll(DICE_RE)) out.push({ count: Number(m[1]), sides: Number(m[2]) });
  return out;
}
const lastNumbers = (text) => (String(text ?? "").split(":").pop().match(/-?\d+/g) ?? []).map(Number);
const signed = (n) => (n ? (n > 0 ? `+${n}` : `${n}`) : "");
class DiceMirror {
  constructor(plugin) { this.plugin = plugin; this.rec = null; this.origRV = null; }
  /** Records Combat+'s random numbers (it draws them one at a time with crypto.getRandomValues). */
  start() {
    const c = window.crypto;
    if (!c?.getRandomValues) return null;
    const rec = [];
    if (!this.origRV) {
      const orig = c.getRandomValues;
      this.origRV = orig;
      const self = this;
      c.getRandomValues = function (a) {
        const r = orig.call(c, a);
        if (self.rec && a instanceof Uint32Array && a.length === 1) self.rec.push(a[0] / 2 ** 32);
        return r;
      };
    }
    this.rec = rec;
    return rec;
  }
  stop() {
    this.rec = null;
    if (this.origRV) { try { window.crypto.getRandomValues = this.origRV; delete window.crypto.getRandomValues; } catch (e) {} this.origRV = null; }
  }
  /** The rolls of one Combat+ card, in the order Combat+ made them, as Atlas rolls with forced faces. */
  plan(card, floats) {
    const roll = card?.roll, spec = card?.spec;
    if (!roll?.rows) return [];
    let i = 0, ok = true;
    const take = (count, sides) => {
      const faces = [];
      for (let k = 0; k < count; k++) {
        const f = floats[i++];
        if (f === undefined) { ok = false; faces.push(Math.ceil(sides / 2)); continue; }
        faces.push(Math.min(sides, Math.floor(f * sides) + 1));
      }
      return faces;
    };
    const plainText = String(roll.damageText ?? "").split(":")[0];
    const terms = diceTermsOf(plainText);
    const hurtTerms = spec?.hurt && terms.length ? [{ count: terms[0].count, sides: Number(/d(\d+)/.exec(spec.hurt.dice ?? "")?.[1] ?? 12) }, ...terms.slice(1)] : null;
    const out = [];
    const dmgRoll = (ts, faces, total, label, who) => {
      if (!ts.length) return null;
      const sum = faces.reduce((a, b) => a + b, 0);
      const flat = typeof total === "number" ? total - sum : 0;
      return { formula: ts.map((t) => `${t.n}d${t.sides}`).join("+") + signed(flat), faces, label, who };
    };
    const name = card.name ?? "Combat+";
    if (spec?.kind === "attack") {
      for (const r of roll.rows) {
        if (!Array.isArray(r.d20)) continue;
        const d = take(r.d20.length, 20);
        if (d.join() !== r.d20.join()) ok = false;
        const edge = r.d20.length > 1 ? (r.kept === Math.max(...r.d20) && card.edge !== "disadvantage" ? "kh1" : "kl1") : "";
        out.push({ formula: `${r.d20.length}d20${edge}${signed(r.bonus ?? 0)}`, faces: r.d20, label: `${name} → ${r.name}`, who: card.by, attack: true });
        const crit = r.outcome === "crit";
        const ts = (hurtTerms && r.hurt ? hurtTerms : terms).map((t) => ({ n: t.count * (crit ? 2 : 1), sides: t.sides }));
        const faces = ts.flatMap((t) => take(t.n, t.sides));
        const hits = r.outcome === "crit" || r.outcome === "hit" || r.outcome === "unknown";
        if (hits && ok) { const x = dmgRoll(ts, faces, r.rolled, `${name} · ${L("damage", "daño")} → ${r.name}${crit ? " (crit)" : ""}`, card.by); if (x) out.push(x); }
      }
      return out;
    }
    if (spec?.kind === "save") {
      const ts = terms.map((t) => ({ n: t.count, sides: t.sides }));
      const faces = ts.flatMap((t) => take(t.n, t.sides));
      if (hurtTerms) hurtTerms.forEach((t) => take(t.count, t.sides));
      const totals = lastNumbers(roll.damageText);
      const total = String(roll.damageText ?? "").includes(":") ? totals.reduce((a, b) => a + b, 0) : undefined;
      const dmg = dmgRoll(ts, faces, total, `${name} · ${L("damage", "daño")}`, card.by);
      if (dmg) out.push(dmg);
      for (const r of roll.rows) {
        if (!Array.isArray(r.d20)) continue;
        const d = take(r.d20.length, 20);
        if (d.join() !== r.d20.join()) ok = false;
        const edge = r.d20.length > 1 ? (r.kept === Math.max(...r.d20) ? "kh1" : "kl1") : "";
        out.push({ formula: `${r.d20.length}d20${edge}${signed(r.bonus ?? 0)}`, faces: r.d20, label: `${r.name} · ${L("save", "salvación")} (${name})`, who: r.id });
      }
      return ok ? out : out.filter((x) => x.faces === undefined || /d20/.test(x.formula));
    }
    // healing and plain damage: one roll, the total after the colon
    const ts = terms.slice(0, spec?.kind === "heal" ? 1 : terms.length).map((t) => ({ n: t.count, sides: t.sides }));
    const faces = ts.flatMap((t) => take(t.n, t.sides));
    const nums = lastNumbers(roll.damageText);
    const total = spec?.kind === "heal" ? nums.at(-1) : nums.reduce((a, b) => a + b, 0);
    const x = dmgRoll(ts, faces, total, `${name} · ${spec?.kind === "heal" ? L("healing", "curación") : L("damage", "daño")}`, card.by);
    return ok && x ? [x] : [];
  }
  /** Shows the planned rolls with Atlas' dice, one after another. */
  show(tab, rolls) {
    const tool = (() => { try { return tab?.view?.serviceManager?.getToolController?.()?.getDiceTool?.(); } catch (e) { return null; } })();
    if (!tool?.rollDice || !tool.inputs) return;
    const gap = Math.max(0, Number(this.plugin.settings.diceGap ?? 900));
    rolls.forEach((r, n) => window.setTimeout(() => this.one(tab, tool, r), n * gap));
  }
  one(tab, tool, r) {
    const queue = [];
    // faces → the random numbers that give them (Atlas: floor(random × sides) + 1)
    for (const t of r.formula.matchAll(DICE_RE)) {
      const sides = Number(t[2]), count = Number(t[1]);
      for (let k = 0; k < count; k++) queue.push(sides);
    }
    let fi = 0;
    const nums = queue.map((sides) => { const f = r.faces[fi++] ?? Math.ceil(sides / 2); return (f - 0.5) / sides; });
    const tok = r.who ? tab.store?.getState?.()?.objects?.tokens?.[r.who] : null;
    const src = { type: "statblock", cpvfx: true, acc: true, tokenId: r.who, statblockPath: tok?.statblockPath, tokenName: tok?.name, tokenImagePath: tok?.imagePath, abilityName: r.label };
    const orig = tool.inputs.random;
    tool.inputs.random = () => (nums.length ? nums.shift() : Math.random());
    try {
      let res = tool.rollDice(r.formula, src);
      if (!res && /k[hl]1/.test(r.formula)) {
        // no keep-highest in this Atlas: roll the kept die alone
        nums.length = 0;
        const kept = r.formula.includes("kh1") ? Math.max(...r.faces) : Math.min(...r.faces);
        nums.push((kept - 0.5) / 20);
        res = tool.rollDice(r.formula.replace(/^\d+d20k[hl]1/, "1d20"), src);
      }
    } catch (e) { console.warn("Combat+ VFX: couldn't show the dice", e); }
    finally { tool.inputs.random = orig; }
  }
}

/* ── Concentration and lasting areas ──
 * Combat+ leaves lasting spells on the map but never rolls them again and knows nothing of concentration.
 * This keeps, per caster, the concentration spell they hold (a new one drops the old), rolls a Constitution save
 * when they take damage (DC 10 or half the damage, up to 30; 0 HP drops it outright) and takes the spell off the
 * map when it's lost. A lasting area with a roll (Moonbeam, Spirit Guardians, Cloudkill…) rolls when it appears,
 * when a creature enters it or the area is moved onto it, and at the start or end of a creature's turn in it, as
 * the spell's text says. Once per creature per turn. */
const CONC_NAMES = new Set(["bless", "bane", "hold person", "hold monster", "moonbeam", "spirit guardians", "cloudkill", "hunger of hadar", "spike growth", "sleet storm", "stinking cloud", "web", "entangle", "evard's black tentacles", "black tentacles", "flaming sphere", "call lightning", "wall of fire", "silence", "darkness", "fog cloud", "faerie fire", "hex", "hunter's mark", "heat metal", "insect plague", "incendiary cloud", "storm sphere", "sickening radiance", "fly", "haste", "slow", "hypnotic pattern", "fear", "confusion", "banishment", "polymorph", "invisibility", "greater invisibility", "shield of faith", "spiritual weapon", "concentration"]);
const STARTS = /\b(?:starts?|begins?) (?:its|their|your) turn\b/i;
const ENDS = /\bends? (?:its|their|your) turn\b/i;
const ENTERS = /\benters?\b|\bmoves? into\b|\bmoves? (?:the|that|its) [\w ]{0,20}into\b|\bfirst time on a turn\b/i;

class Concentration {
  constructor(plugin) {
    this.p = plugin;
    this.on = new Map();        // caster token → { map, name, ids: [effect ids], at }
    this.hp = new Map();        // map|token → hp seen last
    this.turn = new Map();      // map → { round, order, token, key }
    this.once = new Set();      // effect|token|turn key: rolled this turn already
    this.inside = new Map();    // effect id → Set of tokens inside (settled)
    this.pending = new Map();   // effect id → { sig, n }: what's inside now, waiting to settle
    this.rules = new Map();     // spell name → { conc, start, end, enter }
    this.busy = new Set();      // casters rolling a concentration save right now
    for (const [k, v] of Object.entries(plugin.settings.conc ?? {})) this.on.set(k, v);
  }
  cp() { return this.p.app.plugins?.plugins?.["atlas-spell-effects"]; }
  tabOf(cp, map) { try { return cp.atlasTabs().find((x) => cp.mapOf(x) === map) ?? null; } catch (e) { return null; } }
  persist() { this.p.settings.conc = Object.fromEntries(this.on); void this.p.save(); }
  note(text) { new Notice(`Combat+ VFX: ${text}`, 7000); }

  /* what a spell does, from its SRD note (Combat+ SRD or any note named like it) or its name */
  ruleOf(name) {
    const raw = String(name ?? "").trim();
    const key = raw.replace(/\s*\([^)]*\)\s*$/, "").replace(/[’`]/g, "'").toLowerCase();
    if (this.rules.has(key)) return this.rules.get(key);
    const r = { conc: /concentra(?:ci[oó]n|tion)/i.test(raw) || CONC_NAMES.has(key), start: false, end: false, enter: false, known: false };
    const app = this.p.app;
    const f = app.vault.getMarkdownFiles().find((x) => x.basename.replace(/[’`]/g, "'").toLowerCase() === key && /spell|conjuro|srd/i.test(x.path))
      ?? app.vault.getMarkdownFiles().find((x) => x.basename.replace(/[’`]/g, "'").toLowerCase() === key);
    if (f) {
      const fm = app.metadataCache.getFileCache(f)?.frontmatter ?? {};
      if (fm.concentration === true || /concentra/i.test(String(fm.duration ?? fm.duracion ?? fm["duración"] ?? ""))) r.conc = true;
      r.file = f.path;
    }
    this.rules.set(key, r);
    if (f) void app.vault.cachedRead(f).then((text) => {
      const body = text.replace(/^---[\s\S]*?---/, "");
      r.start = STARTS.test(body); r.end = ENDS.test(body); r.enter = ENTERS.test(body); r.known = true;
      if (/\*\*Duration:\*\*\s*Concentration|Duraci[oó]n:?\**\s*Concentraci/i.test(body)) r.conc = true;
    }).catch(() => {});
    return r;
  }
  /** when the text gave nothing: the 2024 wording most lasting damage areas share (enters, ends its turn there) */
  triggers(name) {
    const r = this.ruleOf(name);
    return r.known && (r.start || r.end || r.enter) ? r : { start: false, end: true, enter: true };
  }

  /** Before Combat+ takes it: a concentration area cast from a statblock line (no duration there, so Combat+ thinks
   * it's instant) stays on the map as a lasting spell. Its first roll then comes from onCast. */
  prepare(e) {
    if (!e || e.lasting || e.on || e.bolt || e.outline || e.shape === "wall" || !(e.size > 0) || String(e.id).startsWith("preview")) return;
    if (!this.p.settings.lastingRolls && !this.p.settings.concentration) return;
    if (!(e.rollBy ?? e.caster) || !this.ruleOf(e.name).conc) return;
    e.lasting = true;
  }
  /* ── a spell was cast (Combat+'s cast(), after it ran) ── */
  onCast(e) {
    const cp = this.cp();
    if (!cp || !e || e.id === "preview" || String(e.id).startsWith("preview")) return;
    const by = e.rollBy ?? e.caster;
    if (this.p.settings.concentration && by && e.lasting && this.ruleOf(e.name).conc) this.hold(by, e.map, e.name, e.id);
    if (this.p.settings.lastingRolls && e.lasting && e.roll && !e.on && !e.bolt && e.shape !== "wall") {
      // when it appears: everyone in it rolls now (Combat+ only rolls instant areas)
      window.setTimeout(() => {
        const t = this.tabOf(cp, e.map);
        if (!t || !cp.effects?.some((x) => x.id === e.id)) return;
        const ids = this.insideNow(cp, t, e);
        this.inside.set(e.id, new Set(ids));
        this.roll(cp, t, e, ids, L("appears", "aparece"));
      }, 700);
    }
  }
  /** a targeted spell (Hold Person on one creature) rolled: it's held too, with no area of its own */
  onRoll(t, name, by) {
    const cp = this.cp();
    if (!cp || !by || !this.p.settings.concentration || !this.ruleOf(name).conc) return;
    let map; try { map = cp.mapOf(t); } catch (e) { return; }
    this.hold(by, map, name, null);
  }
  hold(by, map, name, effectId) {
    const had = this.on.get(by);
    const same = had && had.name === name && had.map === map && Date.now() - had.at < 4000;
    if (same) { if (effectId && !had.ids.includes(effectId)) had.ids.push(effectId); this.persist(); return; }
    if (had) this.drop(by, L(`casts ${name}`, `lanza ${name}`));
    this.on.set(by, { map, name, ids: effectId ? [effectId] : [], at: Date.now() });
    this.hp.delete(`${map}|${by}`);
    const cp = this.cp(), t = cp && this.tabOf(cp, map);
    const who = t ? this.nameOf(t, by) : "";
    this.note(L(`${who} is concentrating on ${name}.`, `${who} se concentra en ${name}.`));
    this.persist();
  }
  /** concentration lost: the spell's effects come off the map */
  drop(by, why) {
    const had = this.on.get(by);
    if (!had) return;
    this.on.delete(by);
    const cp = this.cp(), t = cp && this.tabOf(cp, had.map);
    const live = (cp?.effects ?? []).filter((x) => had.ids.includes(x.id) || (x.map === had.map && x.name === had.name && (x.caster === by || x.rollBy === by) && x.lasting));
    const ids = live.map((x) => x.id);
    if (ids.length && typeof cp.endMany === "function") {
      const measures = live.map((x) => x.measure).filter(Boolean);
      try { cp.endMany(ids); } catch (e) { console.warn("Combat+ VFX: end spell", e); }
      // Combat+'s own Atlas areas go with their spell; if one stays behind, it goes too
      window.setTimeout(() => {
        try {
          const st = t?.store?.getState?.();
          const left = measures.filter((m) => st?.objects?.measures?.[m] && cp.settings?.areas?.[m]?.mine);
          if (left.length && typeof st.removeObjects === "function") st.removeObjects(left);
        } catch (e) {}
      }, 400);
    }
    for (const id of ids) { this.inside.delete(id); this.pending.delete(id); }
    const who = t ? this.nameOf(t, by) : "";
    this.note(L(`${who} loses concentration on ${had.name}${why ? ` (${why})` : ""}.`, `${who} pierde la concentración en ${had.name}${why ? ` (${why})` : ""}.`));
    this.persist();
  }
  nameOf(t, id) {
    const st = t.store?.getState?.();
    return st?.objects?.tokens?.[id]?.name ?? (st?.initiative?.entries ?? []).find((x) => x.tokenId === id)?.name ?? "?";
  }
  hpOf(st, id) {
    const k = st?.objects?.tokens?.[id];
    const v = k?.resources?.hp?.current ?? k?.hp?.current ?? (st?.initiative?.entries ?? []).find((x) => x.tokenId === id)?.hp?.current;
    return typeof v === "number" ? v : undefined;
  }

  /* ── every half second: damage taken, turns, creatures in areas ── */
  tick() {
    const cp = this.cp();
    if (!cp || typeof cp.atlasTabs !== "function") return;
    let tabs; try { tabs = cp.atlasTabs(); } catch (e) { return; }
    for (const t of tabs) {
      const st = t.store?.getState?.();
      if (!st) continue;
      let map; try { map = cp.mapOf(t); } catch (e) { continue; }
      if (this.p.settings.concentration) this.watchHp(cp, t, st, map);
      if (this.p.settings.lastingRolls) { this.watchTurn(cp, t, st, map); this.watchAreas(cp, t, map); }
    }
    // spells ended by hand in Combat+: the concentration goes with them
    for (const [by, c] of this.on) if (c.ids.length && !(cp.effects ?? []).some((x) => c.ids.includes(x.id))) { this.on.delete(by); this.persist(); }
  }
  watchHp(cp, t, st, map) {
    for (const [by, c] of this.on) {
      if (c.map !== map) continue;
      const now = this.hpOf(st, by), k = `${map}|${by}`, was = this.hp.get(k);
      if (now === undefined) continue;
      this.hp.set(k, now);
      if (was === undefined || now >= was) continue;
      if (now <= 0) { this.drop(by, L("dropped to 0 HP", "cae a 0 PG")); continue; }
      void this.save(cp, t, by, was - now);
    }
  }
  async save(cp, t, by, dmg) {
    const c = this.on.get(by);
    if (!c) return;
    const dc = Math.min(30, Math.max(10, Math.floor(dmg / 2)));
    let bonus = 0;
    try { const s = await cp.statsOfToken(t, by); bonus = s?.saves?.con ?? s?.mods?.con ?? 0; } catch (e) {}
    const label = L(`Concentration (${c.name}) · DC ${dc}`, `Concentración (${c.name}) · CD ${dc}`);
    const formula = `1d20${bonus ? (bonus > 0 ? `+${bonus}` : `${bonus}`) : ""}`;
    let total;
    try {
      const tool = t.view?.serviceManager?.getToolController?.()?.getDiceTool?.();
      const tok = t.store.getState()?.objects?.tokens?.[by];
      const res = tool?.rollDice?.(formula, { type: "statblock", cpvfx: true, tokenId: by, statblockPath: tok?.statblockPath, tokenName: tok?.name, tokenImagePath: tok?.imagePath, abilityName: label });
      const r = res && typeof res.then === "function" ? await res : res;
      if (typeof r?.total === "number") total = r.total;
    } catch (e) { console.warn("Combat+ VFX: concentration roll", e); }
    if (total === undefined) total = Math.floor(Math.random() * 20) + 1 + bonus;
    const gap = this.p.settings.dice3d ? 1600 : 0;
    window.setTimeout(() => {
      if (!this.on.has(by)) return;
      if (total >= dc) this.note(L(`${this.nameOf(t, by)} keeps concentrating on ${c.name}: ${total} vs DC ${dc}.`, `${this.nameOf(t, by)} mantiene la concentración en ${c.name}: ${total} contra CD ${dc}.`));
      else this.drop(by, L(`${total} vs DC ${dc}`, `${total} contra CD ${dc}`));
    }, gap);
  }
  watchTurn(cp, t, st, map) {
    const ini = st.initiative;
    const cur = ini?.isActive !== false ? (ini?.entries ?? []).find((x) => x.isActive) : null;
    const round = typeof ini?.round === "number" ? ini.round : 0;
    if (!cur) { this.turn.delete(map); return; }
    const now = { round, order: cur.order ?? 0, token: cur.tokenId, key: `${round}|${cur.id}` };
    const was = this.turn.get(map);
    this.turn.set(map, now);
    if (!was || was.key === now.key) return;
    const forward = now.round > was.round || (now.round === was.round && now.order > was.order) || (now.order < was.order && now.round >= was.round);
    if (!forward) return;
    for (const e of this.areas(cp, map)) {
      const r = this.triggers(e.name);
      const ids = r.end || r.start ? this.insideNow(cp, t, e) : [];
      if (r.end && was.token && ids.includes(was.token)) this.roll(cp, t, e, [was.token], L("end of turn", "final del turno"), was.key);
      if (r.start && now.token && ids.includes(now.token)) this.roll(cp, t, e, [now.token], L("start of turn", "inicio del turno"));
    }
  }
  watchAreas(cp, t, map) {
    if (cp.dragging || cp.placing) return;
    for (const e of this.areas(cp, map)) {
      const ids = this.insideNow(cp, t, e), sig = ids.slice().sort().join(",");
      const p = this.pending.get(e.id);
      if (!p || p.sig !== sig) { this.pending.set(e.id, { sig, n: 1 }); continue; }
      if (++p.n !== 2) continue; // settled for a moment (a token dropped, the area let go)
      const had = this.inside.get(e.id);
      this.inside.set(e.id, new Set(ids));
      if (!had) continue;
      const came = ids.filter((id) => !had.has(id));
      if (came.length && this.triggers(e.name).enter) this.roll(cp, t, e, came, L("enters", "entra"));
    }
    for (const id of [...this.inside.keys()]) if (!(cp.effects ?? []).some((x) => x.id === id)) { this.inside.delete(id); this.pending.delete(id); }
  }
  areas(cp, map) { return (cp.effects ?? []).filter((e) => e.map === map && e.lasting && e.roll && !e.on && !e.bolt && e.shape !== "wall" && !String(e.id).startsWith("preview")); }
  insideNow(cp, t, e) { try { return (cp.insideOf(t, e) ?? []).filter((id) => id !== e.token); } catch (err) { return []; } }
  /** one roll card for these creatures, once each per turn */
  roll(cp, t, e, ids, why, turnKey) {
    const tk = turnKey ?? this.turn.get(e.map)?.key ?? `free:${Math.floor(Date.now() / 6000)}`;
    const fresh = ids.filter((id) => !this.once.has(`${e.id}|${id}|${tk}`));
    if (!fresh.length || typeof cp.rollOn !== "function" || !cp.settings?.rolling) return;
    for (const id of fresh) this.once.add(`${e.id}|${id}|${tk}`);
    if (this.once.size > 500) this.once = new Set([...this.once].slice(-200));
    const by = e.rollBy ?? e.caster;
    const id = `cpvfx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    void cp.rollOn(t, id, `${e.name} · ${why}`, e.roll, fresh, by);
  }
}

module.exports = class CombatPlusSounds extends Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULTS, await this.loadData());
    LANG = detectLang(this.settings.language);
    this.synth = new Synth();
    this.dice = new DiceMirror(this);
    this.conc = new Concentration(this);
    this.registerInterval(window.setInterval(() => { try { this.conc.tick(); } catch (err) { console.warn("Combat+ VFX: concentration", err); } }, 500));
    this.heard = new Map();
    this.buffers = new Map(); // path → AudioBuffer
    this.addSettingTab(new SoundsTab(this.app, this));
    this.addCommand({ id: "toggle", name: L("Turn sounds on or off", "Activar o desactivar los sonidos"), callback: async () => {
      this.settings.enabled = !this.settings.enabled; await this.save();
      new Notice(`Combat+ VFX: ${this.settings.enabled ? L("on", "activados") : L("off", "desactivados")}.`);
    } });
    this.addCommand({ id: "download-pack", name: L("Download the sound pack", "Descargar el pack de sonidos"), callback: () => void this.downloadPack(true) });
    this.app.workspace.onLayoutReady(async () => {
      this.hook();
      if (this.settings.autoDownload && this.settings.packVersion !== this.manifest.version) await this.downloadPack(false);
      void this.preload();
    });
    this.registerInterval(window.setInterval(() => this.hook(), 5000));
    const touched = (f) => { if (f?.path?.startsWith(this.folderPath() + "/")) { this.buffers.delete(f.path); void this.preload(); } };
    this.registerEvent(this.app.vault.on("create", touched));
    this.registerEvent(this.app.vault.on("modify", touched));
    this.registerEvent(this.app.vault.on("rename", touched));
  }
  onunload() { this.unhook(); this.dice.stop(); this.synth.close(); }
  save() { return this.saveData(this.settings); }

  /* ── the free sound pack, from this version's tag on GitHub ── */
  async downloadPack(manual) {
    const base = `https://raw.githubusercontent.com/${REPO}/${this.manifest.version}/sounds/`;
    try {
      const list = (await requestUrl({ url: base + "sounds.json" })).json;
      const folder = this.folderPath();
      if (!(await this.app.vault.adapter.exists(folder))) await this.app.vault.createFolder(folder);
      let got = 0, kept = 0;
      for (const name of [...list.files, "CREDITS.md"]) {
        const path = normalizePath(`${folder}/${name}`);
        if (await this.app.vault.adapter.exists(path)) { kept++; continue; }
        const r = await requestUrl({ url: base + encodeURIComponent(name) });
        await this.app.vault.adapter.writeBinary(path, r.arrayBuffer);
        got++;
      }
      this.settings.packVersion = this.manifest.version; await this.save();
      if (got || manual) new Notice(L(`Combat+ VFX: ${got} sounds downloaded to “${folder}”${kept ? ` (${kept} already there)` : ""}.`, `Combat+ VFX: ${got} sonidos descargados en «${folder}»${kept ? ` (${kept} ya estaban)` : ""}.`));
      void this.preload();
    } catch (err) {
      console.warn("Combat+ VFX:", err);
      if (manual) new Notice(L("Combat+ VFX: couldn't download the sound pack. Synthesised sounds will be used.", "Combat+ VFX: no se pudo descargar el pack. Se usarán los sonidos sintetizados."));
    }
  }

  /* ── hooking into Combat+ ── */
  hook() {
    const cp = this.app.plugins?.plugins?.["atlas-spell-effects"];
    if (!cp || typeof cp.cast !== "function") return;
    if (this.target === cp && cp.cast.__cpsWrapped && (typeof cp.rollOnNow !== "function" || cp.rollOnNow.__cpsWrapped)) return;
    this.unhook();
    const orig = cp.cast, self = this;
    if (typeof cp.rollOnNow === "function") {
      const origRoll = cp.rollOnNow;
      const rollWrapped = async function (t, id, name, spec, ids, by, edge) {
        const rec = self.settings.dice3d ? self.dice.start() : null;
        let roll;
        try { roll = await origRoll.apply(this, arguments); }
        finally { if (rec) self.dice.stop(); }
        let shown = 0;
        if (rec && roll) {
          try {
            const card = this.settings?.caught?.find?.((x) => x.id === id) ?? { roll, spec, name, by, edge };
            const plan = self.dice.plan(card, rec);
            shown = plan.length;
            self.dice.show(t, plan);
          } catch (err) { console.warn("Combat+ VFX: dice", err); }
        }
        // damage goes on by itself once the dice have landed: attacks that beat the AC, and saving-throw areas (full or half)
        const kind = spec?.kind;
        if (roll && self.settings.autoDamage && (kind === "attack" || kind === "save") && typeof this.applyRoll === "function") {
          const rows = roll.rows ?? [];
          const lands = kind === "attack" ? (r) => (r.outcome === "hit" || r.outcome === "crit") && r.damage > 0 : (r) => r.damage > 0;
          // a player rolling their own save, or a legendary creature that may still spend Legendary Resistance: the DM decides
          if (rows.some(lands) && !rows.some((r) => r.outcome === "unknown" || r.onSave)) {
            const cp = this, wait = shown ? shown * Math.max(0, Number(self.settings.diceGap ?? 900)) + 1200 : 300;
            window.setTimeout(() => { try { cp.applyRoll(id); } catch (err) { console.warn("Combat+ VFX: apply damage", err); } }, wait);
          }
        }
        try { self.conc.onRoll(t, name, by); } catch (err) { console.warn("Combat+ VFX: concentration", err); }
        return roll;
      };
      rollWrapped.__cpsWrapped = true; rollWrapped.__cpsOrig = origRoll;
      cp.rollOnNow = rollWrapped;
    }
    const wrapped = function (e) {
      let wait = 0;
      try { self.conc.prepare(e); } catch (err) { console.warn("Combat+ VFX: concentration", err); }
      try { wait = self.onCast(e); } catch (err) { console.warn("Combat+ VFX:", err); }
      const after = () => window.setTimeout(() => { try { self.conc.onCast(e); } catch (err) { console.warn("Combat+ VFX: concentration", err); } }, 50);
      if (wait > 0) { window.setTimeout(() => { try { orig.call(this, e); } catch (err) { console.error(err); } after(); }, wait); return; }
      const out = orig.apply(this, arguments);
      after();
      return out;
    };
    wrapped.__cpsWrapped = true; wrapped.__cpsOrig = orig;
    cp.cast = wrapped; this.target = cp;
  }
  unhook() {
    const cp = this.target;
    if (cp && cp.cast?.__cpsWrapped) cp.cast = cp.cast.__cpsOrig;
    if (cp && cp.rollOnNow?.__cpsWrapped) { if (cp.rollOnNow.__cpsOrig === Object.getPrototypeOf(cp).rollOnNow) delete cp.rollOnNow; else cp.rollOnNow = cp.rollOnNow.__cpsOrig; }
    this.target = null;
  }

  /** How many ms to hold the animation back (the build-up plays first). */
  onCast(e) {
    if (!this.settings.enabled || !e || e.id === "preview") return 0;
    if (e.started && Date.now() - e.started > 4000) return 0;
    const now = Date.now();
    if (this.heard.get(e.id) > now - 2000) return 0;
    this.heard.set(e.id, now);
    for (const [k, v] of this.heard) if (v < now - 10000) this.heard.delete(k);
    const el = elementOf(e);
    const big = !e.bolt && !e.on && !e.lasting && (e.size ?? 0) >= 10;
    const r = this.play(el, { big, bolt: !!e.bolt, lasting: !!e.lasting, melee: /weapon|heavy|light|unarmed/.test(el) && !e.bolt });
    this.last = { name: e.name ?? "", element: el, ...r };
    this.history = [{ ...this.last, at: new Date().toLocaleTimeString() }, ...(this.history ?? [])].slice(0, 12);
    return r.wait;
  }

  /* ── files ── */
  folderPath() { return normalizePath((this.settings.folder || "Combat+ Sounds").replace(/^\/+|\/+$/g, "")); }
  filesFor(el, stage) {
    const folder = this.app.vault.getAbstractFileByPath(this.folderPath());
    if (!(folder instanceof TFolder)) return [];
    const re = new RegExp(`^${el}${stage ? `_${stage}` : ""}(?:[-\\s]\\d+)?$`, "i");
    const all = folder.children.filter((f) => f instanceof TFile && AUDIO_EXT.test(f.name) && re.test(f.basename));
    const seen = new Set();
    return all.filter((f) => !seen.has(f.basename) && seen.add(f.basename)); // one per name (Atlas may add an .opus copy)
  }
  pick(el, stage) {
    let fs = this.filesFor(el, stage);
    if (!fs.length && FALLBACK[el]) fs = this.filesFor(FALLBACK[el], stage);
    return fs.length ? fs[Math.floor(Math.random() * fs.length)] : null;
  }
  async preload() {
    const folder = this.app.vault.getAbstractFileByPath(this.folderPath());
    if (!(folder instanceof TFolder)) return;
    const ctx = this.synth.get();
    for (const f of folder.children) {
      if (!(f instanceof TFile) || !AUDIO_EXT.test(f.name) || this.buffers.has(f.path)) continue;
      try { this.buffers.set(f.path, await ctx.decodeAudioData(await this.app.vault.readBinary(f))); }
      catch (err) { console.warn("Combat+ VFX: couldn't read", f.path, err); }
    }
  }
  /** Plays a file in `at` seconds. Returns its length (0 if it isn't loaded yet). */
  playFile(f, at, vol) {
    const buf = this.buffers.get(f.path);
    if (buf) {
      const ctx = this.synth.get(), s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = buf; g.gain.value = vol; s.connect(g); g.connect(ctx.destination);
      s.start(ctx.currentTime + 0.01 + Math.max(0, at));
      return buf.duration;
    }
    const a = new Audio(this.app.vault.getResourcePath(f));
    a.volume = vol;
    window.setTimeout(() => void a.play().catch(() => {}), Math.max(0, at) * 1000);
    void this.preload();
    return 0;
  }

  /** The chain: [build-up] → launch (with the animation) → impact. */
  play(el, opts = {}) {
    const s = this.settings, vol = Math.max(0, Math.min(1, Number(s.volume) || 0));
    const used = [];
    const fly = (Number(s.impactDelay) || 450) / 1000;
    let launchAt = 0;
    const build = s.buildup ? this.pick(el, "buildup") : null;
    if (build) {
      const d = this.playFile(build, 0, vol); used.push(build.basename);
      launchAt = Math.min(d || 0.6, (Number(s.maxBuildup) || 900) / 1000);
    }
    const launch = this.pick(el, "launch");
    const impactAt = launchAt + (opts.bolt ? fly : opts.melee ? 0.22 : launch ? 0.25 : 0);
    if (launch) { this.playFile(launch, launchAt, vol); used.push(launch.basename); }
    else if (opts.bolt && s.synth) { this.synth.stage(el, "launch", vol, launchAt, false); used.push("synth:launch"); }
    const impact = this.pick(el, "impact") ?? this.pick(el, null);
    if (impact) { this.playFile(impact, impactAt, vol); used.push(impact.basename); }
    else if (s.synth && !(opts.melee && launch)) { this.synth.stage(el, "impact", vol, impactAt, !!opts.big); used.push("synth:" + el); }
    if (opts.lasting) { const loop = this.pick(el, "loop"); if (loop) { this.playFile(loop, impactAt + 0.2, vol * 0.7); used.push(loop.basename); } }
    return { how: used.join(" → ") || "none", wait: Math.round(launchAt * 1000) };
  }
};

class SoundsTab extends PluginSettingTab {
  constructor(app, plugin) { super(app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl: el } = this, p = this.plugin, s = p.settings;
    el.empty();
    el.createEl("p", { text: L(
      "Plays a sound every time Combat+ casts a spell, an area or an attack with an animation, and shows Combat+'s rolls with Atlas' 3D dice.",
      "Suena un efecto cada vez que Combat+ lanza un conjuro, un área o un ataque con animación, y enseña las tiradas de Combat+ con los dados 3D de Atlas.") });
    if (!p.app.plugins?.plugins?.["atlas-spell-effects"]) el.createEl("p", { cls: "mod-warning", text: L("Combat+ for Atlas VTT isn't enabled: there's nothing to play sounds for yet.", "Combat+ for Atlas VTT no está activado: todavía no hay nada a lo que poner sonido.") });
    const save = () => p.save();
    if (p.history?.length) { const box = el.createEl("details"); box.createEl("summary", { text: L("Last sounds played", "Últimos sonidos") }); const ul = box.createEl("ul"); for (const h of p.history) ul.createEl("li", { text: `${h.at} · ${h.name || "?"} → ${label(h.element)}: ${h.how}` }); }
    new Setting(el).setName(L("Language", "Idioma")).addDropdown((d) => d.addOption("auto", L("Same as Obsidian", "El de Obsidian")).addOption("en", "English").addOption("es", "Español").setValue(s.language).onChange(async (v) => { s.language = v; LANG = detectLang(v); await save(); this.display(); }));
    el.createEl("h3", { text: L("Dice", "Dados") });
    new Setting(el).setName(L("Show Combat+'s rolls with Atlas' dice", "Enseñar las tiradas de Combat+ con los dados de Atlas"))
      .setDesc(L("The attack, the damage and each save roll on screen with Atlas' 3D dice, with the same results Combat+ rolled. They also go to Atlas' dice log.", "El ataque, el daño y cada salvación se tiran en pantalla con los dados 3D de Atlas, con los mismos resultados que sacó Combat+. También quedan en el registro de dados de Atlas."))
      .addToggle((t) => t.setValue(s.dice3d).onChange(async (v) => { s.dice3d = v; await save(); }));
    new Setting(el).setName(L("Time between rolls (ms)", "Tiempo entre tiradas (ms)")).setDesc(L("When a roll has several dice throws (attack, then damage).", "Cuando hay varias tiradas seguidas (ataque y luego daño)."))
      .addText((t) => t.setValue(String(s.diceGap)).onChange(async (v) => { const n = Number(v); if (Number.isFinite(n) && n >= 0) { s.diceGap = n; await save(); } }));
    new Setting(el).setName(L("Apply damage by itself", "Aplicar el daño solo"))
      .setDesc(L("Attacks that beat the target's AC and saving-throw spells (full damage on a fail, half on a save) take the damage off the targets' HP without pressing Apply damage on Combat+'s card. Misses and targets with no AC or save bonus are left alone.", "Los ataques que superan la CA y los conjuros de salvación (daño entero si fallan, la mitad si salvan) restan los PG sin pulsar Aplicar daño en la tarjeta de Combat+. Los fallos y los objetivos sin CA o sin salvación se quedan como están."))
      .addToggle((t) => t.setValue(s.autoDamage).onChange(async (v) => { s.autoDamage = v; await save(); }));
    el.createEl("h3", { text: L("Concentration and lasting spells", "Concentración y conjuros que duran") });
    new Setting(el).setName(L("Keep track of concentration", "Llevar la concentración"))
      .setDesc(L("A caster holds one concentration spell (a new one ends the old). When they take damage they roll a Constitution save with Atlas' dice (DC 10 or half the damage, up to 30), and at 0 HP or on a failed save the spell comes off the map.", "Cada lanzador mantiene un conjuro de concentración (uno nuevo acaba con el anterior). Al recibir daño tira salvación de Constitución con los dados de Atlas (CD 10 o la mitad del daño, hasta 30); a 0 PG o si falla, el conjuro se quita del mapa."))
      .addToggle((t) => t.setValue(s.concentration).onChange(async (v) => { s.concentration = v; await save(); }));
    new Setting(el).setName(L("Roll lasting areas again", "Volver a tirar las áreas que duran"))
      .setDesc(L("Moonbeam, Spirit Guardians, Cloudkill…: they roll when they appear, when a creature enters them or the area is moved onto it, and at the start or end of a creature's turn inside, as the spell says. Once per creature per turn.", "Rayo de luna, Espíritus guardianes, Nube aniquiladora…: tiran al aparecer, cuando una criatura entra o se mueve el área encima, y al inicio o final del turno de quien esté dentro, según diga el conjuro. Una vez por criatura y turno."))
      .addToggle((t) => t.setValue(s.lastingRolls).onChange(async (v) => { s.lastingRolls = v; await save(); }));
    el.createEl("h3", { text: L("Sounds", "Sonidos") });
    new Setting(el).setName(L("Sounds on", "Sonidos activados")).addToggle((t) => t.setValue(s.enabled).onChange(async (v) => { s.enabled = v; await save(); }));
    new Setting(el).setName(L("Volume", "Volumen")).addSlider((sl) => sl.setLimits(0, 1, 0.05).setValue(s.volume).setDynamicTooltip().onChange(async (v) => { s.volume = v; await save(); }));
    new Setting(el).setName(L("Sounds folder", "Carpeta de sonidos"))
      .setDesc(L("Files named after the element and stage: fire_buildup, fire_launch-1, fire_impact-2, fire_loop, or just fire. With -1, -2… one is picked at random. Add or replace any file to use your own sounds.",
        "Archivos con el nombre del elemento y la fase: fire_buildup, fire_launch-1, fire_impact-2, fire_loop, o solo fire. Con -1, -2… elige uno al azar. Añade o cambia archivos para usar tus propios sonidos."))
      .addText((t) => t.setPlaceholder("Combat+ Sounds").setValue(s.folder).onChange(async (v) => { s.folder = v.trim(); await save(); void p.preload(); }));
    new Setting(el).setName(L("Sound pack", "Pack de sonidos"))
      .setDesc(L("Free sounds (CC BY / CC0, credits in CREDITS.md) downloaded from GitHub into the sounds folder. Files you already have are never overwritten.",
        "Sonidos libres (CC BY / CC0, créditos en CREDITS.md) que se descargan de GitHub a la carpeta de sonidos. Nunca sobrescribe los que ya tengas."))
      .addToggle((t) => t.setTooltip(L("Download automatically", "Descargar automáticamente")).setValue(s.autoDownload).onChange(async (v) => { s.autoDownload = v; await save(); }))
      .addButton((b) => b.setButtonText(L("Download now", "Descargar ahora")).onClick(() => void p.downloadPack(true)));
    new Setting(el).setName(L("Build-up before the animation", "Preparación antes de la animación"))
      .setDesc(L("The build-up (charging a spell, drawing a bow) plays first, then the animation starts with the launch. Holds Combat+'s animation back a little.",
        "Suena la preparación (cargar el hechizo, tensar el arco) y luego empieza la animación con el lanzamiento. Retrasa un poco la animación de Combat+."))
      .addToggle((t) => t.setValue(s.buildup).onChange(async (v) => { s.buildup = v; await save(); }));
    new Setting(el).setName(L("Longest build-up (ms)", "Preparación máxima (ms)")).setDesc(L("The most the animation is held back by a build-up.", "Lo más que se retrasa la animación por la preparación."))
      .addText((t) => t.setValue(String(s.maxBuildup)).onChange(async (v) => { const n = Number(v); if (n >= 0 && n <= 3000) { s.maxBuildup = n; await save(); } }));
    new Setting(el).setName(L("Projectile flight (ms)", "Vuelo del proyectil (ms)")).setDesc(L("Time between the launch and the impact of a Fire Bolt or an arrow.", "Tiempo entre el lanzamiento y el impacto de un Fire Bolt o una flecha."))
      .addText((t) => t.setValue(String(s.impactDelay)).onChange(async (v) => { const n = Number(v); if (n >= 0 && n <= 3000) { s.impactDelay = n; await save(); } }));
    new Setting(el).setName(L("Synthesise what's missing", "Sintetizar lo que falte")).addToggle((t) => t.setValue(s.synth).onChange(async (v) => { s.synth = v; await save(); }));
    el.createEl("h3", { text: L("Try them", "Probar") });
    for (const k of ELEMENTS) {
      const have = ["buildup", "launch", "impact", "loop", null].filter((st) => p.filesFor(k, st).length).map((st) => st ?? L("single", "único"));
      new Setting(el).setName(label(k)).setDesc(have.length ? `${L("Files", "Archivos")}: ${have.join(", ")}` : L("Synthesised", "Sintetizado"))
        .addButton((b) => b.setButtonText(L("Area", "Área")).onClick(() => p.play(k, { big: true })))
        .addButton((b) => b.setButtonText(L("Projectile", "Proyectil")).onClick(() => p.play(k, { bolt: true })))
        .addButton((b) => b.setButtonText(L("Melee", "Cuerpo a cuerpo")).onClick(() => p.play(k, { melee: true })));
    }
  }
}

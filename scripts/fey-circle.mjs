/**
 * Fey Circle Ritual System — Foundry VTT Module
 * A ritual skill challenge for fey circles with cursed PC transformation.
 * Built for Wild Beyond the Witchlight (Reimagined) on dnd5e 4.x / Foundry v12-v13.
 */
const MODULE_ID = "fey-circle-ritual";

/* ============================================================ */
/*  Constants & Data Tables                                       */
/* ============================================================ */

const CIRCLE_CONDITIONS = {
  active:    { label: "Active",    icon: "✦", dcMod: -2, startInstability: 0, rounds: 3, color: "#c4a96a" },
  dormant:   { label: "Dormant",   icon: "◌", dcMod: 0,  startInstability: 0, rounds: 4, color: "#8899aa" },
  fractured: { label: "Fractured", icon: "◈", dcMod: 2,  startInstability: 1, rounds: 4, color: "#9966cc" },
  corrupted: { label: "Corrupted", icon: "◉", dcMod: 4,  startInstability: 2, rounds: 5, color: "#44cc66" }
};

const SKILL_SEQUENCE = [
  { skill: "arc", label: "Arcana",      flavor: "Read the circle's pattern..." },
  { skill: "nat", label: "Nature",      flavor: "Coax the old magic awake..." },
  { skill: "prf", label: "Performance", flavor: "Speak the words of passage..." },
  { skill: "rel", label: "Religion",    flavor: "Honor the pact that binds this place..." },
  { skill: "arc", label: "Arcana",      flavor: "Seal the way open..." }
];

const MINOR_COMPLICATIONS = [
  { name: "Temporal Hiccup", text: "The circle's timing slips. The party arrives 1d6 hours earlier or later than intended." },
  { name: "Memory Leak", text: "Something is left behind in the passage. Each PC loses one minor memory — the DM describes what fades." },
  { name: "Fey Echo", text: "A ghostly image of a past traveler flickers into existence and delivers a cryptic warning before dissolving." },
  { name: "Toadstool Tax", text: "The circle demands tribute. Each PC must sacrifice a small possession or take 1d4 psychic damage." },
  { name: "Wrong Audience", text: "A minor fey creature — a sprite, a pixie, a whispering moth — witnessed the activation. It will tell someone." },
  { name: "Static Cling", text: "Residual magic clings to metal. All metal equipment sparks faintly for 1 hour (disadvantage on Stealth)." }
];

const MAJOR_COMPLICATIONS = [
  { name: "Destination Drift", text: "The passage twists. The party arrives at a different circle than intended — the GM chooses where." },
  { name: "Barrier Bleed", text: "The barrier between Prismeer and the material plane thins at this circle. Something on the other side notices." },
  { name: "Coven Alert", text: "A pulse of magic radiates outward. One of the Hourglass Coven becomes aware this circle was used." },
  { name: "Fractured Passage", text: "The circle splits. Half the party arrives at the destination; the rest arrive somewhere else entirely." },
  { name: "Memory Feast", text: "The passage hungers. Each PC loses a significant memory — something that matters. It can be recovered... but not easily." },
  { name: "Corruption Spread", text: "Dark energy flows through the connection. The destination circle's condition worsens by one tier." }
];

const UMBRA_DIALOG_TEXT = [
  "The circle flares open... and something stirs on the other side.",
  "You feel her. Mistress Umbra. Her fingers press against the barrier like roots through stone. Cold. Patient. Familiar.",
  '"You know the way out, little one. You\'ve always known."',
  "Her voice is a splinter in your mind. The curse pulses in your veins — not painful anymore. Almost... warm."
];

const ARCHHAG_ABILITIES = {
  combat: [
    { id: "spectralClaw",   label: "Spectral Claw",   desc: "Melee/Ranged +14, 3d6+7 Force, reach 10ft/range 60ft. Prone on hit." },
    { id: "cracklingWave",  label: "Crackling Wave",   desc: "DEX DC 22, 60ft cone, 5d12 Lightning. No reactions on fail." },
    { id: "witchStrike",    label: "Witch Strike",     desc: "Bonus Action. Cursed creatures within 60ft take 4d6 Lightning." },
    { id: "multiattack",    label: "Multiattack",      desc: "Two Spectral Claws + Crackling Wave per turn." }
  ],
  defense: [
    { id: "magicResistance",    label: "Magic Resistance",              desc: "Advantage on saves vs spells/magical effects." },
    { id: "legendaryResist",    label: "Legendary Resistance (1/day)",  desc: "Choose to succeed a failed save once per long rest." },
    { id: "spitefulEscape",     label: "Spiteful Escape",               desc: "0 HP: teleport to demiplane (unless anathema within 30ft)." },
    { id: "resistColdFirePsy",  label: "Resist: Cold, Fire, Psychic",   desc: "Damage resistance." },
    { id: "immuneCharmFright",  label: "Immune: Charmed, Frightened",   desc: "Condition immunity." }
  ],
  spells_atwill: [
    { id: "detectThoughts",  label: "Detect Thoughts (at will)" },
    { id: "dimensionDoor",   label: "Dimension Door (at will)" },
    { id: "dispelMagic",     label: "Dispel Magic (at will)" },
    { id: "hypnoticPattern", label: "Hypnotic Pattern (at will)" }
  ],
  spells_slotted: [
    { id: "massSuggestion", label: "Mass Suggestion" },
    { id: "modifyMemory",   label: "Modify Memory" },
    { id: "planeShift",     label: "Plane Shift" },
    { id: "counterspell",   label: "Counterspell (Tongue Twister)" }
  ],
  stats: [
    { id: "chaPlusTwo",  label: "+2 Charisma" },
    { id: "conPlusTwo",  label: "+2 Constitution" },
    { id: "truesight60", label: "Truesight 60ft" }
  ],
  cosmetic: [
    { id: "alignmentShift", label: "Alignment Shift → Neutral Evil" },
    { id: "voiceChange",    label: "Voice Change (second voice)" },
    { id: "shadowDistort",  label: "Shadow Distortion" }
  ]
};

/* ============================================================ */
/*  Socket Wrapper                                                */
/* ============================================================ */

class FCRSocket {
  static _handlers = {};
  static init() {
    game.socket.on(`module.${MODULE_ID}`, (data) => {
      const h = this._handlers[data.type];
      if (h) h(data.payload);
    });
  }
  static emit(type, payload) {
    game.socket.emit(`module.${MODULE_ID}`, { type, payload });
    const h = this._handlers[type];
    if (h) h(payload);
  }
  static on(type, handler) { this._handlers[type] = handler; }
}

/* ============================================================ */
/*  Audio Manager                                                 */
/* ============================================================ */

class FCRAudio {
  static SOUNDS = { hum: "circle-hum.ogg", activate: "circle-activate.ogg", crack: "circle-crack.ogg", corrupt: "circle-corrupt.ogg", whisper: "whisper.ogg", becoming: "becoming.ogg" };
  static _humLoop = null;

  static async playForAll(key) {
    const src = `modules/${MODULE_ID}/sounds/${this.SOUNDS[key]}`;
    if (!game.settings.get(MODULE_ID, "enableAudio")) return;
    try { foundry.audio.AudioHelper.play({ src, volume: 0.7, autoplay: true, loop: false }, true); }
    catch (e) { console.warn(`FCR | Sound: ${key}`, e); }
  }

  static async startHumLoop() {
    this.stopHumLoop();
    if (!game.settings.get(MODULE_ID, "enableAudio")) return;
    try { this._humLoop = await game.audio.play(`modules/${MODULE_ID}/sounds/${this.SOUNDS.hum}`, { loop: true, volume: 0.3 }); }
    catch (e) { console.warn("FCR | Hum loop", e); }
  }
  static stopHumLoop() { if (this._humLoop) { this._humLoop.stop(); this._humLoop = null; } }

  static _activePlaylist = null;
  static _activeSound = null;
  static async startPlaylistMusic() {
    if (!game.user.isGM) return;
    const pn = game.settings.get(MODULE_ID, "playlistName");
    if (!pn) return;
    const pl = game.playlists.find(p => p.name === pn);
    if (!pl) return;
    const sn = game.settings.get(MODULE_ID, "playlistSong");
    let s = sn ? pl.sounds.find(x => x.name === sn) : pl.sounds.contents[0];
    if (!s) s = pl.sounds.contents[0];
    if (!s) return;
    this._activePlaylist = pl; this._activeSound = s;
    try { await pl.playSound(s); } catch (e) { console.error("FCR | Playlist", e); }
  }
  static async stopPlaylistMusic() {
    if (!game.user.isGM || !this._activePlaylist || !this._activeSound) return;
    try { await this._activePlaylist.stopSound(this._activeSound); } catch (e) { /* */ }
    this._activePlaylist = null; this._activeSound = null;
  }
}

/* ============================================================ */
/*  Circle & Ritual Data (Scene Flags)                            */
/* ============================================================ */

class CircleManager {
  static getCircles(scene) { return scene?.getFlag(MODULE_ID, "circles") ?? []; }
  static async addCircle(scene, x, y, condition = "dormant", name = "Unnamed Circle") {
    const circles = this.getCircles(scene);
    const id = foundry.utils.randomID();
    circles.push({ id, x, y, condition, name });
    await scene.setFlag(MODULE_ID, "circles", circles);
    return id;
  }
  static async updateCircle(scene, circleId, updates) {
    const circles = this.getCircles(scene);
    const idx = circles.findIndex(c => c.id === circleId);
    if (idx < 0) return;
    Object.assign(circles[idx], updates);
    await scene.setFlag(MODULE_ID, "circles", circles);
  }
  static async removeCircle(scene, circleId) {
    await scene.setFlag(MODULE_ID, "circles", this.getCircles(scene).filter(c => c.id !== circleId));
  }
  static getCircle(scene, circleId) { return this.getCircles(scene).find(c => c.id === circleId); }
}

class RitualState {
  static get(scene) { return scene?.getFlag(MODULE_ID, "ritual") ?? null; }
  static async set(scene, state) { await scene.setFlag(MODULE_ID, "ritual", state); }
  static async clear(scene) { try { await scene.unsetFlag(MODULE_ID, "ritual"); } catch (e) { /* */ } }
  static create(circleId, condition, participantIds) {
    const cond = CIRCLE_CONDITIONS[condition];
    return { circleId, condition, phase: "setup", currentRound: 0, totalRounds: cond.rounds, instability: cond.startInstability, participantIds, roundRolls: [], roundComplete: false, ritualComplete: false, complication: null };
  }
}

/* ============================================================ */
/*  GM Tracker (ApplicationV2)                                    */
/* ============================================================ */

/**
 * Roll a skill check for an actor, compatible with dnd5e 5.x (Foundry v13) and 4.x.
 * dnd5e 5.x: rollSkill({skill: "arc"}, {configure: false}) → returns D20Roll[]
 * dnd5e 4.x: rollSkill("arc", {chatMessage: true}) → returns D20Roll
 * @param {Actor} actor
 * @param {string} shortKey - Three-letter key: "arc", "nat", "prf", "rel" etc.
 * @param {string} longKey - Full name: "arcana", "nature", "performance", "religion" etc.
 * @returns {number} The roll total, or 0 if cancelled.
 */
async function _rollSkillForActor(actor, shortKey, longKey, { label = "", dc = 0, chatMessage = true } = {}) {
  if (!actor || typeof actor.rollSkill !== "function") {
    console.warn("FCR | No actor or rollSkill not available, using manual roll");
    return _manualSkillRoll(actor, longKey, label, dc);
  }

  try {
    // Try dnd5e 5.x API first: rollSkill({skill: "arc"}, options)
    const result = await actor.rollSkill({ skill: shortKey }, { configure: true });
    if (Array.isArray(result) && result.length > 0 && result[0]?.total != null) {
      console.log(`FCR | dnd5e 5.x rollSkill succeeded for ${actor.name}: ${shortKey} = ${result[0].total}`);
      return result[0].total;
    }
    // If result is a single roll
    if (result?.total != null) {
      console.log(`FCR | rollSkill returned single roll for ${actor.name}: ${shortKey} = ${result.total}`);
      return result.total;
    }
    throw new Error("Unexpected rollSkill return value");
  } catch (e) {
    console.log(`FCR | dnd5e 5.x rollSkill({skill:"${shortKey}"}) failed (${e.message}), trying 4.x API...`);
    try {
      // Try dnd5e 4.x API: rollSkill("arcana", options)
      const result = await actor.rollSkill(longKey, { chatMessage });
      if (Array.isArray(result) && result[0]?.total != null) return result[0].total;
      if (result?.total != null) return result.total;
      // Also try with the short key
      const result2 = await actor.rollSkill(shortKey, { chatMessage });
      if (Array.isArray(result2) && result2[0]?.total != null) return result2[0].total;
      if (result2?.total != null) return result2.total;
    } catch (e2) {
      console.log(`FCR | dnd5e 4.x rollSkill("${longKey}") also failed (${e2.message}), using manual roll`);
    }
  }

  // Manual fallback
  return _manualSkillRoll(actor, longKey, label, dc);
}

async function _manualSkillRoll(actor, longKey, label, dc) {
  // Try to get the skill modifier from the actor's data — try both long and short keys
  let skillData = actor?.system?.skills?.[longKey];
  if (!skillData) {
    // Try iterating skills to find by label
    const skills = actor?.system?.skills ?? {};
    for (const [k, v] of Object.entries(skills)) {
      if (k === longKey || v?.label?.toLowerCase() === longKey?.toLowerCase()) {
        skillData = v;
        break;
      }
    }
  }
  const mod = skillData?.total ?? skillData?.mod ?? skillData?.bonus ?? 0;
  console.log(`FCR | Manual roll for ${actor?.name}: ${longKey} mod = ${mod}, skillData keys:`, skillData ? Object.keys(skillData) : "null");
  const roll = new Roll(`1d20 + ${mod}`);
  await roll.evaluate();
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `<strong>Fey Circle — ${label || longKey} (DC ${dc})</strong>`
  });
  return roll.total;
}

class FCRTracker extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static instance = null;
  static DEFAULT_OPTIONS = { id: "fcr-tracker", classes: ["fcr-tracker"], position: { width: 380, height: "auto" }, window: { title: "🍄 Fey Circle Ritual", resizable: false, minimizable: true } };
  static PARTS = { tracker: { template: `modules/${MODULE_ID}/templates/circle-tracker.hbs` } };

  static launch() {
    if (this.instance) this.instance.render(true);
    else { this.instance = new this(); this.instance.render(true); }
  }
  async close(options) { FCRTracker.instance = null; return super.close(options); }

  async _prepareContext() {
    const scene = canvas.scene;
    if (!scene) return { active: false };
    const ritual = RitualState.get(scene);
    if (!ritual) return { active: false };
    const cond = CIRCLE_CONDITIONS[ritual.condition];
    const isGM = game.user.isGM;
    const skillIdx = Math.min(Math.max(ritual.currentRound - 1, 0), SKILL_SEQUENCE.length - 1);
    const currentSkill = SKILL_SEQUENCE[skillIdx];
    const baseDC = game.settings.get(MODULE_ID, "ritualBaseDC");
    const currentDC = baseDC + cond.dcMod + ritual.instability;
    const maxInst = game.settings.get(MODULE_ID, "maxInstability");
    const pips = [];
    for (let i = 0; i < maxInst; i++) pips.push({ filled: i < ritual.instability, danger: i >= maxInst - 1 });
    const participants = (ritual.participantIds ?? []).map(id => { const a = game.actors.get(id); return a ? { id: a.id, name: a.name, img: a.img } : null; }).filter(Boolean);
    const rolledIds = new Set((ritual.roundRolls ?? []).map(r => r.actorId));
    const unrolledParticipants = participants.filter(p => !rolledIds.has(p.id));

    return {
      active: true, isGM,
      isSetup: ritual.phase === "setup", isRitual: ritual.phase === "ritual", isComplete: ritual.phase === "complete",
      phaseName: ritual.phase === "setup" ? "Preparing" : ritual.phase === "ritual" ? `Round ${ritual.currentRound}` : "Complete",
      condition: ritual.condition, conditionIcon: cond.icon, conditionLabel: cond.label,
      currentRound: ritual.currentRound, totalRounds: ritual.totalRounds, currentDC,
      startInstability: cond.startInstability > 0 ? cond.startInstability : 0,
      skillName: currentSkill?.label ?? "Arcana", skillFlavor: currentSkill?.flavor ?? "",
      instability: ritual.instability, maxInstability: maxInst, instabilityPips: pips,
      participants, unrolledParticipants, roundRolls: ritual.roundRolls ?? [], roundComplete: ritual.roundComplete ?? false,
      ritualComplete: ritual.ritualComplete ?? false,
      hasComplication: ritual.complication != null, complicationText: ritual.complication?.text ?? ""
    };
  }

  _onRender(context, options) {
    const html = this.element;
    if (!html) return;
    html.querySelectorAll("[data-action]").forEach(btn => {
      btn.addEventListener("click", async (ev) => {
        const a = ev.currentTarget.dataset.action;
        if (a === "beginRitual") return this._onBeginRitual();
        if (a === "resolveRound") return this._onResolveRound();
        if (a === "completeRitual") return this._onCompleteRitual();
        if (a === "cancelRitual") return this._onCancelRitual();
        if (a === "endRitual") return this._onEndRitual();
        if (a === "gmRoll") return this._onGMRoll(ev.currentTarget.dataset.actorId, ev.currentTarget.dataset.actorName);
      });
    });
  }

  /** GM rolls a skill check on behalf of a participant */
  async _onGMRoll(actorId, actorName) {
    if (!game.user.isGM) return;
    const scene = canvas.scene;
    const ritual = RitualState.get(scene);
    if (!ritual || ritual.phase !== "ritual") return;
    const actor = game.actors.get(actorId);
    if (!actor) return;
    const skillIdx = Math.min(ritual.currentRound - 1, SKILL_SEQUENCE.length - 1);
    const skillKey = SKILL_SEQUENCE[skillIdx].skill;
    const skillLabel = SKILL_SEQUENCE[skillIdx].label;
    const cond = CIRCLE_CONDITIONS[ritual.condition];
    const dc = game.settings.get(MODULE_ID, "ritualBaseDC") + cond.dcMod + ritual.instability;
    const skillMap = { arc: "arcana", nat: "nature", prf: "performance", rel: "religion" };
    const fSkill = skillMap[skillKey] ?? "arcana";

    let rollTotal = 0;
    try {
      rollTotal = await _rollSkillForActor(actor, skillKey, fSkill, { label: skillLabel, dc });
    } catch (e) {
      console.error("FCR | GM roll error:", e);
      rollTotal = 0;
    }

    // Process the roll directly (GM is authoritative)
    if (ritual.roundRolls.some(r => r.actorId === actorId)) return;
    ritual.roundRolls.push({ actorId, name: actorName, total: rollTotal, success: rollTotal >= dc });
    if (ritual.roundRolls.length >= ritual.participantIds.length) ritual.roundComplete = true;
    await RitualState.set(scene, ritual);
    this.render();
  }

  async _onBeginRitual() {
    if (!game.user.isGM) return;
    const scene = canvas.scene;
    const ritual = RitualState.get(scene);
    if (!ritual) return;
    ritual.phase = "ritual"; ritual.currentRound = 1; ritual.roundRolls = []; ritual.roundComplete = false;
    await RitualState.set(scene, ritual);
    FCRAudio.startHumLoop(); FCRAudio.startPlaylistMusic();
    const skill = SKILL_SEQUENCE[0];
    const cond = CIRCLE_CONDITIONS[ritual.condition];
    const dc = game.settings.get(MODULE_ID, "ritualBaseDC") + cond.dcMod + ritual.instability;
    await ChatMessage.implementation.create({ content: `<div class="fcr-chat fcr-chat-round">🍄 <strong>Fey Circle Ritual Begins</strong><div>Circle: <strong>${cond.label}</strong> | Round 1 of ${ritual.totalRounds}</div><div><strong>${skill.label}</strong> Check (DC ${dc})</div><div class="fcr-chat-flavor"><em>"${skill.flavor}"</em></div></div>`, speaker: { alias: "Fey Circle" } });
    FCRSocket.emit("RITUAL_ROUND", { round: 1, skill: skill.skill, skillLabel: skill.label, flavor: skill.flavor, dc });
    this.render();
  }

  async _onResolveRound() {
    if (!game.user.isGM) return;
    const scene = canvas.scene;
    const ritual = RitualState.get(scene);
    if (!ritual || ritual.phase !== "ritual") return;
    const rolls = ritual.roundRolls;
    const successes = rolls.filter(r => r.success).length;
    const failures = rolls.filter(r => !r.success).length;
    const allFailed = failures > 0 && successes === 0;
    const majorityFailed = failures > successes;
    let gain = 0, msg = "";
    if (allFailed) { gain = 2; msg = "💔 <strong>Total failure!</strong> +2 Instability."; FCRAudio.playForAll("crack"); }
    else if (majorityFailed) { gain = 1; msg = "⚠ <strong>The circle wavers.</strong> +1 Instability."; FCRAudio.playForAll("crack"); }
    else { msg = "✦ <strong>The circle holds.</strong> The old magic stirs."; }
    ritual.instability += gain;
    const maxInst = game.settings.get(MODULE_ID, "maxInstability");
    if (ritual.instability >= maxInst) {
      ritual.phase = "complete";
      ritual.complication = { name: "Circle Collapse", text: "The circle shatters! Each participant takes 2d6 force damage. The circle's condition worsens." };
      await RitualState.set(scene, ritual);
      FCRAudio.stopHumLoop(); FCRAudio.playForAll("crack");
      await ChatMessage.implementation.create({ content: `<div class="fcr-chat fcr-chat-collapse">💥 <strong>CIRCLE COLLAPSE!</strong><div>The toadstools blacken and crack. 2d6 force damage to all. Circle condition worsens.</div></div>`, speaker: { alias: "Fey Circle" } });
      FCRSocket.emit("RITUAL_COLLAPSE", {}); this.render(); return;
    }
    const rollSum = rolls.map(r => `${r.success ? "✦" : "✗"} ${r.name}: ${r.total}`).join("<br/>");
    await ChatMessage.implementation.create({ content: `<div class="fcr-chat fcr-chat-result">${msg}<div style="margin-top:6px;">${rollSum}</div><div style="margin-top:4px;">Instability: ${"●".repeat(ritual.instability)}${"○".repeat(maxInst - ritual.instability)}</div></div>`, speaker: { alias: "Fey Circle" } });
    if (ritual.currentRound >= ritual.totalRounds) { ritual.ritualComplete = true; ritual.roundComplete = true; await RitualState.set(scene, ritual); this.render(); return; }
    ritual.currentRound += 1; ritual.roundRolls = []; ritual.roundComplete = false;
    await RitualState.set(scene, ritual);
    const si = Math.min(ritual.currentRound - 1, SKILL_SEQUENCE.length - 1);
    const skill = SKILL_SEQUENCE[si];
    const dc = game.settings.get(MODULE_ID, "ritualBaseDC") + CIRCLE_CONDITIONS[ritual.condition].dcMod + ritual.instability;
    await ChatMessage.implementation.create({ content: `<div class="fcr-chat fcr-chat-round">🍄 <strong>Round ${ritual.currentRound} of ${ritual.totalRounds}</strong> — <strong>${skill.label}</strong> (DC ${dc})<div class="fcr-chat-flavor"><em>"${skill.flavor}"</em></div></div>`, speaker: { alias: "Fey Circle" } });
    FCRSocket.emit("RITUAL_ROUND", { round: ritual.currentRound, skill: skill.skill, skillLabel: skill.label, flavor: skill.flavor, dc });
    this.render();
  }

  async _onCompleteRitual() {
    if (!game.user.isGM) return;
    const scene = canvas.scene;
    const ritual = RitualState.get(scene);
    if (!ritual) return;
    FCRAudio.stopHumLoop(); FCRAudio.playForAll("activate");
    let comp = null;
    if (ritual.instability >= 3) comp = MAJOR_COMPLICATIONS[Math.floor(Math.random() * MAJOR_COMPLICATIONS.length)];
    else if (ritual.instability >= 1) comp = MINOR_COMPLICATIONS[Math.floor(Math.random() * MINOR_COMPLICATIONS.length)];
    ritual.phase = "complete"; ritual.complication = comp;
    await RitualState.set(scene, ritual);
    let chat = `<div class="fcr-chat fcr-chat-activate">✦ <strong>The circle flares to life!</strong><div>Ancient magic surges through the ring of toadstools.</div>`;
    if (comp) chat += `<div style="margin-top:8px; border-left:3px solid #9966cc; padding-left:8px;"><strong>⚠ ${comp.name}</strong><div>${comp.text}</div></div>`;
    chat += `</div>`;
    await ChatMessage.implementation.create({ content: chat, speaker: { alias: "Fey Circle" } });
    FCRSocket.emit("RITUAL_COMPLETE", { complication: comp });
    this.render();
    // Trigger Umbra whisper
    this._triggerUmbraWhisper(ritual);
  }

  async _triggerUmbraWhisper(ritual) {
    if (!game.user.isGM) return;
    const cursedName = game.settings.get(MODULE_ID, "cursedPCName")?.trim();
    if (!cursedName) return;
    // Support actor ID or case-insensitive name
    const cursedActor = game.actors.get(cursedName)
      ?? game.actors.find(a => a.name.toLowerCase() === cursedName.toLowerCase());
    if (!cursedActor || cursedActor.getFlag(MODULE_ID, "hasBecome")) return;
    if (!ritual.participantIds.includes(cursedActor.id)) return;
    const ownerUser = game.users.find(u => !u.isGM && cursedActor.testUserPermission(u, "OWNER"));
    if (!ownerUser) return;
    const isCorrupted = ritual.condition === "corrupted";
    const dc = isCorrupted ? game.settings.get(MODULE_ID, "corruptResistDC") : game.settings.get(MODULE_ID, "umbraResistDC");
    FCRSocket.emit("UMBRA_WHISPER", { targetUserId: ownerUser.id, actorId: cursedActor.id, actorName: cursedActor.name, actorImg: cursedActor.img, dc, isCorrupted });
    if (isCorrupted) {
      await ChatMessage.implementation.create({ content: `<div class="fcr-chat fcr-chat-corrupt-pulse">The circle's corruption pulses. Everyone feels a cold presence watching from the other side.</div>`, speaker: { alias: "Fey Circle" } });
    }
  }

  async _onCancelRitual() {
    if (!game.user.isGM) return;
    await RitualState.clear(canvas.scene);
    FCRAudio.stopHumLoop(); FCRAudio.stopPlaylistMusic();
    FCRSocket.emit("RITUAL_CANCEL", {}); this.render();
  }

  async _onEndRitual() {
    if (!game.user.isGM) return;
    await RitualState.clear(canvas.scene);
    FCRAudio.stopPlaylistMusic();
    FCRSocket.emit("RITUAL_END", {}); this.render();
  }
}

/* ============================================================ */
/*  Player HUD (ApplicationV2)                                    */
/* ============================================================ */

class FCRPlayerHUD extends foundry.applications.api.HandlebarsApplicationMixin(foundry.applications.api.ApplicationV2) {
  static instance = null;
  static DEFAULT_OPTIONS = { id: "fcr-player-hud", classes: ["fcr-player-hud"], position: { width: 320, height: "auto" }, window: { title: "🍄 Fey Circle", resizable: false, minimizable: true } };
  static PARTS = { hud: { template: `modules/${MODULE_ID}/templates/circle-hud.hbs` } };
  static launch() { if (this.instance) this.instance.render(true); else { this.instance = new this(); this.instance.render(true); } }
  async close(options) { FCRPlayerHUD.instance = null; return super.close(options); }

  async _prepareContext() {
    const scene = canvas.scene;
    const ritual = RitualState.get(scene);
    if (!ritual || ritual.phase === "setup") return { active: false };
    const cond = CIRCLE_CONDITIONS[ritual.condition];
    const skillIdx = Math.min(Math.max(ritual.currentRound - 1, 0), SKILL_SEQUENCE.length - 1);
    const currentSkill = SKILL_SEQUENCE[skillIdx];
    const dc = game.settings.get(MODULE_ID, "ritualBaseDC") + cond.dcMod + ritual.instability;
    const maxInst = game.settings.get(MODULE_ID, "maxInstability");
    const pips = []; for (let i = 0; i < maxInst; i++) pips.push({ filled: i < ritual.instability, danger: i >= maxInst - 1 });
    const myActor = game.user.character ?? canvas.tokens.placeables.find(t => t.actor?.isOwner && t.actor?.hasPlayerOwner)?.actor ?? null;
    if (!myActor) console.warn("FCR | Player HUD: No actor found for user", game.user.name, "game.user.character:", game.user.character, "owned tokens:", canvas.tokens.placeables.filter(t => t.actor?.isOwner).map(t => t.actor?.name));
    const hasRolled = myActor ? ritual.roundRolls.some(r => r.actorId === myActor.id) : false;
    const myRoll = myActor ? ritual.roundRolls.find(r => r.actorId === myActor.id) : null;
    const inParticipants = myActor ? ritual.participantIds.includes(myActor.id) : false;
    if (myActor && !inParticipants) console.warn("FCR | Player HUD: Actor", myActor.name, "(", myActor.id, ") not in participantIds:", ritual.participantIds);
    const canRoll = ritual.phase === "ritual" && myActor && !hasRolled && inParticipants;
    return { active: true, condition: ritual.condition, conditionLabel: cond.label, isRitual: ritual.phase === "ritual", isComplete: ritual.phase === "complete", isCollapse: ritual.complication?.name === "Circle Collapse", currentRound: ritual.currentRound, totalRounds: ritual.totalRounds, skillName: currentSkill?.label ?? "Arcana", skillFlavor: currentSkill?.flavor ?? "", currentDC: dc, instabilityPips: pips, canRoll, hasRolled, rollTotal: myRoll?.total ?? 0, rollSuccess: myRoll?.success ?? false };
  }

  _onRender(context, options) {
    const html = this.element;
    if (!html) return;
    html.querySelectorAll("[data-action='rollSkill']").forEach(btn => btn.addEventListener("click", () => this._onRollSkill()));
  }

  async _onRollSkill() {
    const scene = canvas.scene;
    const ritual = RitualState.get(scene);
    if (!ritual || ritual.phase !== "ritual") return;
    const actor = game.user.character ?? canvas.tokens.placeables.find(t => t.actor?.isOwner && t.actor?.hasPlayerOwner)?.actor ?? null;
    if (!actor) { ui.notifications.warn("No character found! Set your default character in Player Configuration, or place your token on the scene."); return; }
    const skillIdx = Math.min(ritual.currentRound - 1, SKILL_SEQUENCE.length - 1);
    const skillKey = SKILL_SEQUENCE[skillIdx].skill;
    const skillLabel = SKILL_SEQUENCE[skillIdx].label;
    const cond = CIRCLE_CONDITIONS[ritual.condition];
    const dc = game.settings.get(MODULE_ID, "ritualBaseDC") + cond.dcMod + ritual.instability;
    const skillMap = { arc: "arcana", nat: "nature", prf: "performance", rel: "religion" };
    const fSkill = skillMap[skillKey] ?? "arcana";

    let rollTotal = 0;
    try {
      rollTotal = await _rollSkillForActor(actor, skillKey, fSkill, { label: skillLabel, dc });
      if (!rollTotal && rollTotal !== 0) return; // Cancelled
    } catch (e) {
      console.error("FCR | Player roll error:", e);
      return;
    }
    FCRSocket.emit("RITUAL_ROLL", { actorId: actor.id, name: actor.name, total: rollTotal, success: rollTotal >= dc, round: ritual.currentRound });
  }
}

/* ============================================================ */
/*  Umbra's Whisper Dialog                                        */
/* ============================================================ */

function _showUmbraWhisper(payload) {
  if (game.user.id !== payload.targetUserId) return;
  const el = document.createElement("div");
  el.id = "fcr-umbra-overlay";
  el.className = "fcr-umbra-overlay";
  el.innerHTML = `
    <div class="fcr-umbra-backdrop"></div>
    <div class="fcr-umbra-panel">
      <div class="fcr-umbra-tendrils"></div>
      <div class="fcr-umbra-portrait">
        <img src="${payload.actorImg}" alt="${payload.actorName}" class="fcr-umbra-portrait-img" />
        <div class="fcr-umbra-portrait-glow"></div>
      </div>
      <div class="fcr-umbra-text" id="fcr-umbra-text-container"></div>
      <div class="fcr-umbra-buttons" id="fcr-umbra-buttons" style="display:none;">
        <button type="button" class="fcr-btn fcr-btn-resist" id="fcr-umbra-resist">🛡️ Resist Her Curse<span class="fcr-btn-sub">Fight it. Hold on to who you are.</span></button>
        <button type="button" class="fcr-btn fcr-btn-reach" id="fcr-umbra-reach">🖐️ Reach Through<span class="fcr-btn-sub">Give in. Accept Umbra's curse. Become what she promised.</span></button>
      </div>
    </div>`;
  document.body.appendChild(el);
  FCRAudio.playForAll("whisper");
  const tc = document.getElementById("fcr-umbra-text-container");
  let delay = 500;
  UMBRA_DIALOG_TEXT.forEach((line) => {
    setTimeout(() => { const p = document.createElement("p"); p.className = "fcr-umbra-line"; p.innerHTML = `<em>${line}</em>`; tc.appendChild(p); requestAnimationFrame(() => p.classList.add("fcr-umbra-line-visible")); }, delay);
    delay += 2500;
  });
  setTimeout(() => { const b = document.getElementById("fcr-umbra-buttons"); if (b) { b.style.display = "flex"; b.classList.add("fcr-umbra-buttons-visible"); } }, delay + 500);
  setTimeout(() => {
    document.getElementById("fcr-umbra-resist")?.addEventListener("click", () => { _removeUmbraOverlay(); FCRSocket.emit("UMBRA_CHOICE", { actorId: payload.actorId, choice: "resist", dc: payload.dc }); });
    document.getElementById("fcr-umbra-reach")?.addEventListener("click", () => { _removeUmbraOverlay(); FCRSocket.emit("UMBRA_CHOICE", { actorId: payload.actorId, choice: "reach", dc: payload.dc }); });
  }, 100);
}
function _removeUmbraOverlay() { const el = document.getElementById("fcr-umbra-overlay"); if (el) { el.classList.add("fcr-umbra-fadeout"); setTimeout(() => el.remove(), 800); } }

/* ============================================================ */
/*  The Becoming — Full-Screen Cinematic                          */
/* ============================================================ */

function _showBecomingCinematic(payload) {
  const { actorName, actorImg } = payload;
  _removeBecomingScreen();
  const el = document.createElement("div");
  el.id = "fcr-becoming-screen";
  el.className = "fcr-becoming-screen";
  el.innerHTML = `
    <div class="fcr-becoming-backdrop"></div>
    <div class="fcr-becoming-tendrils"></div>
    <div class="fcr-becoming-content">
      <div class="fcr-becoming-text-container" id="fcr-becoming-text"></div>
      <div class="fcr-becoming-portrait-wrap" id="fcr-becoming-portrait" style="display:none;">
        <img src="${actorImg}" alt="${actorName}" class="fcr-becoming-portrait-img" />
        <div class="fcr-becoming-corruption-overlay"></div>
        <div class="fcr-becoming-portrait-glow"></div>
      </div>
      <div class="fcr-becoming-title-wrap" id="fcr-becoming-title" style="display:none;">
        <div class="fcr-becoming-main-title">THE BECOMING</div>
        <div class="fcr-becoming-subtitle">Mistress Umbra's pact is fulfilled.</div>
        <div class="fcr-becoming-name">${actorName} is no longer just ${actorName}.</div>
      </div>
      <div class="fcr-becoming-aftermath" id="fcr-becoming-aftermath" style="display:none;">
        <div class="fcr-becoming-aftermath-text">The circle closes. Your companion stands before you... changed.</div>
      </div>
    </div>
    <div class="fcr-becoming-dismiss" id="fcr-becoming-dismiss" style="display:none;">Click anywhere to dismiss</div>`;
  document.body.appendChild(el);
  const tc = document.getElementById("fcr-becoming-text");
  setTimeout(() => _addBecomingLine(tc, "The barrier shatters."), 1000);
  setTimeout(() => { const p = document.getElementById("fcr-becoming-portrait"); if (p) { p.style.display = "block"; p.classList.add("fcr-becoming-portrait-enter"); } }, 4000);
  setTimeout(() => _addBecomingLine(tc, `${actorName}'s skin darkens. Veins of violet light trace beneath the surface.`), 5000);
  setTimeout(() => { const o = el.querySelector(".fcr-becoming-corruption-overlay"); if (o) o.classList.add("fcr-becoming-corrupting"); }, 6000);
  setTimeout(() => _addBecomingLine(tc, "Their fingers lengthen. Their shadow twists into something with too many limbs."), 7500);
  setTimeout(() => _addBecomingLine(tc, "A second voice rises from their throat — older, colder, and laughing."), 10000);
  setTimeout(() => { if (tc) tc.innerHTML = ""; const t = document.getElementById("fcr-becoming-title"); if (t) { t.style.display = "block"; t.classList.add("fcr-becoming-title-enter"); } }, 13000);
  setTimeout(() => { const a = document.getElementById("fcr-becoming-aftermath"); if (a) { a.style.display = "block"; a.classList.add("fcr-becoming-aftermath-enter"); } const d = document.getElementById("fcr-becoming-dismiss"); if (d) d.style.display = "block"; el.addEventListener("click", () => _removeBecomingScreen()); }, 18000);
  setTimeout(() => _removeBecomingScreen(), 28000);
}
function _addBecomingLine(c, text) { if (!c) return; const p = document.createElement("p"); p.className = "fcr-becoming-line"; p.innerHTML = `<em>${text}</em>`; c.appendChild(p); requestAnimationFrame(() => p.classList.add("fcr-becoming-line-visible")); }
function _removeBecomingScreen() { const el = document.getElementById("fcr-becoming-screen"); if (el) { el.classList.add("fcr-becoming-fadeout"); setTimeout(() => el.remove(), 1500); } }

/* ============================================================ */
/*  GM Checklist & Transformation Application                     */
/* ============================================================ */

async function _showGMChecklist(actorId) {
  if (!game.user.isGM) return;
  const actor = game.actors.get(actorId);
  if (!actor) return;
  let html = `<div class="fcr-checklist" style="max-height:600px; overflow-y:auto;"><p>Select abilities for <strong>${actor.name}</strong>:</p>`;
  const cats = [
    { key: "combat", label: "🗡️ Combat" }, { key: "defense", label: "🛡️ Defense" },
    { key: "spells_atwill", label: "📖 At-Will Spells" }, { key: "spells_slotted", label: "📖 Slotted Spells" },
    { key: "stats", label: "📊 Stats" }, { key: "cosmetic", label: "🎭 Cosmetic" }
  ];
  for (const cat of cats) {
    const abilities = ARCHHAG_ABILITIES[cat.key];
    html += `<div style="margin-top:10px;"><strong>${cat.label}</strong></div>`;
    for (const ab of abilities) {
      html += `<label style="display:block;margin:3px 0;cursor:pointer;"><input type="checkbox" name="${ab.id}" checked style="margin-right:4px;"/><strong>${ab.label}</strong>${ab.desc ? ` — <span style="color:#999;font-size:0.85em;">${ab.desc}</span>` : ""}</label>`;
    }
  }
  html += `<div style="margin-top:14px;padding-top:10px;border-top:1px solid #555;"><strong>📖 Pact of Umbra — Spell Slots</strong>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-top:6px;">
      <label>1st: <input type="number" name="slots1" value="3" min="0" max="4" style="width:50px;"/></label>
      <label>2nd: <input type="number" name="slots2" value="2" min="0" max="4" style="width:50px;"/></label>
      <label>3rd: <input type="number" name="slots3" value="1" min="0" max="3" style="width:50px;"/></label>
      <label>4th: <input type="number" name="slots4" value="0" min="0" max="2" style="width:50px;"/></label>
      <label>5th: <input type="number" name="slots5" value="0" min="0" max="2" style="width:50px;"/></label>
    </div></div></div>`;

  // Use Dialog.prompt pattern — simpler and works on v12 and v13
  const result = await Dialog.wait({
    title: `🍄 The Becoming — ${actor.name}`,
    content: html,
    buttons: {
      apply: {
        icon: '<i class="fas fa-magic"></i>',
        label: "Apply Transformation",
        callback: (jq) => {
          // jQuery or HTMLElement depending on version
          const container = jq instanceof HTMLElement ? jq : jq[0];
          const checked = [];
          container.querySelectorAll("input[type='checkbox']:checked").forEach(cb => checked.push(cb.name));
          const slots = {};
          for (let i = 1; i <= 5; i++) slots[`slots${i}`] = parseInt(container.querySelector(`[name='slots${i}']`)?.value ?? "0");
          return { checked, slots };
        }
      },
      cancel: { icon: '<i class="fas fa-times"></i>', label: "Cancel", callback: () => null }
    },
    default: "apply",
    close: () => null
  });

  if (!result || !result.checked) return;
  await _applyTransformation(actor, result.checked, result.slots);
}

async function _applyTransformation(actor, checkedIds, slotConfig) {
  if (!actor) return;
  const applied = [];

  async function addFeat(name, desc, extra = {}) {
    await actor.createEmbeddedDocuments("Item", [{ name, type: "feat", img: "icons/magic/unholy/strike-body-life-soul-purple.webp", system: { description: { value: `<p>${desc}</p>` }, source: { custom: "Pact of Umbra" }, ...extra } }]);
    applied.push(name);
  }
  async function addEffect(label, changes) {
    await actor.createEmbeddedDocuments("ActiveEffect", [{ name: label, icon: "icons/magic/unholy/strike-body-life-soul-purple.webp", origin: `module.${MODULE_ID}`, changes, disabled: false }]);
    applied.push(label);
  }

  // Combat
  if (checkedIds.includes("spectralClaw")) {
    await actor.createEmbeddedDocuments("Item", [{ name: "Spectral Claw", type: "weapon", img: "icons/magic/unholy/strike-body-life-soul-purple.webp", system: { description: { value: "<p>Melee/Ranged. Knocks Large or smaller Prone on hit.</p>" }, actionType: "mwak", damage: { base: { formula: "3d6 + 7" } }, range: { value: 10, long: 60, units: "ft" }, ability: "cha", attack: { bonus: "7" }, properties: new Set(["mgc"]), source: { custom: "Pact of Umbra" } } }]);
    applied.push("Spectral Claw");
  }
  if (checkedIds.includes("cracklingWave")) await addFeat("Crackling Wave", "Action. DEX DC 22, 60ft Cone. 5d12 Lightning. Cursed on fail: no reactions.", { activation: { type: "action", cost: 1 } });
  if (checkedIds.includes("witchStrike")) await addFeat("Witch Strike", "Bonus Action. Cursed creatures within 60ft take 4d6 Lightning.", { activation: { type: "bonus" } });
  if (checkedIds.includes("multiattack")) await addFeat("Multiattack", "Two Spectral Claw attacks + Crackling Wave per turn.");

  // Defense
  if (checkedIds.includes("magicResistance")) await addFeat("Magic Resistance", "Advantage on saves vs spells and magical effects.");
  if (checkedIds.includes("legendaryResist")) {
    await actor.createEmbeddedDocuments("Item", [{ name: "Legendary Resistance", type: "feat", img: "icons/magic/defensive/shield-barrier-glowing-triangle-blue.webp", system: { description: { value: "<p>Choose to succeed a failed save. 1/long rest.</p>" }, uses: { value: 1, max: "1", per: "lr" }, source: { custom: "Pact of Umbra" } } }]);
    applied.push("Legendary Resistance (1/day)");
  }
  if (checkedIds.includes("spitefulEscape")) await addFeat("Spiteful Escape", "0 HP: teleport to demiplane (unless anathema within 30ft). Cursed creatures get disadvantage on checks/saves.");
  if (checkedIds.includes("resistColdFirePsy")) await addEffect("Resist: Cold, Fire, Psychic", [
    { key: "system.traits.dr.value", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "cold" },
    { key: "system.traits.dr.value", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "fire" },
    { key: "system.traits.dr.value", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "psychic" }
  ]);
  if (checkedIds.includes("immuneCharmFright")) await addEffect("Immune: Charmed, Frightened", [
    { key: "system.traits.ci.value", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "charmed" },
    { key: "system.traits.ci.value", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "frightened" }
  ]);

  // Stats
  if (checkedIds.includes("chaPlusTwo")) await addEffect("+2 Charisma (Pact of Umbra)", [{ key: "system.abilities.cha.value", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "2" }]);
  if (checkedIds.includes("conPlusTwo")) await addEffect("+2 Constitution (Pact of Umbra)", [{ key: "system.abilities.con.value", mode: CONST.ACTIVE_EFFECT_MODES.ADD, value: "2" }]);
  if (checkedIds.includes("truesight60")) await addFeat("Truesight 60ft", "See in magical darkness, invisible creatures, visual illusions, shapechangers, and into the Ethereal, within 60ft.");

  // Spells — at will
  const atWill = { detectThoughts: "Detect Thoughts", dimensionDoor: "Dimension Door", dispelMagic: "Dispel Magic", hypnoticPattern: "Hypnotic Pattern" };
  for (const [id, name] of Object.entries(atWill)) {
    if (!checkedIds.includes(id)) continue;
    const spell = await _findSpell(name);
    if (spell) { const d = spell.toObject(); d.system.preparation = { mode: "atwill", prepared: true }; d.system.ability = "cha"; await actor.createEmbeddedDocuments("Item", [d]); applied.push(`${name} (at will)`); }
    else await addFeat(`${name} (at will)`, `Cast ${name} at will. CHA-based, no material components.`);
  }

  // Spells — slotted
  const slotted = { massSuggestion: "Mass Suggestion", modifyMemory: "Modify Memory", planeShift: "Plane Shift", counterspell: "Counterspell" };
  for (const [id, name] of Object.entries(slotted)) {
    if (!checkedIds.includes(id)) continue;
    const spell = await _findSpell(name);
    if (spell) { const d = spell.toObject(); d.system.preparation = { mode: "prepared", prepared: true }; d.system.ability = "cha"; await actor.createEmbeddedDocuments("Item", [d]); applied.push(name); }
    else await addFeat(name, `Cast ${name} using Pact of Umbra slots. CHA-based.`);
  }
  if (checkedIds.includes("counterspell")) await addFeat("Tongue Twister (Reaction)", "Reaction: Counterspell. On failed save, target can't cast verbal spells and says the opposite of what they mean.", { activation: { type: "reaction" } });

  // Pact of Umbra feature + slots
  const hasSpells = Object.keys({ ...atWill, ...slotted }).some(id => checkedIds.includes(id));
  if (hasSpells) {
    await addFeat("Pact of Umbra", `<strong>Spellcasting (CHA).</strong> Slots: 1st: ${slotConfig.slots1} | 2nd: ${slotConfig.slots2} | 3rd: ${slotConfig.slots3} | 4th: ${slotConfig.slots4} | 5th: ${slotConfig.slots5}. Recover on long rest.`);
    try {
      const upd = {};
      for (let lvl = 1; lvl <= 5; lvl++) {
        const val = slotConfig[`slots${lvl}`] ?? 0;
        if (val > 0) { upd[`system.spells.spell${lvl}.max`] = (actor.system?.spells?.[`spell${lvl}`]?.max ?? 0) + val; upd[`system.spells.spell${lvl}.value`] = (actor.system?.spells?.[`spell${lvl}`]?.value ?? 0) + val; }
      }
      if (Object.keys(upd).length > 0) { await actor.update(upd); applied.push(`Spell slots: ${slotConfig.slots1}/${slotConfig.slots2}/${slotConfig.slots3}/${slotConfig.slots4}/${slotConfig.slots5}`); }
    } catch (e) { console.warn("FCR | Could not set spell slots:", e); }
  }

  // Cosmetic
  if (checkedIds.includes("alignmentShift")) applied.push("Alignment → Neutral Evil");
  if (checkedIds.includes("voiceChange")) applied.push("Voice Change");
  if (checkedIds.includes("shadowDistort")) applied.push("Shadow Distortion");

  // Flag
  await actor.setFlag(MODULE_ID, "hasBecome", true);
  await actor.setFlag(MODULE_ID, "pactSlots", slotConfig);

  const summary = applied.map(a => `• ${a}`).join("<br/>");
  await ChatMessage.implementation.create({ content: `<div class="fcr-chat fcr-chat-gm-summary">🍄 <strong>The Becoming — Applied</strong><div style="margin-top:6px;"><strong>${actor.name}</strong>:</div><div style="margin-top:4px;font-size:0.9em;">${summary}</div></div>`, speaker: { alias: "Fey Circle" }, whisper: [game.user.id] });
  ui.notifications.info(`Becoming complete. ${applied.length} abilities applied to ${actor.name}.`);
}

async function _findSpell(name) {
  for (const packId of ["dnd5e.spells", "dnd5e.spells-srd"]) {
    const pack = game.packs.get(packId);
    if (!pack) continue;
    const idx = pack.index.find(e => e.name.toLowerCase() === name.toLowerCase());
    if (idx) return pack.getDocument(idx._id);
  }
  for (const pack of game.packs) {
    if (pack.documentName !== "Item") continue;
    try { const idx = pack.index.find(e => e.name.toLowerCase() === name.toLowerCase() && e.type === "spell"); if (idx) return pack.getDocument(idx._id); } catch (e) { /* */ }
  }
  return null;
}

/* ============================================================ */
/*  Circle Manager Dialog                                         */
/* ============================================================ */

async function _showCircleManager() {
  if (!game.user.isGM) return;
  const scene = canvas.scene;
  if (!scene) return;
  const circles = CircleManager.getCircles(scene);
  let content = `<div style="min-height:80px;"><p>Circles in <strong>${scene.name}</strong>:</p>`;
  if (circles.length === 0) content += `<p style="color:#999;">None yet.</p>`;
  for (const c of circles) {
    const cond = CIRCLE_CONDITIONS[c.condition];
    content += `<div style="display:flex;align-items:center;gap:6px;margin:4px 0;padding:4px;border:1px solid #444;border-radius:4px;"><span style="color:${cond.color};font-size:1.2em;">${cond.icon}</span><span style="flex:1;"><strong>${c.name}</strong></span><select data-cid="${c.id}" class="fcr-cond-sel" style="width:90px;">${Object.entries(CIRCLE_CONDITIONS).map(([k, v]) => `<option value="${k}" ${k === c.condition ? "selected" : ""}>${v.label}</option>`).join("")}</select><button type="button" class="fcr-ritual-btn" data-cid="${c.id}" style="font-size:0.8em;">▶</button><button type="button" class="fcr-del-btn" data-cid="${c.id}" style="font-size:0.8em;color:#c44;">✖</button></div>`;
  }
  content += `<hr style="margin:10px 0;"/><div style="display:flex;gap:6px;"><input type="text" id="fcr-new-name" placeholder="Name..." style="flex:1;"/><select id="fcr-new-cond" style="width:90px;">${Object.entries(CIRCLE_CONDITIONS).map(([k, v]) => `<option value="${k}">${v.label}</option>`).join("")}</select><button type="button" id="fcr-add-btn" style="font-size:0.8em;">+ Add</button></div></div>`;
  new Dialog({
    title: "🍄 Circle Manager",
    content,
    buttons: { close: { label: "Close" } },
    default: "close",
    render: (jq) => {
      const html = jq instanceof HTMLElement ? jq : jq[0] ?? jq;
      html.querySelector("#fcr-add-btn")?.addEventListener("click", async () => {
        const name = html.querySelector("#fcr-new-name")?.value || "Circle";
        const cond = html.querySelector("#fcr-new-cond")?.value || "dormant";
        const cx = canvas.stage?.pivot?.x ?? 0, cy = canvas.stage?.pivot?.y ?? 0;
        await CircleManager.addCircle(scene, cx, cy, cond, name);
        _showCircleManager();
      });
      html.querySelectorAll(".fcr-del-btn").forEach(b => b.addEventListener("click", async () => { await CircleManager.removeCircle(scene, b.dataset.cid); _showCircleManager(); }));
      html.querySelectorAll(".fcr-cond-sel").forEach(s => s.addEventListener("change", async () => { await CircleManager.updateCircle(scene, s.dataset.cid, { condition: s.value }); }));
      html.querySelectorAll(".fcr-ritual-btn").forEach(b => b.addEventListener("click", async () => { await _startRitualForCircle(b.dataset.cid); }));
    }
  }).render(true);
}

async function _startRitualForCircle(circleId) {
  if (!game.user.isGM) return;
  const scene = canvas.scene;
  const circle = CircleManager.getCircle(scene, circleId);
  if (!circle) return;
  const participants = canvas.tokens.placeables.filter(t => t.actor?.hasPlayerOwner).map(t => t.actor.id);
  if (participants.length === 0) { ui.notifications.warn("No PC tokens on scene!"); return; }
  const state = RitualState.create(circleId, circle.condition, [...new Set(participants)]);
  await RitualState.set(scene, state);
  FCRTracker.launch();
  FCRSocket.emit("RITUAL_START", { circleId, condition: circle.condition, circleName: circle.name });
}

/* ============================================================ */
/*  Socket Handlers                                               */
/* ============================================================ */

function _registerSocketHandlers() {
  FCRSocket.on("RITUAL_START", () => { if (!game.user.isGM) FCRPlayerHUD.launch(); });
  FCRSocket.on("RITUAL_ROUND", () => { if (FCRPlayerHUD.instance) FCRPlayerHUD.instance.render(); if (FCRTracker.instance) FCRTracker.instance.render(); });
  FCRSocket.on("RITUAL_ROLL", async (p) => {
    if (!game.user.isGM) return;
    const scene = canvas.scene;
    const ritual = RitualState.get(scene);
    if (!ritual || ritual.phase !== "ritual") return;
    if (ritual.roundRolls.some(r => r.actorId === p.actorId)) return;
    ritual.roundRolls.push({ actorId: p.actorId, name: p.name, total: p.total, success: p.success });
    if (ritual.roundRolls.length >= ritual.participantIds.length) ritual.roundComplete = true;
    await RitualState.set(scene, ritual);
    FCRSocket.emit("REFRESH_UI", {});
  });
  FCRSocket.on("RITUAL_COMPLETE", () => { if (FCRPlayerHUD.instance) FCRPlayerHUD.instance.render(); });
  FCRSocket.on("RITUAL_COLLAPSE", () => { FCRAudio.playForAll("crack"); if (FCRPlayerHUD.instance) FCRPlayerHUD.instance.render(); });
  FCRSocket.on("RITUAL_CANCEL", () => { if (FCRPlayerHUD.instance) FCRPlayerHUD.instance.close(); });
  FCRSocket.on("RITUAL_END", () => { if (FCRPlayerHUD.instance) FCRPlayerHUD.instance.close(); });
  FCRSocket.on("UMBRA_WHISPER", (p) => _showUmbraWhisper(p));
  FCRSocket.on("UMBRA_CHOICE", async (p) => {
    if (!game.user.isGM) return;
    const actor = game.actors.get(p.actorId);
    if (!actor) return;
    if (p.choice === "reach") {
      await ChatMessage.implementation.create({ content: `<div class="fcr-chat fcr-chat-umbra"><strong>${actor.name}</strong> reaches through...<div style="color:#9966cc;margin-top:4px;"><em>They've given in to Umbra's curse.</em></div></div>`, speaker: { alias: "Fey Circle" }, whisper: [game.user.id] });
      _triggerBecoming(actor);
    } else {
      const wisMod = actor.system?.abilities?.wis?.mod ?? 0;
      const roll = new Roll(`1d20 + ${wisMod}`); await roll.evaluate();
      await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `<div class="fcr-chat"><strong>WIS Save vs Umbra (DC ${p.dc})</strong></div>`, whisper: [game.user.id, ...game.users.filter(u => u.isGM).map(u => u.id)] });
      if (roll.total >= p.dc) {
        await ChatMessage.implementation.create({ content: `<div class="fcr-chat">✦ <strong>${actor.name}</strong> resists.<div style="color:#c4a96a;margin-top:4px;"><em>The warmth recedes. Umbra's fingers slip away. For now.</em></div></div>`, speaker: { alias: "Fey Circle" }, whisper: [game.user.id] });
      } else {
        await ChatMessage.implementation.create({ content: `<div class="fcr-chat">💀 <strong>${actor.name}</strong> fails to resist...<div style="color:#9966cc;margin-top:4px;"><em>Their hand moves on its own. They can't let go.</em></div></div>`, speaker: { alias: "Fey Circle" }, whisper: [game.user.id] });
        _triggerBecoming(actor);
      }
    }
  });
  FCRSocket.on("BECOMING", (p) => _showBecomingCinematic(p));
  FCRSocket.on("REFRESH_UI", () => { if (FCRTracker.instance) FCRTracker.instance.render(); if (FCRPlayerHUD.instance) FCRPlayerHUD.instance.render(); });
}

function _triggerBecoming(actor) {
  FCRAudio.playForAll("becoming");
  FCRSocket.emit("BECOMING", { actorId: actor.id, actorName: actor.name, actorImg: actor.img });
  setTimeout(() => _showGMChecklist(actor.id), 20000);
}

/* ============================================================ */
/*  Module Init                                                   */
/* ============================================================ */

Hooks.once("init", () => {
  const s = (k, o) => game.settings.register(MODULE_ID, k, o);
  s("cursedPCName", { name: "Cursed PC Name", hint: "Actor name (case-insensitive) or Actor ID of the PC bound to Umbra's curse.", scope: "world", config: true, type: String, default: "" });
  s("ritualBaseDC", { name: "Ritual Base DC", hint: "Base DC for ritual checks.", scope: "world", config: true, type: Number, default: 13 });
  s("maxInstability", { name: "Max Instability", hint: "Instability causing collapse.", scope: "world", config: true, type: Number, default: 5, range: { min: 3, max: 10, step: 1 } });
  s("umbraResistDC", { name: "Umbra Resist DC", hint: "WIS save DC at normal circles.", scope: "world", config: true, type: Number, default: 12 });
  s("corruptResistDC", { name: "Corrupted Resist DC", hint: "WIS save DC at corrupted circles.", scope: "world", config: true, type: Number, default: 14 });
  s("enableAudio", { name: "Enable Audio", scope: "client", config: true, type: Boolean, default: true });
  s("playlistName", { name: "Ritual Playlist", hint: "Foundry playlist for ritual music.", scope: "world", config: true, type: String, default: "" });
  s("playlistSong", { name: "Ritual Song", hint: "Specific track.", scope: "world", config: true, type: String, default: "" });
});

Hooks.once("ready", () => {
  console.log("FCR | Fey Circle Ritual System ready.");
  FCRSocket.init();
  _registerSocketHandlers();

  // Reset function for the cursed PC
  async function _resetBecoming() {
    const cursedName = game.settings.get(MODULE_ID, "cursedPCName")?.trim();
    if (!cursedName) { ui.notifications.warn("No cursed PC set in settings!"); return; }
    const actor = game.actors.get(cursedName) ?? game.actors.find(a => a.name.toLowerCase() === cursedName.toLowerCase());
    if (!actor) { ui.notifications.warn("Cursed actor not found!"); return; }
    await actor.unsetFlag(MODULE_ID, "hasBecome");
    await actor.unsetFlag(MODULE_ID, "pactSlots");
    // Remove all Pact of Umbra items
    const toDelete = actor.items.filter(i => i.system?.source?.custom === "Pact of Umbra").map(i => i.id);
    if (toDelete.length > 0) await actor.deleteEmbeddedDocuments("Item", toDelete);
    // Remove Pact of Umbra active effects
    const effectsToDelete = actor.effects.filter(e => e.origin === `module.${MODULE_ID}`).map(e => e.id);
    if (effectsToDelete.length > 0) await actor.deleteEmbeddedDocuments("ActiveEffect", effectsToDelete);
    ui.notifications.info(`Reset ${actor.name}: removed ${toDelete.length} items, ${effectsToDelete.length} effects, cleared Becoming flag.`);
  }

  const mod = game.modules.get(MODULE_ID);
  if (mod) mod.api = { FCRTracker, FCRPlayerHUD, CircleManager, RitualState, FCRAudio, FCRSocket, showCircleManager: _showCircleManager, triggerBecoming: _triggerBecoming, showGMChecklist: _showGMChecklist, resetBecoming: _resetBecoming, MODULE_ID };
});

// Scene control button — v13 compatible
Hooks.on("getSceneControlButtons", (controls) => {
  if (!game.user.isGM) return;
  // v13: controls is a flat array of SceneControlTool objects
  // We push a new tool directly
  try {
    controls.push({
      name: "feyCircleManager",
      title: "Fey Circle Manager",
      icon: "fas fa-circle-notch",
      visible: game.user.isGM,
      button: true,
      onChange: () => _showCircleManager(),
      onClick: () => _showCircleManager()
    });
  } catch (e) {
    // v12 fallback: controls is grouped
    try {
      const tokenGroup = controls.find(c => c.name === "token");
      if (tokenGroup?.tools) {
        tokenGroup.tools.push({ name: "feyCircleManager", title: "Fey Circle Manager", icon: "fas fa-circle-notch", button: true, onClick: () => _showCircleManager() });
      }
    } catch (e2) { console.warn("FCR | Could not add scene control button.", e2); }
  }
});

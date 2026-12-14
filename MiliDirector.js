/**
 * MiliDirector — Natural-language Action Command Parser, Spoken Voice-Command Listener,
 * and Cutscene Timeline Sequencer for Mili 3D.
 */

const STORAGE_CUTSCENES_KEY = 'mili_saved_cutscenes_v1';

function extractCount(clause) {
  const wordCounts = { once: 1, twice: 2, two: 2, three: 3, four: 4 };
  for (const [w, n] of Object.entries(wordCounts)) {
    if (new RegExp(`\\b${w}\\b`, 'i').test(clause)) return n;
  }
  const m = clause.match(/\b([1-5])\s*(?:x|times?|flips?|backflips?|spins?|jumps?)\b/i);
  if (m) return Number(m[1]);
  return 1;
}

function extractDuration(clause) {
  const m = clause.match(/\bfor\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)\b/i);
  if (m) return Math.max(0.6, Math.min(10, Number(m[1])));
  return null;
}

/**
 * Parses a natural-language instruction (typed or spoken) such as
 * "walk around and do a flip" or "say Home run, backflip, and celebrate"
 * into executable 3D choreography steps.
 */
export function parseActionCommand(rawInput) {
  const text = (rawInput || '').trim();
  if (!text) return [];

  // Preserve quoted speech while splitting multi-step clauses
  const quotes = [];
  const masked = text.replace(/"([^"]+)"|'([^']+)'/g, (_, a, b) => {
    const idx = quotes.length;
    quotes.push(a || b);
    return `__Q${idx}__`;
  });

  const rawClauses = masked
    .split(/\s*(?:,|;|\band\s+then\b|\bthen\b|\band\b)\s*/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const steps = [];
  let movedOffCenter = false;

  for (const rawClause of rawClauses) {
    const clause = rawClause.replace(/__Q(\d+)__/g, (_, i) => `"${quotes[Number(i)]}"`);
    const lower = clause.toLowerCase();
    const customDur = extractDuration(lower);
    const count = extractCount(lower);

    // 1. Speech directive: "say ..." or "speak ..."
    const sayMatch = clause.match(/^(?:say|speak|tell\s+(?:them|me|everyone))\s+(.+)$/i);
    if (sayMatch) {
      const spoken = sayMatch[1].replace(/^["']|["']$/g, '').trim();
      if (spoken) {
        const est = Math.max(1.5, Math.min(6.0, spoken.split(/\s+/).length * 0.45 + 0.7));
        steps.push({
          type: 'speak',
          text: spoken,
          state: 'talk',
          duration: customDur || est,
          label: `Say "${spoken.slice(0, 28)}"`,
        });
        continue;
      }
    }

    // 2. Outfit / Look changes (Hats, Eyewear, Neckwear/Cape, Held Props, Tzitzis & Colorways)
    let didLook = false;
    const lookStep = { type: 'look', duration: 0.35 };
    const lookParts = [];

    const hatChecks = [
      ['backwardCap', /\b(?:backwards?\s*cap|cap\s*backwards?)\b/],
      ['velvetKippah', /\b(?:velvet\s*kippah|black\s*kippah|black\s*yarmulk[ae])\b/],
      ['yarmulka', /\b(?:yarmulk[ae]|kippah?)\b/],
      ['crown', /\b(?:crown|king|royal\s*hat)\b/],
      ['topHat', /\b(?:top\s*hat|magic\s*hat|gentleman\s*hat)\b/],
      ['propellerBeanie', /\b(?:propeller|spinner\s*hat)\b/],
      ['partyHat', /\b(?:party\s*hat|birthday\s*hat|cone\s*hat)\b/],
      ['chefHat', /\b(?:chef\s*hat|toque|cook\s*hat)\b/],
      ['beanie', /\b(?:beanie|knit\s*hat|winter\s*hat|pom\s*hat)\b/],
      ['headband', /\b(?:headband|sweatband)\b/],
      ['none', /\b(?:no\s+hat|take\s+off\s+(?:the\s+)?hat|remove\s+hat|hat\s+off)\b/],
      ['cap', /\b(?:cap\s+on|hat\s+on|baseball\s+cap|wear\s+hat|regular\s+cap)\b/],
    ];
    for (const [id, re] of hatChecks) {
      if (re.test(lower)) {
        lookStep.headwear = id;
        lookParts.push(`Hat: ${id}`);
        didLook = true;
        break;
      }
    }

    const eyeChecks = [
      ['none', /\b(?:take\s+off|remove|no)\b.*\b(?:shades|sunglasses|glasses)\b|\b(?:shades|sunglasses|glasses)\s+off\b/],
      ['star', /\b(?:star\s*(?:shades|glasses))\b/],
      ['round', /\b(?:round|scholar|nerd)\s*glasses\b/],
      ['shades', /\b(?:shades|sunglasses|glasses)\b/],
    ];
    let matchedEyeWord = false;
    for (const [id, re] of eyeChecks) {
      if (re.test(lower)) {
        lookStep.eyewear = id;
        lookStep.eyewearAnimate = true;
        matchedEyeWord = true;
        didLook = true;
        break;
      }
    }
    if (/\b(?:on\s+(?:top\s+of\s+)?(?:his\s+|the\s+)?head|push\s+(?:them\s+|shades\s+|glasses\s+)?up|forehead|shades\s+up|glasses\s+up)\b/.test(lower)) {
      lookStep.eyewearPose = 'head';
      lookStep.eyewearAnimate = true;
      lookStep.duration = 1.05;
      lookParts.push('Shades On Head');
      didLook = true;
    } else if (matchedEyeWord) {
      if (lookStep.eyewear === 'none') {
        lookStep.eyewearPose = 'none';
        lookParts.push('Take Off Shades');
      } else {
        lookStep.eyewearPose = 'eyes';
        lookParts.push(`Wear ${lookStep.eyewear}`);
      }
      lookStep.duration = 1.05;
    } else if (/\b(?:pull\s+(?:shades\s+|glasses\s+)?down|over\s+(?:his\s+)?eyes|shades\s+down|glasses\s+down)\b/.test(lower)) {
      lookStep.eyewearPose = 'eyes';
      lookStep.eyewearAnimate = true;
      lookStep.duration = 1.05;
      lookParts.push('Shades On Eyes');
      didLook = true;
    }

    const neckChecks = [
      ['cape', /\b(?:cape|hero\s*cape|superhero)\b/],
      ['bowtie', /\b(?:bow\s*tie|bowtie)\b/],
      ['medal', /\b(?:medal|gold\s*medal)\b/],
      ['none', /\b(?:no\s*cape|remove\s*cape|no\s*neckwear)\b/],
    ];
    for (const [id, re] of neckChecks) {
      if (re.test(lower)) {
        lookStep.neckwear = id;
        lookParts.push(`Wear: ${id}`);
        didLook = true;
        break;
      }
    }

    const propChecks = [
      ['trophy', /\b(?:trophy|cup)\b/],
      ['mic', /\b(?:microphone|mic)\b/],
      ['flag', /\b(?:flag|pennant|banner)\b/],
      ['megaphone', /\b(?:megaphone|bullhorn)\b/],
      ['goldenBall', /\b(?:golden\s*ball|gold\s*baseball|golden\s*baseball)\b/],
      ['none', /\b(?:no\s*prop|drop\s*bat|hide\s*bat|no\s*bat)\b/],
      ['bat', /\b(?:hold\s*bat|baseball\s*bat|equip\s*bat)\b/],
    ];
    for (const [id, re] of propChecks) {
      if (re.test(lower)) {
        lookStep.prop = id;
        lookParts.push(`Prop: ${id}`);
        didLook = true;
        break;
      }
    }

    if (/\b(?:tzitzis|tzitzit)\b/.test(lower)) {
      const off = /\b(?:off|hide|remove)\b/.test(lower);
      lookStep.tzitzis = !off;
      lookParts.push(off ? 'Hide Tzitzis' : 'Show Tzitzis');
      didLook = true;
    }

    const colorChecks = [
      ['crimson', /\b(?:red|crimson)\b/],
      ['royal', /\b(?:royal|blue)\b/],
      ['emerald', /\b(?:green|emerald)\b/],
      ['obsidian', /\b(?:black|dark|obsidian)\b/],
      ['ice', /\b(?:white|ice|silver)\b/],
      ['classic', /\b(?:classic|default|navy|gold)\b/],
    ];
    if (/\b(?:shoes?|sneakers?|cap|hat|colors?|colorway|outfit)\b/.test(lower)) {
      for (const [id, re] of colorChecks) {
        if (re.test(lower)) {
          lookStep.colorPreset = id;
          lookParts.push(`Color: ${id}`);
          didLook = true;
          break;
        }
      }
    }

    if (didLook) {
      lookStep.label = lookParts.join(' · ');
      steps.push(lookStep);
      // Allow clauses that combine wearing an accessory AND doing a pose (unless only look was given)
      if (!/\b(?:flip|backflip|spin|jump|walk|run|celebrate|win|wave|swing|slide|duck)\b/.test(lower)) {
        continue;
      }
    }

    // 3. Stage Locomotion ("walk around", "run around", "walk left/right/forward/back")
    if (/\b(?:run|sprint|jog)\b.*\b(?:around|circle|stage|lap|loop)\b|\b(?:circle|lap)\b.*\brun\b/.test(lower)) {
      movedOffCenter = true;
      steps.push({
        type: 'circle',
        state: 'run',
        radius: 1.28,
        speed: 2.1,
        duration: customDur || 3.2,
        label: 'Run Around Stage',
      });
      continue;
    }
    if (/\b(?:walk|stroll|wander|roam|pace|patrol)\b.*\b(?:around|circle|stage|lap|loop)\b|\b(?:walk|stroll)\b$/.test(lower)) {
      movedOffCenter = true;
      steps.push({
        type: 'circle',
        state: 'walk',
        radius: 1.15,
        speed: 1.35,
        duration: customDur || 3.8,
        label: 'Walk Around Stage',
      });
      continue;
    }
    if (/\b(?:walk|run|go|move|step)\b.*\bleft\b/.test(lower)) {
      movedOffCenter = true;
      const isRun = /\brun\b/.test(lower);
      steps.push({
        type: 'move',
        state: isRun ? 'run' : 'walk',
        target: [-1.18, 0.12],
        duration: customDur || 1.4,
        label: isRun ? 'Run Left' : 'Walk Left',
      });
      continue;
    }
    if (/\b(?:walk|run|go|move|step)\b.*\bright\b/.test(lower)) {
      movedOffCenter = true;
      const isRun = /\brun\b/.test(lower);
      steps.push({
        type: 'move',
        state: isRun ? 'run' : 'walk',
        target: [1.18, 0.12],
        duration: customDur || 1.4,
        label: isRun ? 'Run Right' : 'Walk Right',
      });
      continue;
    }
    if (/\b(?:walk|run|go|move|step|come)\b.*\b(?:forward|front|closer|here)\b/.test(lower)) {
      movedOffCenter = true;
      steps.push({
        type: 'move',
        state: 'walk',
        target: [0, 1.15],
        duration: customDur || 1.4,
        label: 'Walk Forward',
      });
      continue;
    }
    if (/\b(?:walk|run|go|move|step)\b.*\b(?:back|backward|away)\b/.test(lower)) {
      movedOffCenter = true;
      steps.push({
        type: 'move',
        state: 'walk',
        target: [0, -0.95],
        duration: customDur || 1.4,
        label: 'Walk Back',
      });
      continue;
    }
    if (/\b(?:return|center|middle|home)\b/.test(lower)) {
      movedOffCenter = false;
      steps.push({ type: 'returnHome', state: 'walk', duration: 1.2, label: 'Return to Center' });
      continue;
    }

    // 4. Acrobatics & Poses
    const addRepeated = (stepFactory) => {
      for (let i = 0; i < count; i++) steps.push(stepFactory());
    };

    if (/\bback\s*flip\b/.test(lower)) {
      addRepeated(() => ({
        type: 'pose',
        state: 'backflip',
        duration: customDur || 1.35,
        sfx: 'flip',
        label: 'Backflip',
      }));
      continue;
    }
    if (/\b(?:front\s*flip|flip|somersault|do\s+a\s+trick)\b/.test(lower)) {
      addRepeated(() => ({
        type: 'pose',
        state: 'flip',
        duration: customDur || 1.35,
        sfx: 'flip',
        label: 'Front Flip',
      }));
      continue;
    }
    if (/\b(?:spin|twirl|360|turn\s+around)\b/.test(lower)) {
      addRepeated(() => ({
        type: 'pose',
        state: 'spin',
        duration: customDur || 1.05,
        sfx: 'flip',
        label: '360° Spin',
      }));
      continue;
    }
    if (/\b(?:jump|bounce|hop|leap)\b/.test(lower)) {
      addRepeated(() => ({
        type: 'pose',
        state: 'jump',
        duration: customDur || 1.25,
        sfx: 'jump',
        label: 'Jump',
      }));
      continue;
    }
    if (/\b(?:slide|duck|crouch|dodge)\b/.test(lower)) {
      steps.push({
        type: 'pose',
        state: 'slide',
        duration: customDur || 1.15,
        sfx: 'flip',
        label: 'Runner Slide',
      });
      continue;
    }
    if (/\b(?:swing|bat|hit|home\s*run|homerun)\b/.test(lower)) {
      steps.push({
        type: 'pose',
        state: 'swing',
        duration: customDur || 1.65,
        sfx: 'homerun',
        confetti: true,
        label: 'Bat Swing + Confetti',
      });
      continue;
    }
    if (/\b(?:celebrate|dance|party|cheer|confetti|fireworks)\b/.test(lower)) {
      steps.push({
        type: 'pose',
        state: 'celebrate',
        duration: customDur || 2.2,
        sfx: 'fanfare',
        confetti: true,
        label: 'Celebrate + Confetti',
      });
      continue;
    }
    if (/\b(?:win|victory|hype|fist\s*pump)\b/.test(lower)) {
      steps.push({
        type: 'pose',
        state: 'win',
        duration: customDur || 2.0,
        sfx: 'fanfare',
        confetti: true,
        label: 'Hyped Win',
      });
      continue;
    }
    if (/\b(?:wave|hello|hi|greet)\b/.test(lower)) {
      steps.push({ type: 'pose', state: 'wave', duration: customDur || 2.0, label: 'Wave Hi' });
      continue;
    }
    if (/\b(?:laugh|giggle|chuckle|funny)\b/.test(lower)) {
      steps.push({ type: 'pose', state: 'laugh', duration: customDur || 1.8, label: 'Laugh' });
      continue;
    }
    if (/\b(?:think|skeptical|hmm|bruh|wonder)\b/.test(lower)) {
      steps.push({ type: 'pose', state: 'skeptical', duration: customDur || 2.2, label: 'Think' });
      continue;
    }
    if (/\b(?:oops|miss|flinch|uh\s*oh|fail)\b/.test(lower)) {
      steps.push({ type: 'pose', state: 'oops', duration: customDur || 1.5, sfx: 'oops', label: 'Oops' });
      continue;
    }
    if (/\b(?:poke|squish|boop)\b/.test(lower)) {
      steps.push({ type: 'poke', duration: 0.9, sfx: 'poke', label: 'Squish Poke' });
      continue;
    }
    if (/\b(?:run|sprint)\b/.test(lower)) {
      movedOffCenter = true;
      steps.push({
        type: 'circle',
        state: 'run',
        radius: 1.25,
        speed: 2.0,
        duration: customDur || 2.8,
        label: 'Run Around Stage',
      });
      continue;
    }
    if (/\b(?:talk|chat|speak)\b/.test(lower)) {
      steps.push({ type: 'pose', state: 'talk', duration: customDur || 2.0, label: 'Talk' });
      continue;
    }
    if (/\b(?:hero|thumbs?\s*up|cool\s*pose)\b/.test(lower)) {
      steps.push({ type: 'pose', state: 'heroBat', duration: customDur || 2.0, label: 'Hero Bat Pose' });
      continue;
    }
    if (/\b(?:idle|stand|chill|rest|relax)\b/.test(lower)) {
      steps.push({ type: 'pose', state: 'idle', duration: customDur || 1.6, label: 'Cool Idle' });
    }
  }

  if (movedOffCenter && steps.length > 0 && steps[steps.length - 1].type !== 'returnHome') {
    steps.push({ type: 'returnHome', state: 'walk', duration: 1.15, label: 'Return to Center' });
  }

  return steps;
}

/**
 * Runtime choreography sequencer + SpeechRecognition voice command controller.
 */
export class MiliDirector {
  constructor({ rig, animator, voiceEngine, soundFX, confetti, onStateSync, onStepChange, onComplete } = {}) {
    this.rig = rig;
    this.animator = animator;
    this.voiceEngine = voiceEngine;
    this.soundFX = soundFX;
    this.confetti = confetti;
    this.onStateSync = onStateSync || (() => {});
    this.onStepChange = onStepChange || (() => {});
    this.onComplete = onComplete || (() => {});

    this.queue = [];
    this.activeIndex = -1;
    this.stepTime = 0;
    this.loop = false;
    this.running = false;
    this._stepEntered = false;
    this._circleAngle = 0;

    this.savedCutscenes = this._loadCutscenes();
  }

  _loadCutscenes() {
    try {
      const raw = localStorage.getItem(STORAGE_CUTSCENES_KEY);
      if (!raw) return this._defaultCutscenes();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length ? parsed : this._defaultCutscenes();
    } catch {
      return this._defaultCutscenes();
    }
  }

  _defaultCutscenes() {
    return [
      {
        id: 'cs_walk_flip',
        name: 'Stroll & Backflip Finale',
        steps: [
          { type: 'pose', state: 'wave', duration: 1.5, label: 'Wave Hi' },
          { type: 'circle', state: 'walk', radius: 1.15, speed: 1.4, duration: 3.4, label: 'Walk Around' },
          { type: 'pose', state: 'backflip', duration: 1.35, sfx: 'flip', label: 'Backflip' },
          { type: 'pose', state: 'celebrate', duration: 2.0, sfx: 'fanfare', confetti: true, label: 'Celebrate + Confetti' },
          { type: 'returnHome', state: 'walk', duration: 1.0, label: 'Return Center' },
        ],
      },
      {
        id: 'cs_homerun',
        name: 'Home Run Celebration',
        steps: [
          { type: 'speak', text: 'Watch this pitch!', state: 'talk', duration: 1.8, label: 'Say "Watch this pitch!"' },
          { type: 'pose', state: 'swing', duration: 1.65, sfx: 'homerun', confetti: true, label: 'Home Run Swing' },
          { type: 'pose', state: 'spin', duration: 1.05, sfx: 'flip', label: '360° Spin' },
          { type: 'pose', state: 'win', duration: 2.0, sfx: 'fanfare', confetti: true, label: 'Victory Dance' },
        ],
      },
    ];
  }

  _persistCutscenes() {
    try {
      localStorage.setItem(STORAGE_CUTSCENES_KEY, JSON.stringify(this.savedCutscenes));
    } catch {
      // ignore storage limits
    }
  }

  saveCutscene(name, steps) {
    if (!steps?.length) return null;
    const cs = {
      id: `cs_${Date.now()}`,
      name: (name || `Routine #${this.savedCutscenes.length + 1}`).trim().slice(0, 40),
      steps: steps.map((s) => ({ ...s })),
    };
    this.savedCutscenes.unshift(cs);
    if (this.savedCutscenes.length > 10) this.savedCutscenes.length = 10;
    this._persistCutscenes();
    return cs;
  }

  deleteCutscene(id) {
    this.savedCutscenes = this.savedCutscenes.filter((c) => c.id !== id);
    this._persistCutscenes();
  }

  runCommand(rawText) {
    const steps = parseActionCommand(rawText);
    if (!steps.length) return { ok: false, steps: [] };
    this.playSequence(steps, { loop: false });
    return { ok: true, steps };
  }

  playSequence(steps, { loop = false } = {}) {
    if (!steps?.length) return;
    this.queue = steps.map((s) => ({ ...s }));
    this.activeIndex = 0;
    this.stepTime = 0;
    this.loop = Boolean(loop);
    this.running = true;
    this._stepEntered = false;
    this._circleAngle = 0;
  }

  stop({ resetPose = false } = {}) {
    this.running = false;
    this.activeIndex = -1;
    this.stepTime = 0;
    this.animator?.resetStageTransform();
    if (resetPose) {
      this.animator?.setState('heroBat');
      this.onStateSync('heroBat');
    }
    this.onComplete();
  }

  /**
   * Starts one-shot browser SpeechRecognition so the user can speak a command like "walk around and do a flip".
   */
  listenVoiceCommand({ onTranscript, onError, onEnd } = {}) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      onError?.('Voice recognition is not supported in this browser — type your command below!');
      return null;
    }

    const rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalTranscript = '';

    rec.onresult = (ev) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) finalTranscript += res[0].transcript + ' ';
        else interim += res[0].transcript;
      }
      onTranscript?.((finalTranscript + interim).trim(), Boolean(finalTranscript.trim()));
    };

    rec.onerror = (ev) => {
      onError?.(ev.error === 'not-allowed' ? 'Microphone permission was denied.' : `Voice error: ${ev.error}`);
    };

    rec.onend = () => {
      const cmd = finalTranscript.trim();
      onEnd?.(cmd);
    };

    rec.start();
    return rec;
  }

  update(rawDt) {
    if (!this.running || this.activeIndex < 0 || this.activeIndex >= this.queue.length) return;
    const dt = Math.min(Math.max(rawDt, 0), 0.05) * (this.animator?.timeScale || 1);
    const step = this.queue[this.activeIndex];

    if (!this._stepEntered) {
      this._stepEntered = true;
      this.stepTime = 0;
      this.onStepChange(this.activeIndex, step, this.queue);

      if (step.type === 'look') {
        if (step.headwear !== undefined) this.rig?.setHeadwear(step.headwear);
        if (step.eyewearAnimate && this.animator) {
          const targetPose = step.eyewear === 'none' ? 'none' : (step.eyewearPose || 'eyes');
          this.animator.triggerEyewearGesture({ eyewear: step.eyewear, targetPose });
        } else {
          if (step.eyewear !== undefined) this.rig?.setEyewear(step.eyewear);
          if (step.eyewearPose !== undefined) this.rig?.setEyewearPose(step.eyewearPose);
        }
        if (step.neckwear !== undefined) this.rig?.setNeckwear(step.neckwear);
        if (step.prop !== undefined) this.rig?.setProp(step.prop);
        if (typeof step.tzitzis === 'boolean') this.rig?.setTzitzis(step.tzitzis);
        if (step.colorPreset) this.rig?.setColorPreset(step.colorPreset);
        this.onStateSync(this.animator?.state, step);
      } else if (step.type === 'poke') {
        this.animator?.triggerPoke();
      } else if (step.state) {
        this.animator?.setState(step.state);
        this.onStateSync(step.state);
      }

      if (step.sfx) {
        this.soundFX?.play(step.sfx);
      }
      if (step.confetti) {
        const rx = this.rig?.root?.position?.x || 0;
        const rz = this.rig?.root?.position?.z || 0;
        this.confetti?.burst([rx, 2.2, rz + 0.15], 110);
      }
      if (step.type === 'speak' && step.text) {
        this.voiceEngine?.speakText(step.text, {
          pitch: this.voiceEngine.playbackPitchRate || 1.08,
          rate: 1.04,
        });
      } else if (step.type === 'voiceClip' && step.clipId) {
        const clip = this.voiceEngine?.getClips().find((c) => c.id === step.clipId);
        if (clip) {
          this.voiceEngine.playClip(clip, { playbackRate: this.voiceEngine.playbackPitchRate || 1.08 });
        }
      }
    }

    // Continuous locomotion steering during circle/move/returnHome steps
    if (step.type === 'circle') {
      const speed = step.speed || (step.state === 'run' ? 2.1 : 1.35);
      const radius = step.radius || 1.15;
      this._circleAngle += speed * dt;
      // Smoothly ramp out to radius & back in near end
      const u = Math.min(1, this.stepTime / Math.max(0.2, step.duration || 3.4));
      const ramp = Math.sin(Math.min(1, u * 4) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - u) * 4) * Math.PI * 0.5);
      const r = radius * ramp;
      const x = Math.sin(this._circleAngle) * r;
      const z = (1 - Math.cos(this._circleAngle)) * r * 0.55;
      const vx = Math.cos(this._circleAngle) * speed * r;
      const vz = Math.sin(this._circleAngle) * speed * r * 0.55;
      const yaw = Math.atan2(vx, vz);
      this.animator?.setStageTransform(x, z, yaw);
    } else if (step.type === 'move' && Array.isArray(step.target)) {
      const [tx, tz] = step.target;
      const dx = tx - (this.animator?.worldPos?.x || 0);
      const dz = tz - (this.animator?.worldPos?.y || 0);
      const yaw = Math.hypot(dx, dz) > 0.08 ? Math.atan2(dx, dz) : 0;
      this.animator?.setStageTransform(tx, tz, yaw);
    } else if (step.type === 'returnHome') {
      const dx = -(this.animator?.worldPos?.x || 0);
      const dz = -(this.animator?.worldPos?.y || 0);
      const dist = Math.hypot(dx, dz);
      const yaw = dist > 0.16 ? Math.atan2(dx, dz) : 0;
      this.animator?.setStageTransform(0, 0, yaw);
    }

    this.stepTime += dt;
    const dur = step.duration || 1.5;
    if (this.stepTime >= dur) {
      this.activeIndex++;
      this._stepEntered = false;
      if (this.activeIndex >= this.queue.length) {
        if (this.loop) {
          this.activeIndex = 0;
        } else {
          this.stop({ resetPose: true });
        }
      }
    }
  }
}

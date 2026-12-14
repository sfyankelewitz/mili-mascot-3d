import * as THREE from 'three';
import { DampedHarmonicSpring } from './suspenders.js';

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Volume-preserving squash-and-stretch helper:
 * scale.y is inversely coupled to scale.x and scale.z (sx * sy * sz === 1).
 */
export function volumePreservingScale(sy) {
  const safeY = clamp(sy, 0.72, 1.38);
  const xz = 1 / Math.sqrt(safeY);
  return [xz, safeY, xz];
}

export const ANIMATION_STATES = [
  { id: 'heroBat', label: 'Hero Bat', loopDuration: 3.2, description: 'Confident bat lean & thumbs up' },
  { id: 'idle', label: 'Cool Idle', loopDuration: 3.0, description: 'Natural breathing & swagger bounce' },
  { id: 'wave', label: 'Wave Hi', loopDuration: 2.0, description: 'Friendly open-hand wave' },
  { id: 'jump', label: 'Jump / Bounce', loopDuration: 1.25, description: 'Crouch, launch, hang-time & squash landing' },
  { id: 'celebrate', label: 'Celebrate', loopDuration: 1.5, description: 'Joyful victory dance & fist pumps' },
  { id: 'talk', label: 'Talk / Quip', loopDuration: 2.2, description: 'Animated mouth speech & hand gestures' },
  { id: 'run', label: 'Game Run', loopDuration: 0.72, description: 'Full athletic game sprint cycle' },
  { id: 'win', label: 'Hyped Win', loopDuration: 1.5, description: 'Celebration hops & fist pumps' },
  { id: 'swing', label: 'Bat Swing', loopDuration: 1.6, description: 'Wind-up & home-run follow-through' },
  { id: 'laugh', label: 'Laugh', loopDuration: 1.6, description: 'Crescent eyes & belly chuckle' },
  { id: 'skeptical', label: 'Bruh / Think', loopDuration: 2.8, description: 'Half-lidded eyebrow raise smirk' },
  { id: 'oops', label: 'Oops / Miss', loopDuration: 1.4, description: 'Funny flinch & shrug reaction' },
  { id: 'walk', label: 'Walk Stroll', loopDuration: 0.96, description: 'Natural jaunty mascot walk' },
  { id: 'flip', label: 'Front Flip', loopDuration: 1.35, description: 'Crouch, tucked 360° flip & landing' },
  { id: 'backflip', label: 'Backflip', loopDuration: 1.35, description: 'Explosive tucked 360° backflip' },
  { id: 'spin', label: '360° Spin', loopDuration: 1.05, description: 'Snappy mid-hop 360° victory twirl' },
  { id: 'slide', label: 'Runner Slide', loopDuration: 0.95, description: 'Low Subway/Mario duck & power slide' },
];

const STATE_ALIASES = {
  bounce: 'jump',
  happy: 'celebrate',
  speak: 'talk',
  hello: 'wave',
  stroll: 'walk',
  wander: 'walk',
  frontflip: 'flip',
  somersault: 'flip',
  trick: 'backflip',
  twirl: 'spin',
  turn: 'spin',
  duck: 'slide',
  crouch: 'slide',
  dodge: 'slide',
};

export function resolveStateId(state) {
  if (!state) return 'heroBat';
  const normalized = STATE_ALIASES[state] || state;
  const exists = ANIMATION_STATES.some((s) => s.id === normalized);
  return exists ? normalized : 'idle';
}

/**
 * Creates a clean neutral pose structure so pose blending and GLB baking share identical math.
 */
function createNeutralPose() {
  return {
    pelvisPos: [0, 0.84, 0],
    pelvisRot: [0, 0, 0],
    torsoPos: [0, 0.78, 0],
    torsoRot: [0, 0, 0],
    torsoScale: [1, 1, 1],
    capOffsetRot: [0, 0, 0],
    capOffsetY: 0,

    // Face (warm, cheerful, non-scary Pixar default)
    eyeGaze: [0, 0], // [yaw, pitch]
    upperLidL: -0.78,
    upperLidR: -0.78,
    lowerLidL: 0.72,
    lowerLidR: 0.72,
    browPosY: [0.015, 0.015],
    browRotZ: [-0.04, 0.04],
    morphs: [0.85, 0, 0.06, 0, 0], // smile, smirk, openLaugh, oh, frown
    teethScaleY: 0.72,
    lowerTeethScaleY: 0,
    tongueScale: 0.4,

    // Arms (palm-forward +Z rest convention: thumb sits on outer side sign * +X, fingers curl -X into +Z palm)
    armL: { shoulder: [-0.06, 0, -0.22], elbow: [-0.32, 0, 0.08], hand: [0, 1.05, 0], thumbZ: 0.72, thumbMidZ: -0.15, indexCurl: 0.45, otherCurl: 0.55 },
    armR: { shoulder: [-0.06, 0, 0.22], elbow: [-0.32, 0, -0.08], hand: [0, -1.05, 0], thumbZ: 0.72, thumbMidZ: -0.15, indexCurl: 0.45, otherCurl: 0.55 },

    // Legs: hip [x,y,z], kneeX, ankle [x,y,z]
    legL: { hip: [-0.04, 0.06, -0.04], kneeX: 0.08, ankle: [-0.04, 0, 0.03] },
    legR: { hip: [-0.04, -0.06, 0.04], kneeX: 0.08, ankle: [-0.04, 0, -0.03] },

    // Bat: mode 'hidden' | 'groundLean' | 'handR'
    batMode: 'hidden',
    batPos: [-1.05, 0, 0.24],
    batRot: [0.05, 0.2, -0.12],
  };
}

/**
 * Pure deterministic pose evaluator for any state and loop time `t` (seconds).
 * Used both for real-time blended animation AND for baking AnimationClips into .glb!
 */
export function evaluateStatePose(state, t, options = {}) {
  const p = createNeutralPose();
  const showBat = options.showBat ?? true;

  if (state === 'idle') {
    const w = (Math.PI * 2) / 3.0;
    const breath = Math.sin(w * t);
    const bounce = Math.sin(w * 2 * t);
    const sway = Math.sin(w * t);

    p.pelvisPos = [sway * 0.035, 0.84 + bounce * 0.024, 0];
    p.pelvisRot = [0, sway * 0.06, -sway * 0.03];
    p.torsoRot = [0.03 + breath * 0.025, -sway * 0.04, sway * 0.035];
    p.torsoScale = volumePreservingScale(1 + bounce * 0.022);

    p.legL = { hip: [-0.08 - bounce * 0.06, 0.10, -0.06], kneeX: 0.14 + bounce * 0.10, ankle: [-0.06 - bounce * 0.04, 0, 0.05] };
    p.legR = { hip: [-0.08 - bounce * 0.06, -0.10, 0.06], kneeX: 0.14 + bounce * 0.10, ankle: [-0.06 - bounce * 0.04, 0, -0.05] };

    // Palms rotated inward toward hips, thumbs forward, relaxed soft fingers
    p.armL = {
      shoulder: [-0.08 + sway * 0.07, 0.05, -0.26 - breath * 0.03],
      elbow: [-0.42 + breath * 0.06, 0, 0.10],
      hand: [0, 1.15, 0.06],
      thumbZ: 0.72,
      thumbMidZ: -0.18,
      indexCurl: 0.42,
      otherCurl: 0.52,
    };
    p.armR = {
      shoulder: [-0.08 - sway * 0.07, -0.05, 0.26 + breath * 0.03],
      elbow: [-0.42 - breath * 0.06, 0, -0.10],
      hand: [0, -1.15, -0.06],
      thumbZ: 0.72,
      thumbMidZ: -0.18,
      indexCurl: 0.42,
      otherCurl: 0.52,
    };

    p.morphs = [0.88, 0, 0.08, 0, 0];
    p.browPosY = [0.022 + Math.sin(w * t * 0.5) * 0.010, 0.022 + Math.sin(w * t * 0.5) * 0.010];
    p.browRotZ = [-0.04, 0.04];
    p.upperLidL = -0.80;
    p.upperLidR = -0.80;
    p.lowerLidL = 0.68;
    p.lowerLidR = 0.68;
    p.teethScaleY = 0.74;
    p.lowerTeethScaleY = 0;
  } else if (state === 'heroBat') {
    const w = (Math.PI * 2) / 3.2;
    const breath = Math.sin(w * t);
    const micro = Math.sin(w * 2 * t);

    // Leaning smoothly onto the bat on viewer's left (-X), right leg planted, left leg crossed casually
    p.pelvisPos = [-0.05, 0.84 + breath * 0.014, 0];
    p.pelvisRot = [0.02, -0.08, 0.05];
    p.torsoRot = [0.04 + breath * 0.015, 0.06, 0.07 + micro * 0.012];
    p.torsoScale = volumePreservingScale(0.99 + breath * 0.015);

    p.legR = { hip: [-0.06, -0.14, 0.08], kneeX: 0.12, ankle: [-0.06, 0, -0.08] };
    p.legL = { hip: [-0.42, 0.24, 0.28], kneeX: 0.68, ankle: [-0.26, -0.06, -0.10] };

    // Left arm (-X) rests cleanly on bat/prop when equipped, or rests naturally by hip when prop is hidden
    p.armL = showBat
      ? {
          shoulder: [-0.52, 0.44, -0.78 - breath * 0.02],
          elbow: [-1.18, 0.10, -0.22],
          hand: [0.34, 0.12, 0.05],
          thumbZ: 0.62,
          thumbMidZ: -0.18,
          indexCurl: 0.62,
          otherCurl: 0.72,
        }
      : {
          shoulder: [-0.08, 0.05, -0.28 - breath * 0.02],
          elbow: [-0.46 + breath * 0.04, 0, 0.12],
          hand: [0, 1.15, 0.06],
          thumbZ: 0.72,
          thumbMidZ: -0.18,
          indexCurl: 0.42,
          otherCurl: 0.52,
        };

    // Right arm (+X) raised into a clean, anatomically natural upright Thumbs-Up!
    // Cumulative Z = 0.84 + 0.73 + 0.0 = 1.57 (90°): thumb (+X local) points straight UP (+Y world)!
    p.armR = {
      shoulder: [0.22, -0.18, 0.84 + breath * 0.03],
      elbow: [0.26, -0.30, 0.73],
      hand: [0.0, -0.32, 0.0],
      thumbZ: 1.48,
      thumbMidZ: -0.06,
      indexCurl: 2.15,
      otherCurl: 2.25,
    };

    // Warm, happy, welcoming hero smile with bright friendly eyes
    p.morphs = [0.92, 0.06, 0.12, 0, 0];
    p.browPosY = [0.026 + breath * 0.008, 0.024 + breath * 0.008];
    p.browRotZ = [-0.06, 0.05];
    p.upperLidL = -0.80;
    p.upperLidR = -0.79;
    p.lowerLidL = 0.66;
    p.lowerLidR = 0.66;
    p.teethScaleY = 0.78;
    p.lowerTeethScaleY = 0;
    p.tongueScale = 0.45;

    if (showBat) {
      p.batMode = 'groundLean';
      p.batPos = [-1.20, 1.484, 0.56];
      p.batRot = [-0.05, 0.12, Math.PI - 0.12];
    }
  } else if (state === 'run') {
    const w = (Math.PI * 2) / 0.72;
    const phase = w * t;
    const stride = Math.sin(phase);
    const hop = Math.abs(Math.cos(phase));
    const liftL = Math.max(0, Math.sin(phase));
    const liftR = Math.max(0, -Math.sin(phase));

    p.pelvisPos = [0, 0.76 + hop * 0.15, 0];
    p.pelvisRot = [0.12, stride * 0.16, stride * 0.05];
    p.torsoRot = [0.22, -stride * 0.14, -stride * 0.05];
    p.torsoScale = volumePreservingScale(1 + hop * 0.05);
    p.capOffsetRot = [-0.08 + hop * 0.08, 0, 0];

    const footRollL = clamp(stride * 0.34, -0.28, 0.28);
    const footRollR = clamp(-stride * 0.34, -0.28, 0.28);
    p.legL = {
      hip: [-stride * 0.82 - 0.15, 0, -0.04],
      kneeX: 0.25 + liftL * 0.95 + (stride < 0 ? 0.35 : 0),
      ankle: [stride * 0.28 - liftL * 0.26 - footRollL * 0.35, 0, 0],
    };
    p.legR = {
      hip: [stride * 0.82 - 0.15, 0, 0.04],
      kneeX: 0.25 + liftR * 0.95 + (stride > 0 ? 0.35 : 0),
      ankle: [-stride * 0.28 - liftR * 0.26 - footRollR * 0.35, 0, 0],
    };

    p.armL = {
      shoulder: [stride * 0.85, 0.1, -0.28],
      elbow: [-1.15 - stride * 0.25, 0, 0.08],
      hand: [0, 1.05, 0],
      thumbZ: 0.55,
      thumbMidZ: -0.55,
      indexCurl: 1.55,
      otherCurl: 1.65,
    };
    p.armR = {
      shoulder: [-stride * 0.85, -0.1, 0.28],
      elbow: [-1.15 + stride * 0.25, 0, -0.08],
      hand: [0, -1.05, 0],
      thumbZ: 0.55,
      thumbMidZ: -0.55,
      indexCurl: 1.55,
      otherCurl: 1.65,
    };

    p.morphs = [0.85, 0, 0.20, 0, 0];
    p.browPosY = [0.02, 0.02];
    p.browRotZ = [0.05, -0.05];
    p.teethScaleY = 0.78;
    p.lowerTeethScaleY = 0;
  } else if (state === 'jump') {
    const u = (t % 1.25) / 1.25;
    let py = 0.84;
    let crouch = 0;
    let air = 0;
    let sy = 1;
    let pitch = 0;

    if (u < 0.22) {
      const k = Math.sin((u / 0.22) * Math.PI * 0.5);
      crouch = k;
      py = 0.84 - k * 0.21;
      sy = 1 - k * 0.17;
      pitch = k * 0.20;
    } else if (u < 0.36) {
      const k = (u - 0.22) / 0.14;
      const arc = (u - 0.22) / 0.52;
      air = Math.sin(arc * Math.PI);
      py = 0.84 + air * 0.94;
      const launchStretch = Math.sin(k * Math.PI * 0.85);
      sy = 1 + launchStretch * 0.16;
      pitch = -0.14 * launchStretch;
    } else if (u < 0.60) {
      const arc = (u - 0.22) / 0.52;
      air = Math.sin(arc * Math.PI);
      py = 0.84 + air * 0.94;
      const apexRelax = Math.cos(((u - 0.48) / 0.12) * Math.PI * 0.5);
      sy = 1 + Math.max(0, apexRelax) * 0.035;
      pitch = -0.06 * air;
    } else if (u < 0.74) {
      const arc = (u - 0.22) / 0.52;
      air = Math.sin(arc * Math.PI);
      const d = (u - 0.60) / 0.14;
      py = 0.84 + air * 0.94;
      sy = 1 + Math.sin(d * Math.PI * 0.8) * 0.11;
      pitch = 0.08 * d;
    } else {
      const l = (u - 0.74) / 0.26;
      const impact = Math.sin(Math.min(1, l * 1.35) * Math.PI) * Math.exp(-l * 1.4);
      crouch = impact * 0.95;
      py = 0.84 - impact * 0.20;
      sy = 1 - impact * 0.18;
      pitch = impact * 0.18;
    }

    p.pelvisPos = [0, py, 0];
    p.torsoScale = volumePreservingScale(sy);
    p.torsoRot = [pitch, 0, 0];
    p.capOffsetY = air * 0.04;
    p.capOffsetRot = [-air * 0.16 + crouch * 0.08, 0, 0];

    p.legL = {
      hip: [-crouch * 0.65 - air * 0.55, 0.08, -0.06 - air * 0.12],
      kneeX: crouch * 1.15 + air * 0.95,
      ankle: [-crouch * 0.48 + air * 0.35, 0, 0],
    };
    p.legR = {
      hip: [-crouch * 0.65 - air * 0.40, -0.08, 0.06 + air * 0.12],
      kneeX: crouch * 1.15 + air * 0.75,
      ankle: [-crouch * 0.48 + air * 0.35, 0, 0],
    };

    p.armL = {
      shoulder: [crouch * 0.45 + air * 0.35, 0, -0.35 - air * 1.65],
      elbow: [-0.35 + air * 0.15, 0, -air * 0.35],
      hand: [0, 0.45, 0],
      thumbZ: 0.78,
      thumbMidZ: -0.10,
      indexCurl: 0.20,
      otherCurl: 0.28,
    };
    p.armR = {
      shoulder: [crouch * 0.45 + air * 0.35, 0, 0.35 + air * 1.65],
      elbow: [-0.35 + air * 0.15, 0, air * 0.35],
      hand: [0, -0.45, 0],
      thumbZ: 0.78,
      thumbMidZ: -0.10,
      indexCurl: 0.20,
      otherCurl: 0.28,
    };

    p.morphs = [0.75, 0, air * 0.55, crouch * 0.35, 0];
    p.upperLidL = -0.82 - air * 0.05;
    p.upperLidR = -0.82 - air * 0.05;
    p.browPosY = [air * 0.045, air * 0.045];
    p.teethScaleY = 0.80;
    p.lowerTeethScaleY = 0;
    p.tongueScale = 0.65;
  } else if (state === 'win') {
    const w = (Math.PI * 2) / 0.75;
    const hop = Math.abs(Math.sin(w * t));
    const alt = Math.sin(w * t);

    p.pelvisPos = [alt * 0.06, 0.80 + hop * 0.26, 0];
    p.pelvisRot = [0, alt * 0.16, alt * 0.06];
    p.torsoRot = [-0.08 - hop * 0.08, -alt * 0.1, alt * 0.06];
    p.torsoScale = volumePreservingScale(1 + hop * 0.06);
    p.capOffsetY = hop * 0.035;
    p.capOffsetRot = [-hop * 0.14, 0, alt * 0.08];

    p.legL = {
      hip: [-0.15 - Math.max(0, alt) * 0.45, 0.12, -0.10],
      kneeX: 0.28 + Math.max(0, alt) * 0.65,
      ankle: [-0.12 + Math.max(0, alt) * 0.2, 0, 0],
    };
    p.legR = {
      hip: [-0.15 - Math.max(0, -alt) * 0.45, -0.12, 0.10],
      kneeX: 0.28 + Math.max(0, -alt) * 0.65,
      ankle: [-0.12 + Math.max(0, -alt) * 0.2, 0, 0],
    };

    // Joyful raised victory fist pumps in V!
    p.armL = {
      shoulder: [0.30, 0.15, -1.95 - alt * 0.24],
      elbow: [0.22, 0.15, -0.45 + alt * 0.20],
      hand: [0, 0.45, 0],
      thumbZ: 0.65,
      thumbMidZ: -0.55,
      indexCurl: 1.75,
      otherCurl: 1.85,
    };
    p.armR = {
      shoulder: [0.30, -0.15, 1.95 - alt * 0.24],
      elbow: [0.22, -0.15, 0.45 + alt * 0.20],
      hand: [0, -0.45, 0],
      thumbZ: 0.65,
      thumbMidZ: -0.55,
      indexCurl: 1.75,
      otherCurl: 1.85,
    };

    p.morphs = [0.85, 0, 0.65, 0, 0];
    p.browPosY = [0.04, 0.04];
    p.upperLidL = -0.80;
    p.upperLidR = -0.80;
    p.lowerLidL = 0.52;
    p.lowerLidR = 0.52;
    p.teethScaleY = 0.88;
    p.lowerTeethScaleY = 0;
    p.tongueScale = 0.82;
  } else if (state === 'swing') {
    const u = (t % 1.6) / 1.6;
    let twist = 0;
    let armSwing = 0;
    let lean = 0;

    if (u < 0.35) {
      const k = Math.sin((u / 0.35) * Math.PI * 0.5);
      twist = -0.75 * k;
      armSwing = -0.7 * k;
      lean = 0.08 * k;
    } else if (u < 0.56) {
      const k = (u - 0.35) / 0.21;
      const ease = 1 - Math.pow(1 - k, 3);
      twist = -0.75 + 1.65 * ease;
      armSwing = -0.7 + 1.95 * ease;
      lean = 0.08 - 0.24 * ease;
    } else {
      const k = (u - 0.56) / 0.44;
      const easeOut = Math.pow(k, 2);
      twist = 0.90 * (1 - easeOut);
      armSwing = 1.25 * (1 - easeOut);
      lean = -0.16 * (1 - easeOut);
    }

    p.pelvisPos = [0, 0.80, 0];
    p.pelvisRot = [0.06, twist * 0.55, 0];
    p.torsoRot = [lean, twist * 0.65, -twist * 0.08];

    p.legL = { hip: [-0.24, 0.18, -0.18], kneeX: 0.42, ankle: [-0.16, 0, 0.10] };
    p.legR = { hip: [-0.22, -0.18, 0.18], kneeX: 0.38, ankle: [-0.16, 0, -0.10] };

    p.armR = {
      shoulder: [-0.65, -0.35 + armSwing * 0.75, 0.55],
      elbow: [-0.95 + Math.abs(armSwing) * 0.25, 0.3, -0.2],
      hand: [0.35, -0.3, -0.3],
      thumbZ: 0.65,
      thumbMidZ: -0.50,
      indexCurl: 1.75,
      otherCurl: 1.85,
    };
    p.armL = {
      shoulder: [-0.52, 0.4 + armSwing * 0.55, -0.42],
      elbow: [-0.88, -0.25, 0.2],
      hand: [0.1, 0.2, 0],
      thumbZ: 0.65,
      thumbMidZ: -0.45,
      indexCurl: 1.55,
      otherCurl: 1.65,
    };

    if (showBat) {
      p.batMode = 'handR';
    }
    p.morphs = [0.75, 0.25, u > 0.36 && u < 0.7 ? 0.45 : 0, 0, 0];
    p.browRotZ = [0.10, -0.10];
    p.teethScaleY = 0.82;
    p.lowerTeethScaleY = 0;
  } else if (state === 'celebrate') {
    const w = (Math.PI * 2) / 0.75;
    const bounce = Math.abs(Math.sin(w * t));
    const sway = Math.sin(w * 0.5 * t);

    p.pelvisPos = [sway * 0.07, 0.81 + bounce * 0.22, 0];
    p.pelvisRot = [0, sway * 0.20, sway * 0.08];
    p.torsoRot = [-0.09 - bounce * 0.07, -sway * 0.12, sway * 0.08];
    p.torsoScale = volumePreservingScale(1 + (bounce - 0.35) * 0.11);
    p.capOffsetY = bounce * 0.032;
    p.capOffsetRot = [-bounce * 0.12, 0, sway * 0.09];

    p.legL = {
      hip: [-0.14 - Math.max(0, sway) * 0.36, 0.14, -0.10],
      kneeX: 0.24 + Math.max(0, sway) * 0.55,
      ankle: [-0.10 + Math.max(0, sway) * 0.18, 0, 0],
    };
    p.legR = {
      hip: [-0.14 - Math.max(0, -sway) * 0.36, -0.14, 0.10],
      kneeX: 0.24 + Math.max(0, -sway) * 0.55,
      ankle: [-0.10 + Math.max(0, -sway) * 0.18, 0, 0],
    };

    p.armL = {
      shoulder: [0.34, 0.18, -2.08 - bounce * 0.18],
      elbow: [0.18, 0.12, -0.42 + Math.cos(w * t) * 0.18],
      hand: [0, 0.35, 0],
      thumbZ: 0.65,
      thumbMidZ: -0.52,
      indexCurl: 1.65,
      otherCurl: 1.75,
    };
    p.armR = {
      shoulder: [0.34, -0.18, 2.08 + bounce * 0.18],
      elbow: [0.18, -0.12, 0.42 - Math.cos(w * t) * 0.18],
      hand: [0, -0.35, 0],
      thumbZ: 0.65,
      thumbMidZ: -0.52,
      indexCurl: 1.65,
      otherCurl: 1.75,
    };

    p.morphs = [0.90, 0, 0.72, 0, 0];
    p.browPosY = [0.045, 0.045];
    p.browRotZ = [-0.08, 0.08];
    p.upperLidL = -0.82;
    p.upperLidR = -0.82;
    p.lowerLidL = 0.50;
    p.lowerLidR = 0.50;
    p.teethScaleY = 0.90;
    p.lowerTeethScaleY = 0;
    p.tongueScale = 0.85;
  } else if (state === 'talk') {
    const w = (Math.PI * 2) / 2.2;
    const gesture = Math.sin(w * t);
    const nod = Math.sin(w * 2 * t);
    const syllableA = Math.max(0, Math.sin(t * 14.5));
    const syllableB = Math.max(0, Math.cos(t * 9.2));
    const mouthOpen = clamp(syllableA * 0.65 + syllableB * 0.35, 0, 1);

    p.pelvisPos = [gesture * 0.028, 0.84 + Math.abs(nod) * 0.015, 0];
    p.pelvisRot = [0, gesture * 0.08, -gesture * 0.025];
    p.torsoRot = [0.04 + nod * 0.045, gesture * 0.06, gesture * 0.04];
    p.torsoScale = volumePreservingScale(1 + nod * 0.018);

    p.legL = { hip: [-0.08, 0.10, -0.06], kneeX: 0.14, ankle: [-0.06, 0, 0.05] };
    p.legR = { hip: [-0.08, -0.10, 0.06], kneeX: 0.14, ankle: [-0.06, 0, -0.05] };

    p.armL = {
      shoulder: [-0.26 + gesture * 0.14, 0.12, -0.34],
      elbow: [-0.88 - gesture * 0.18, -0.15, 0.18],
      hand: [-0.22, 0.45, 0.08],
      thumbZ: 0.65,
      thumbMidZ: -0.15,
      indexCurl: 0.25,
      otherCurl: 0.35,
    };
    p.armR = {
      shoulder: [-0.34 - gesture * 0.16, -0.15, 0.38],
      elbow: [-0.94 + gesture * 0.18, 0.2, -0.22],
      hand: [-0.25, -0.45, -0.1],
      thumbZ: 0.65,
      thumbMidZ: -0.15,
      indexCurl: 0.22,
      otherCurl: 0.30,
    };

    p.morphs = [0.68 - mouthOpen * 0.20, 0.08, mouthOpen * 0.65, syllableB * 0.28, 0];
    p.browPosY = [0.024 + syllableA * 0.020, 0.022 + syllableB * 0.018];
    p.browRotZ = [-0.05, 0.05];
    p.teethScaleY = 0.65 + mouthOpen * 0.25;
    p.lowerTeethScaleY = 0;
    p.tongueScale = 0.35 + mouthOpen * 0.55;
  } else if (state === 'wave') {
    const w = (Math.PI * 2) / 2.0;
    const waveOsc = Math.sin(w * 2 * t);
    const sway = Math.sin(w * t);

    p.pelvisPos = [-0.03 + sway * 0.03, 0.84 + Math.abs(sway) * 0.02, 0];
    p.torsoRot = [-0.03, 0.10, -0.06 + sway * 0.04];

    p.legL = { hip: [-0.08, 0.10, -0.06], kneeX: 0.12, ankle: [-0.04, 0, 0.04] };
    p.legR = { hip: [-0.08, -0.10, 0.06], kneeX: 0.12, ankle: [-0.04, 0, -0.04] };

    // Left arm relaxed by hip
    p.armL = {
      shoulder: [0.12, 0, -0.32],
      elbow: [-0.55, 0, 0.25],
      hand: [0, 1.05, 0],
      thumbZ: 0.68,
      thumbMidZ: -0.15,
      indexCurl: 0.45,
      otherCurl: 0.55,
    };
    // Right arm raised cleanly waving open palm toward camera!
    p.armR = {
      shoulder: [0.32, 0.08, 2.05 + waveOsc * 0.18],
      elbow: [0.14, -0.12, 0.62 + waveOsc * 0.26],
      hand: [0.05, 0.10, -0.15 - waveOsc * 0.24],
      thumbZ: 0.72,
      thumbMidZ: -0.08,
      indexCurl: 0.06,
      otherCurl: 0.08,
    };

    p.morphs = [0.95, 0, 0.18, 0, 0];
    p.browPosY = [0.028, 0.028];
    p.upperLidL = -0.80;
    p.upperLidR = -0.80;
    p.lowerLidL = 0.56;
    p.lowerLidR = 0.56;
    p.teethScaleY = 0.85;
    p.lowerTeethScaleY = 0;
  } else if (state === 'laugh') {
    const w = (Math.PI * 2) / 0.4;
    const chuckle = Math.sin(w * t);

    p.pelvisPos = [0, 0.82 + Math.abs(chuckle) * 0.035, 0];
    p.torsoRot = [-0.16 + chuckle * 0.045, 0, chuckle * 0.03];
    p.torsoScale = volumePreservingScale(1 - chuckle * 0.035);
    p.capOffsetRot = [-0.08 + chuckle * 0.04, 0, 0];

    p.legL = { hip: [-0.14, 0.14, -0.08], kneeX: 0.26, ankle: [-0.12, 0, 0.06] };
    p.legR = { hip: [-0.14, -0.14, 0.08], kneeX: 0.26, ankle: [-0.12, 0, -0.06] };

    p.armL = {
      shoulder: [-0.35 + chuckle * 0.08, 0.25, -0.38],
      elbow: [-1.15, -0.25, 0.3],
      hand: [0, 0.85, 0],
      thumbZ: 0.62,
      thumbMidZ: -0.25,
      indexCurl: 0.85,
      otherCurl: 0.95,
    };
    p.armR = {
      shoulder: [-0.35 - chuckle * 0.08, -0.25, 0.38],
      elbow: [-1.15, 0.25, -0.3],
      hand: [0, -0.85, 0],
      thumbZ: 0.62,
      thumbMidZ: -0.25,
      indexCurl: 0.85,
      otherCurl: 0.95,
    };

    p.upperLidL = -0.28;
    p.upperLidR = -0.28;
    p.lowerLidL = 0.24;
    p.lowerLidR = 0.24;
    p.browPosY = [0.038, 0.038];
    p.browRotZ = [-0.10, 0.10];
    p.morphs = [0.40, 0, 0.92 + chuckle * 0.10, 0, 0];
    p.teethScaleY = 0.92;
    p.lowerTeethScaleY = 0;
    p.tongueScale = 0.95;
  } else if (state === 'skeptical') {
    const w = (Math.PI * 2) / 2.8;
    const shift = Math.sin(w * t);

    p.pelvisPos = [0.06, 0.83, 0];
    p.pelvisRot = [0, -0.14, -0.06];
    p.torsoRot = [0.04, 0.12, -0.08 + shift * 0.02];

    p.legL = { hip: [-0.12, 0.15, -0.12], kneeX: 0.20, ankle: [-0.08, 0, 0.08] };
    p.legR = { hip: [-0.06, -0.08, 0.02], kneeX: 0.08, ankle: [-0.02, 0, 0] };

    p.armL = {
      shoulder: [0.15, 0.15, -0.48],
      elbow: [-1.05, 0, 0.68],
      hand: [0, 0.3, 0.2],
      thumbZ: 0.65,
      thumbMidZ: -0.20,
      indexCurl: 0.7,
      otherCurl: 0.85,
    };
    p.armR = {
      shoulder: [-0.38, -0.15, 0.48],
      elbow: [-1.05, 0.25, -0.2 - shift * 0.08],
      hand: [-0.35, -0.55, 0.2],
      thumbZ: 0.65,
      thumbMidZ: -0.10,
      indexCurl: 0.2,
      otherCurl: 0.25,
    };

    p.upperLidL = -0.44;
    p.upperLidR = -0.34;
    p.lowerLidL = 0.54;
    p.lowerLidR = 0.48;
    p.browPosY = [0.055, -0.015];
    p.browRotZ = [-0.16, 0.16];
    p.eyeGaze = [0.20 + shift * 0.06, 0.05];
    p.morphs = [0.15, 0.82, 0, 0, 0.10];
    p.teethScaleY = 0.15;
    p.lowerTeethScaleY = 0;
  } else if (state === 'oops') {
    const w = (Math.PI * 2) / 1.4;
    const shake = Math.sin(w * 2 * t) * Math.exp(-((t % 1.4) * 1.4));

    p.pelvisPos = [0, 0.79, 0];
    p.torsoRot = [0.14, shake * 0.18, -0.06];
    p.torsoScale = volumePreservingScale(0.93);

    p.legL = { hip: [-0.16, 0.18, -0.10], kneeX: 0.32, ankle: [-0.14, 0, 0.06] };
    p.legR = { hip: [-0.16, -0.18, 0.10], kneeX: 0.32, ankle: [-0.14, 0, -0.06] };

    p.armL = {
      shoulder: [-0.55, 0.25, -0.58],
      elbow: [-1.15, -0.25, 0.25],
      hand: [-0.25, 0.4, 0],
      thumbZ: 0.70,
      thumbMidZ: -0.12,
      indexCurl: 0.25,
      otherCurl: 0.35,
    };
    p.armR = {
      shoulder: [-0.55, -0.25, 0.58],
      elbow: [-1.15, 0.25, -0.25],
      hand: [-0.25, -0.4, 0],
      thumbZ: 0.70,
      thumbMidZ: -0.12,
      indexCurl: 0.25,
      otherCurl: 0.35,
    };

    p.upperLidL = -0.32;
    p.upperLidR = -0.70;
    p.lowerLidL = 0.36;
    p.lowerLidR = 0.65;
    p.browPosY = [-0.01, 0.03];
    p.browRotZ = [0.20, -0.16];
    p.morphs = [0, 0, 0, 0.45, 0.55];
    p.teethScaleY = 0.45;
    p.lowerTeethScaleY = 0;
  } else if (state === 'walk') {
    const w = (Math.PI * 2) / 0.96;
    const phase = w * t;
    const stride = Math.sin(phase);
    const bob = Math.abs(Math.cos(phase));
    const liftL = Math.max(0, Math.sin(phase));
    const liftR = Math.max(0, -Math.sin(phase));

    p.pelvisPos = [0, 0.82 + bob * 0.055, 0];
    p.pelvisRot = [0.04, stride * 0.11, stride * 0.04];
    p.torsoRot = [0.07, -stride * 0.09, -stride * 0.04];
    p.torsoScale = volumePreservingScale(1 + bob * 0.025);
    p.capOffsetRot = [-0.03 + bob * 0.04, 0, 0];

    const walkStrikeL = clamp(stride * 0.24, -0.22, 0.22);
    const walkStrikeR = clamp(-stride * 0.24, -0.22, 0.22);
    p.legL = {
      hip: [-stride * 0.46 - 0.08, 0.06, -0.04],
      kneeX: 0.14 + liftL * 0.58 + (stride < 0 ? 0.16 : 0),
      ankle: [stride * 0.18 - liftL * 0.18 - walkStrikeL * 0.45, 0, 0],
    };
    p.legR = {
      hip: [stride * 0.46 - 0.08, -0.06, 0.04],
      kneeX: 0.14 + liftR * 0.58 + (stride > 0 ? 0.16 : 0),
      ankle: [-stride * 0.18 - liftR * 0.18 - walkStrikeR * 0.45, 0, 0],
    };

    p.armL = {
      shoulder: [stride * 0.48 - 0.06, 0.04, -0.24],
      elbow: [-0.52 - stride * 0.16, 0, 0.08],
      hand: [0, 1.05, 0],
      thumbZ: 0.68,
      thumbMidZ: -0.15,
      indexCurl: 0.55,
      otherCurl: 0.65,
    };
    p.armR = {
      shoulder: [-stride * 0.48 - 0.06, -0.04, 0.24],
      elbow: [-0.52 + stride * 0.16, 0, -0.08],
      hand: [0, -1.05, 0],
      thumbZ: 0.68,
      thumbMidZ: -0.15,
      indexCurl: 0.55,
      otherCurl: 0.65,
    };

    p.morphs = [0.88, 0, 0.12, 0, 0];
    p.browPosY = [0.022, 0.022];
    p.teethScaleY = 0.76;
    p.lowerTeethScaleY = 0;
  } else if (state === 'flip' || state === 'backflip') {
    const dir = state === 'backflip' ? -1 : 1;
    const dur = 1.35;
    const u = (t % dur) / dur;
    let py = 0.84;
    let flipRot = 0;
    let tuck = 0;
    let crouch = 0;
    let sy = 1;
    let armThrow = 0;

    if (u < 0.18) {
      const k = Math.sin((u / 0.18) * Math.PI * 0.5);
      crouch = k;
      py = 0.84 - k * 0.22;
      sy = 1 - k * 0.18;
      armThrow = -0.65 * k;
    } else if (u < 0.78) {
      const f = (u - 0.18) / 0.60;
      const air = Math.sin(f * Math.PI);
      py = 0.84 + air * 1.32;
      // Smooth tucked somersault ease
      const rotEase = f < 0.5
        ? 4 * f * f * f
        : 1 - Math.pow(-2 * f + 2, 3) * 0.5;
      flipRot = dir * rotEase * Math.PI * 2;
      tuck = Math.sin(f * Math.PI);
      sy = 1 + (1 - tuck) * 0.14 - tuck * 0.06;
      armThrow = 1.15 * (1 - tuck) - 0.3 * tuck;
    } else if (u < 0.91) {
      const l = (u - 0.78) / 0.13;
      const impact = Math.sin(l * Math.PI);
      flipRot = dir * Math.PI * 2;
      crouch = impact * 0.9;
      py = 0.84 - impact * 0.20;
      sy = 1 - impact * 0.18;
      armThrow = 0.4 * impact;
    } else {
      flipRot = dir * Math.PI * 2;
    }

    p.pelvisPos = [0, py, 0];
    p.pelvisRot = [flipRot, 0, 0];
    p.torsoScale = volumePreservingScale(sy);
    p.torsoRot = [dir * tuck * 0.16, 0, 0];
    p.capOffsetY = tuck * 0.03;
    p.capOffsetRot = [-tuck * 0.12, 0, 0];

    p.legL = {
      hip: [-crouch * 0.65 - tuck * 0.95, 0.08, -0.06],
      kneeX: crouch * 1.15 + tuck * 1.48,
      ankle: [-crouch * 0.45 + tuck * 0.42, 0, 0],
    };
    p.legR = {
      hip: [-crouch * 0.65 - tuck * 0.95, -0.08, 0.06],
      kneeX: crouch * 1.15 + tuck * 1.48,
      ankle: [-crouch * 0.45 + tuck * 0.42, 0, 0],
    };

    p.armL = {
      shoulder: [-tuck * 0.85 - armThrow * 0.55, 0.15, -0.35 - Math.max(0, armThrow) * 1.25],
      elbow: [-0.45 - tuck * 0.95, 0, 0.15],
      hand: [0, 0.65, 0],
      thumbZ: 0.72,
      thumbMidZ: -0.25,
      indexCurl: 0.7 + tuck * 0.8,
      otherCurl: 0.8 + tuck * 0.8,
    };
    p.armR = {
      shoulder: [-tuck * 0.85 - armThrow * 0.55, -0.15, 0.35 + Math.max(0, armThrow) * 1.25],
      elbow: [-0.45 - tuck * 0.95, 0, -0.15],
      hand: [0, -0.65, 0],
      thumbZ: 0.72,
      thumbMidZ: -0.25,
      indexCurl: 0.7 + tuck * 0.8,
      otherCurl: 0.8 + tuck * 0.8,
    };

    p.morphs = [0.65, 0, 0.55 + tuck * 0.35, tuck * 0.25, 0];
    p.browPosY = [0.045, 0.045];
    p.upperLidL = -0.84;
    p.upperLidR = -0.84;
    p.teethScaleY = 0.85;
    p.lowerTeethScaleY = 0;
    p.tongueScale = 0.75;
  } else if (state === 'spin') {
    const dur = 1.05;
    const u = (t % dur) / dur;
    const hop = u > 0.14 && u < 0.86 ? Math.sin(((u - 0.14) / 0.72) * Math.PI) : 0;
    const spinEase = u < 0.12
      ? 0
      : u > 0.88
        ? 1
        : 0.5 - 0.5 * Math.cos(((u - 0.12) / 0.76) * Math.PI);

    p.pelvisPos = [0, 0.84 + hop * 0.44 - (u < 0.12 ? (u / 0.12) * 0.10 : 0), 0];
    p.pelvisRot = [0, spinEase * Math.PI * 2, 0];
    p.torsoScale = volumePreservingScale(1 + hop * 0.09);
    p.capOffsetRot = [0, -hop * 0.15, 0];

    p.legL = { hip: [-0.14 - hop * 0.32, 0.10, -0.08], kneeX: 0.26 + hop * 0.52, ankle: [-0.12 + hop * 0.18, 0, 0] };
    p.legR = { hip: [-0.14 - hop * 0.22, -0.10, 0.08], kneeX: 0.26 + hop * 0.38, ankle: [-0.12 + hop * 0.18, 0, 0] };

    p.armL = {
      shoulder: [-0.15, 0.2, -0.65 - hop * 0.85],
      elbow: [-0.55, 0, 0.2],
      hand: [0, 0.55, 0],
      thumbZ: 0.72,
      thumbMidZ: -0.15,
      indexCurl: 0.25,
      otherCurl: 0.32,
    };
    p.armR = {
      shoulder: [-0.15, -0.2, 0.65 + hop * 0.85],
      elbow: [-0.55, 0, -0.2],
      hand: [0, -0.55, 0],
      thumbZ: 0.72,
      thumbMidZ: -0.15,
      indexCurl: 0.25,
      otherCurl: 0.32,
    };

    p.morphs = [0.92, 0, 0.45, 0, 0];
    p.browPosY = [0.04, 0.04];
    p.teethScaleY = 0.84;
    p.lowerTeethScaleY = 0;
    p.tongueScale = 0.65;
  } else if (state === 'slide') {
    const w = (Math.PI * 2) / 0.95;
    const pulse = Math.sin(w * t) * 0.04;

    p.pelvisPos = [0, 0.46 + pulse * 0.25, 0.04];
    p.pelvisRot = [0.42, 0.18, -0.05];
    p.torsoRot = [0.22 + pulse, -0.14, 0.05];
    p.torsoScale = volumePreservingScale(0.84);
    p.capOffsetY = -0.02;
    p.capOffsetRot = [-0.18, 0, 0];

    p.legL = { hip: [-1.15, 0.16, -0.12], kneeX: 1.48, ankle: [-0.30, 0, 0.06] };
    p.legR = { hip: [-0.95, -0.14, 0.10], kneeX: 0.35, ankle: [0.45, 0, -0.06] };

    p.armL = {
      shoulder: [0.38, 0.25, -0.75],
      elbow: [-0.85, 0, 0.22],
      hand: [0, 0.65, 0],
      thumbZ: 0.68,
      thumbMidZ: -0.25,
      indexCurl: 1.1,
      otherCurl: 1.2,
    };
    p.armR = {
      shoulder: [-0.38, -0.25, 0.68],
      elbow: [-0.95, 0.2, -0.18],
      hand: [0, -0.65, 0],
      thumbZ: 0.68,
      thumbMidZ: -0.25,
      indexCurl: 1.1,
      otherCurl: 1.2,
    };

    p.morphs = [0.55, 0.45, 0.18, 0, 0];
    p.browPosY = [0.01, 0.01];
    p.browRotZ = [0.10, -0.10];
    p.teethScaleY = 0.72;
    p.lowerTeethScaleY = 0;
  }

  return p;
}

/**
 * Analytical sagittal/roll foot sole height estimator for ground-contact clamping.
 * Returns the lowest heel/toe Y position relative to y = 0 floor.
 */
function computeMinSoleY(pose) {
  const pelvisY = pose.pelvisPos[1];
  const pRx = pose.pelvisRot[0];
  const pRz = pose.pelvisRot[2];
  const legBottom = (leg) => {
    const thighA = pRx + leg.hip[0];
    const shinA = thighA + leg.kneeX;
    const footA = shinA + leg.ankle[0];
    const rollAngle = pRz + leg.hip[2] + leg.ankle[2];
    const rollCos = Math.cos((pRz + leg.hip[2]) * 0.6);
    const ankleY = pelvisY - (0.29 * Math.cos(thighA) + 0.27 * Math.cos(shinA)) * rollCos;
    const baseY = ankleY - 0.282 * Math.cos(footA) - Math.abs(Math.sin(rollAngle)) * 0.14;
    const heelY = baseY + 0.185 * Math.sin(footA);
    const toeY = baseY - 0.365 * Math.sin(footA);
    return Math.min(heelY, toeY);
  };
  return Math.min(legBottom(pose.legL), legBottom(pose.legR));
}

/**
 * Applies a pose object directly onto MiliRig transforms (used by both live updater and GLB baker).
 */
export function applyPoseToRig(rig, pose) {
  rig.pelvis.position.set(...pose.pelvisPos);
  rig.pelvis.rotation.set(...pose.pelvisRot);
  rig.torso.position.set(...pose.torsoPos);
  rig.torso.rotation.set(...pose.torsoRot);
  rig.torso.scale.set(...pose.torsoScale);

  rig.capPivot.position.set(0, 0.56 + pose.capOffsetY, -0.02);
  rig.capPivot.rotation.set(
    -0.10 + pose.capOffsetRot[0],
    0.04 + pose.capOffsetRot[1],
    -0.03 + pose.capOffsetRot[2]
  );

  // Eye gaze
  rig.eyeL.eyeballGroup.rotation.set(-pose.eyeGaze[1], pose.eyeGaze[0], 0);
  rig.eyeR.eyeballGroup.rotation.set(-pose.eyeGaze[1], pose.eyeGaze[0], 0);

  // Eyelids & Brows
  rig.eyeL.upperLid.rotation.x = pose.upperLidL;
  rig.eyeR.upperLid.rotation.x = pose.upperLidR;
  rig.eyeL.lowerLid.rotation.x = pose.lowerLidL;
  rig.eyeR.lowerLid.rotation.x = pose.lowerLidR;
  rig.eyeL.browPivot.position.y = 0.20 + pose.browPosY[0];
  rig.eyeR.browPivot.position.y = 0.20 + pose.browPosY[1];
  rig.eyeL.browPivot.rotation.z = pose.browRotZ[0];
  rig.eyeR.browPivot.rotation.z = pose.browRotZ[1];

  // Morphs & inner mouth
  for (let i = 0; i < pose.morphs.length; i++) {
    rig.mouthMesh.morphTargetInfluences[i] = pose.morphs[i];
  }
  rig.teeth.scale.set(1, Math.max(0.01, pose.teethScaleY), 1);
  rig.teeth.visible = pose.teethScaleY > 0.08;
  if (rig.lowerTeeth) {
    const ltScale = pose.lowerTeethScaleY ?? 0;
    rig.lowerTeeth.scale.set(1, Math.max(0.01, ltScale), 1);
    rig.lowerTeeth.visible = ltScale > 0.08;
  }
  rig.tongue.scale.setScalar(Math.max(0.01, pose.tongueScale));
  rig.tongue.visible = pose.tongueScale > 0.15;

  // Arms (anatomical palm-forward +Z: thumb sits on outer side sign * +X, fingers curl -X into palm)
  const applyArm = (arm, a, sign) => {
    arm.shoulder.rotation.set(...a.shoulder);
    arm.elbow.rotation.set(...a.elbow);
    arm.hand.rotation.set(...a.hand);
    arm.thumb.basePivot.rotation.z = sign * a.thumbZ;
    arm.thumb.midPivot.rotation.z = sign * (a.thumbMidZ ?? -0.15);
    arm.indexFinger.basePivot.rotation.x = -a.indexCurl * 0.55;
    arm.indexFinger.midPivot.rotation.x = -a.indexCurl * 0.65;
    arm.otherFingers.rotation.x = -a.otherCurl * 0.55;
    for (const tip of arm.otherFingerTips) {
      tip.rotation.x = -a.otherCurl * 0.65;
    }
  };
  applyArm(rig.armL, pose.armL, -1);
  applyArm(rig.armR, pose.armR, 1);

  // Legs
  const applyLeg = (leg, l) => {
    leg.hip.rotation.set(...l.hip);
    leg.knee.rotation.x = l.kneeX;
    leg.ankle.rotation.set(...l.ankle);
  };
  applyLeg(rig.legL, pose.legL);
  applyLeg(rig.legR, pose.legR);

  // Bat attachment
  if (pose.batMode === 'hidden') {
    rig.bat.visible = false;
  } else if (pose.batMode === 'handR') {
    rig.bat.visible = true;
    if (rig.bat.parent !== rig.armR.hand) {
      rig.armR.hand.add(rig.bat);
    }
    rig.bat.position.set(0, -0.09, 0.04);
    rig.bat.rotation.set(-Math.PI * 0.46, 0, -0.08);
  } else {
    rig.bat.visible = true;
    if (rig.bat.parent !== rig.batWorldPivot) {
      rig.batWorldPivot.add(rig.bat);
    }
    rig.bat.position.set(...pose.batPos);
    rig.bat.rotation.set(...pose.batRot);
  }
}

/**
 * Real-time organic animator with smooth pose cross-fading, randomized natural blinking,
 * cursor eye+head tracking, secondary spring physics on cap, and interactive poke reactions.
 */
export class MiliAnimator {
  constructor(rig) {
    this.rig = rig;
    this.state = 'heroBat';
    this.time = 0;
    this.stateTime = 0;
    this.showBat = true;
    this.followCursor = true;

    // Pointer target in normalized screen coordinates [-1, 1]
    this.pointer = new THREE.Vector2(0, 0);
    this.smoothPointer = new THREE.Vector2(0, 0);

    // Blinking state machine
    this.blinkTimer = 2.4;
    this.blinkProgress = 0; // 0 = open, >0 = blinking
    this.doubleBlinkQueued = false;

    // Micro-saccades for lifelike eye alertness
    this.saccadeTimer = 1.6;
    this.saccadeTarget = new THREE.Vector2(0, 0);
    this.saccadeCurrent = new THREE.Vector2(0, 0);

    // Interactive poke squash impulse
    this.pokeImpulse = 0;

    // Secondary spring state for cap, squash-stretch & tzitzis follow-through
    this.capSpringVel = 0;
    this.capSpringY = 0;
    this.prevTorsoY = 0.84;
    this.prevPelvisX = 0;
    this.tzitzisSwayX = 0;
    this.tzitzisSwayZ = 0;
    this.tzitzisVelX = 0;
    this.tzitzisVelZ = 0;

    // Damped harmonic spring solver (stiffness, damping, mass) for volume-preserving squash-stretch
    this.squashSpring = new DampedHarmonicSpring({ stiffness: 220, damping: 14, mass: 1.0, initial: 0 });

    // Current interpolated pose
    this.currentPose = evaluateStatePose(this.state, 0, { showBat: this.showBat });

    // Optional manual expression override (null = animation-driven)
    this.expressionOverride = null;

    // Playback & detail motion controls
    this.timeScale = 1.0;
    this.paused = false;
    this.autoFidget = true;

    // Organic idle micro-fidgets (wink, curious tilt, rhythm toe-tap)
    this.fidgetTimer = 4.5;
    this.fidgetType = null;
    this.fidgetProgress = 0;

    // Real-time audio lip-sync envelope
    this.audioSync = { active: false, level: 0, vowelOpen: 0, energyPeak: 0 };

    // World-space stage locomotion & momentum inertia state
    this.worldPos = new THREE.Vector2(0, 0);
    this.worldYaw = 0;
    this.targetWorldPos = new THREE.Vector2(0, 0);
    this.targetWorldYaw = 0;
    this.laneBank = 0;
    this._prevLoopIdx = 0;
    this._prevCycleU = 0;
    this._prevStrideSign = 0;
    this._leanSpringPitch = new DampedHarmonicSpring({ stiffness: 95, damping: 13, mass: 1.0, initial: 0 });
    this._leanSpringRoll = new DampedHarmonicSpring({ stiffness: 95, damping: 13, mass: 1.0, initial: 0 });
    this.onImpact = null; // optional callback (kind: 'footstep'|'land'|'slide', x, z)

    // Animated hand-reach sunglasses gesture
    this.eyewearGesture = null;
  }

  setState(nextState) {
    const resolved = resolveStateId(nextState);
    if (this.state === resolved) return;

    // Normalize accumulated 360-spin / flip angles cleanly so transitions never unwind backward
    const wrapAngle = (a) => {
      let r = a % (Math.PI * 2);
      if (r > Math.PI) r -= Math.PI * 2;
      if (r < -Math.PI) r += Math.PI * 2;
      return r;
    };
    this.currentPose.pelvisRot[0] = wrapAngle(this.currentPose.pelvisRot[0]);
    this.currentPose.pelvisRot[1] = wrapAngle(this.currentPose.pelvisRot[1]);

    this.state = resolved;
    this.stateTime = 0;
    this._prevLoopIdx = 0;
    this._prevCycleU = 0;
    this._prevStrideSign = 0;
    this.squashSpring.impulse(0.32);

    if (resolved === 'slide') {
      this.onImpact?.('slide', this.worldPos.x, this.worldPos.y);
    }
  }

  setStageTransform(x = 0, z = 0, yaw = 0) {
    const r = Math.hypot(x, z);
    const maxR = 1.68;
    const scale = r > maxR ? maxR / r : 1;
    this.targetWorldPos.set(x * scale, z * scale);
    this.targetWorldYaw = yaw;
  }

  resetStageTransform() {
    this.targetWorldPos.set(0, 0);
    this.targetWorldYaw = 0;
  }

  setPointer(nx, ny) {
    this.pointer.set(clamp(nx, -1, 1), clamp(ny, -1, 1));
  }

  triggerPoke() {
    this.pokeImpulse = 1.0;
    this.blinkProgress = 0.01;
    this.squashSpring.impulse(-1.45);
  }

  /**
   * Animates Mili reaching up with his right hand to put sunglasses on, push them on top of his head, or take them off.
   */
  triggerEyewearGesture({ eyewear = null, targetPose = 'eyes' } = {}) {
    const startEyewear = this.rig?.eyewearMode || 'none';
    const startPose = this.rig?.eyewearPose || 'eyes';
    const kind = eyewear && eyewear !== 'none' ? eyewear : (startEyewear !== 'none' ? startEyewear : 'shades');

    // If switching glass style while already off -> on, make it active cleanly
    if (targetPose !== 'none' && startEyewear === 'none') {
      this.rig?.setEyewear(kind);
      this.rig?.updateEyewearTransform(targetPose === 'head' ? 1 : 0, 0.25, 0.01);
    } else if (targetPose !== 'none' && eyewear && eyewear !== startEyewear) {
      this.rig?.setEyewear(kind);
    }

    this.eyewearGesture = {
      kind,
      startEyewear,
      startPose,
      targetPose, // 'eyes' | 'head' | 'none'
      elapsed: 0,
      duration: 0.92,
    };
  }

  setExpressionOverride(presetOrNull) {
    this.expressionOverride = presetOrNull;
  }

  setTimeScale(scale) {
    this.timeScale = clamp(Number(scale) || 1, 0.25, 2.0);
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
  }

  setAutoFidget(enabled) {
    this.autoFidget = Boolean(enabled);
  }

  setAudioLipSync(level = 0, vowelOpen = 0, energyPeak = 0, active = true) {
    this.audioSync.active = Boolean(active);
    this.audioSync.level = clamp(level, 0, 1);
    this.audioSync.vowelOpen = clamp(vowelOpen, 0, 1);
    this.audioSync.energyPeak = clamp(energyPeak, 0, 1);
  }

  update(rawDt) {
    const clampedRaw = Math.min(Math.max(rawDt, 0), 0.05);
    const dt = this.paused ? 0.0001 : clampedRaw * this.timeScale;
    if (!this.paused) {
      this.time += dt;
      this.stateTime += dt;
    }

    // 1. Evaluate target pose for current state
    const hasActiveProp = this.showBat && this.rig.propMode !== 'none';
    const target = evaluateStatePose(this.state, this.stateTime, { showBat: hasActiveProp });

    // 1b. Continuous layered idle breathing across all states
    const breathWave = Math.sin(this.time * 2.15);
    const breathWeight = this.state === 'run' || this.state === 'jump' ? 0.35 : 1.0;
    const breathScaleY = target.torsoScale[1] + breathWave * 0.012 * breathWeight;
    target.torsoScale = volumePreservingScale(breathScaleY);
    target.torsoRot[0] += breathWave * 0.014 * breathWeight;
    target.armL.shoulder[2] -= breathWave * 0.015 * breathWeight;
    target.armR.shoulder[2] += breathWave * 0.015 * breathWeight;

    // 1c. Organic Idle / HeroBat Micro-Fidgets for living Pixar personality
    if (this.autoFidget && !this.paused && (this.state === 'idle' || this.state === 'heroBat') && !this.audioSync.active) {
      this.fidgetTimer -= dt;
      if (this.fidgetTimer <= 0 && !this.fidgetType) {
        const types = ['wink', 'tilt', 'toetap'];
        this.fidgetType = types[Math.floor(Math.random() * types.length)];
        this.fidgetProgress = 0;
        this.fidgetTimer = 5.5 + Math.random() * 4.5;
      }
    } else if (!this.autoFidget) {
      this.fidgetType = null;
      this.fidgetProgress = 0;
    }

    if (this.fidgetType && !this.paused) {
      const dur = this.fidgetType === 'toetap' ? 1.4 : 1.1;
      this.fidgetProgress += dt / dur;
      if (this.fidgetProgress >= 1) {
        this.fidgetType = null;
        this.fidgetProgress = 0;
      } else {
        const env = Math.sin(this.fidgetProgress * Math.PI);
        if (this.fidgetType === 'wink') {
          target.upperLidR = THREE.MathUtils.lerp(target.upperLidR, 0.04, env * 0.92);
          target.lowerLidR = THREE.MathUtils.lerp(target.lowerLidR, 0.25, env * 0.92);
          target.browPosY[1] -= env * 0.025;
          target.browPosY[0] += env * 0.022;
          target.torsoRot[2] -= env * 0.06;
        } else if (this.fidgetType === 'tilt') {
          target.torsoRot[2] += env * 0.09;
          target.torsoRot[1] -= env * 0.08;
          target.browPosY[0] += env * 0.028;
          target.browPosY[1] += env * 0.028;
          target.capOffsetRot[2] += env * 0.05;
        } else if (this.fidgetType === 'toetap') {
          const tap = Math.abs(Math.sin(this.fidgetProgress * Math.PI * 3));
          target.legL.ankle[0] -= tap * 0.16 * env;
          target.pelvisPos[1] += tap * 0.012 * env;
          target.capOffsetRot[0] += tap * 0.025 * env;
        }
      }
    }

    // 2. Smooth pointer & saccade eye tracking
    if (this.followCursor) {
      this.smoothPointer.x = damp(this.smoothPointer.x, this.pointer.x, 8, dt);
      this.smoothPointer.y = damp(this.smoothPointer.y, this.pointer.y, 8, dt);
    } else {
      this.smoothPointer.x = damp(this.smoothPointer.x, 0, 5, dt);
      this.smoothPointer.y = damp(this.smoothPointer.y, 0, 5, dt);
    }

    this.saccadeTimer -= dt;
    if (this.saccadeTimer <= 0) {
      this.saccadeTimer = 1.2 + Math.random() * 2.4;
      this.saccadeTarget.set(
        (Math.random() - 0.5) * 0.08,
        (Math.random() - 0.5) * 0.05
      );
    }
    this.saccadeCurrent.x = damp(this.saccadeCurrent.x, this.saccadeTarget.x, 18, dt);
    this.saccadeCurrent.y = damp(this.saccadeCurrent.y, this.saccadeTarget.y, 18, dt);

    // Shortest-angle yaw difference for eyes-lead-turn anticipation & turn blinks
    let yawDiffTarget = (this.targetWorldYaw - this.worldYaw) % (Math.PI * 2);
    if (yawDiffTarget > Math.PI) yawDiffTarget -= Math.PI * 2;
    if (yawDiffTarget < -Math.PI) yawDiffTarget += Math.PI * 2;
    const gazeLeadYaw = clamp(yawDiffTarget * 0.42, -0.26, 0.26);

    // Blend cursor look + turn-gaze anticipation into eyes & head/body tilt
    const lookYaw = this.smoothPointer.x * 0.24 + this.saccadeCurrent.x + gazeLeadYaw;
    const lookPitch = this.smoothPointer.y * 0.16 + this.saccadeCurrent.y;
    target.eyeGaze[0] += lookYaw;
    target.eyeGaze[1] += lookPitch;
    if (this.followCursor) {
      target.torsoRot[1] += this.smoothPointer.x * 0.17;
      target.torsoRot[0] -= this.smoothPointer.y * 0.10;
      target.torsoRot[2] -= this.smoothPointer.x * 0.055;
    }
    target.torsoRot[1] += clamp(yawDiffTarget * 0.18, -0.22, 0.22);

    // Trigger natural anticipation blink on quick direction snaps
    if (!this.paused && Math.abs(yawDiffTarget) > 0.72 && this.blinkProgress === 0) {
      this.blinkProgress = 0.001;
    }

    // 3. Natural randomized blinking (with occasional double-blinks)
    let blinkClose = 0;
    if (!this.paused) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0 && this.blinkProgress === 0) {
        this.blinkProgress = 0.001;
        this.doubleBlinkQueued = Math.random() < 0.22;
        this.blinkTimer = 2.2 + Math.random() * 3.8;
      }
      if (this.blinkProgress > 0) {
        this.blinkProgress += dt * 7.5; // ~0.13s crisp blink
        if (this.blinkProgress >= 1) {
          if (this.doubleBlinkQueued) {
            this.doubleBlinkQueued = false;
            this.blinkProgress = 0.001;
          } else {
            this.blinkProgress = 0;
          }
        } else {
          blinkClose = Math.sin(this.blinkProgress * Math.PI);
        }
      }
    }

    if (blinkClose > 0) {
      target.upperLidL = THREE.MathUtils.lerp(target.upperLidL, 0.08, blinkClose);
      target.upperLidR = THREE.MathUtils.lerp(target.upperLidR, 0.08, blinkClose);
      target.lowerLidL = THREE.MathUtils.lerp(target.lowerLidL, 0.28, blinkClose);
      target.lowerLidR = THREE.MathUtils.lerp(target.lowerLidR, 0.28, blinkClose);
    }

    // 4. Optional UI expression override
    if (this.expressionOverride) {
      const ex = this.expressionOverride;
      if (ex === 'smile') {
        target.morphs = [0.95, 0, 0.08, 0, 0];
        target.browPosY = [0.025, 0.025];
        target.browRotZ = [-0.04, 0.04];
        target.teethScaleY = 0.80;
        target.lowerTeethScaleY = 0;
      } else if (ex === 'smirk') {
        target.morphs = [0.2, 0.95, 0, 0, 0];
        target.browPosY = [0.055, -0.015];
        target.browRotZ = [-0.18, 0.12];
        target.teethScaleY = 0.55;
        target.lowerTeethScaleY = 0;
      } else if (ex === 'laugh') {
        target.morphs = [0.35, 0, 0.95, 0, 0];
        target.upperLidL = -0.26;
        target.upperLidR = -0.26;
        target.lowerLidL = 0.22;
        target.lowerLidR = 0.22;
        target.teethScaleY = 0.92;
        target.lowerTeethScaleY = 0;
        target.tongueScale = 0.95;
      } else if (ex === 'shock') {
        target.morphs = [0, 0, 0.1, 0.95, 0];
        target.upperLidL = -0.94;
        target.upperLidR = -0.94;
        target.browPosY = [0.068, 0.068];
        target.teethScaleY = 0.2;
        target.lowerTeethScaleY = 0;
      } else if (ex === 'oops') {
        target.morphs = [0, 0, 0, 0.35, 0.70];
        target.upperLidL = -0.28;
        target.upperLidR = -0.68;
        target.browPosY = [-0.01, 0.03];
        target.browRotZ = [0.20, -0.16];
        target.lowerTeethScaleY = 0;
      }
    }

    // 4b. Real-time audio-reactive lip-sync, eyebrow emphasis, head nod & hand gestures
    if (this.audioSync.active || this.audioSync.level > 0.02) {
      const lv = this.audioSync.level;
      const vw = this.audioSync.vowelOpen;
      const pk = this.audioSync.energyPeak;

      const openAmount = clamp(lv * (0.65 + vw * 0.55), 0, 1);
      const ohWeight = clamp(lv * (1 - vw) * 0.85, 0, 0.75);
      const smileWeight = clamp(0.75 - openAmount * 0.35, 0.25, 0.9);

      target.morphs = [
        smileWeight,
        0,
        openAmount * 0.95,
        ohWeight,
        0,
      ];
      target.teethScaleY = clamp(0.58 + openAmount * 0.38, 0.35, 0.96);
      target.lowerTeethScaleY = 0;
      target.tongueScale = clamp(0.35 + openAmount * 0.72, 0.2, 1.05);

      // Expressive speech head nod, chest bounce & eyebrow emphasis
      const talkCadence = Math.sin(this.time * 11.2);
      target.torsoRot[0] += pk * 0.095 + talkCadence * lv * 0.03;
      target.torsoRot[2] += Math.sin(this.time * 4.4) * lv * 0.045;
      target.browPosY[0] += pk * 0.034;
      target.browPosY[1] += pk * 0.034;
      target.capOffsetRot[0] += pk * 0.045;

      // Subtle conversational hand gesture when standing/talking
      if (this.state === 'idle' || this.state === 'talk') {
        const g1 = Math.sin(this.time * 6.4) * lv;
        const g2 = Math.cos(this.time * 4.8) * lv;
        target.armR.shoulder[0] -= 0.45 * lv + g1 * 0.16;
        target.armR.shoulder[2] += 0.22 * lv;
        target.armR.elbow[0] -= 0.55 * lv + g2 * 0.14;
        target.armR.hand[0] += g1 * 0.22;
        target.armR.indexCurl = THREE.MathUtils.lerp(target.armR.indexCurl, 0.35, lv * 0.7);
        target.armR.otherCurl = THREE.MathUtils.lerp(target.armR.otherCurl, 0.45, lv * 0.7);
      }
    }

    // 4c. Subtle Duchenne lower-eyelid eye-smile coupling when smiling/laughing big
    const smileJoy = clamp((target.morphs[0] + target.morphs[2]) * 0.5, 0, 1);
    target.lowerLidL -= smileJoy * 0.10;
    target.lowerLidR -= smileJoy * 0.10;

    // 4d. Animated Sunglasses / Eyewear Hand-Reach Gesture (put on, push onto head, or take off)
    let eyewearHeadBlendOverride = null;
    let eyewearLiftZ = 0;
    let eyewearScale = 1;
    if (this.eyewearGesture && !this.paused) {
      const g = this.eyewearGesture;
      g.elapsed += dt;
      const u = clamp(g.elapsed / g.duration, 0, 1);
      const smooth = (x) => x * x * (3 - 2 * x);
      const handReach = u < 0.26 ? smooth(u / 0.26) : u < 0.72 ? 1 : 1 - smooth((u - 0.72) / 0.28);
      const moveU = u < 0.26 ? 0 : u < 0.72 ? smooth((u - 0.26) / 0.46) : 1;

      const startHead = g.startPose === 'head' ? 1 : 0;
      const endHead = g.targetPose === 'head' ? 1 : 0;

      if (g.targetPose === 'none') {
        eyewearHeadBlendOverride = startHead;
        eyewearLiftZ = moveU * 0.28;
        eyewearScale = Math.max(0.001, 1 - moveU * 0.95);
        if (u >= 0.74 && this.rig.eyewearMode !== 'none') {
          this.rig.setEyewear('none');
        }
      } else if (g.startEyewear === 'none') {
        eyewearHeadBlendOverride = endHead;
        eyewearLiftZ = (1 - moveU) * 0.28;
        eyewearScale = u < 0.24 ? 0.001 : 0.25 + 0.75 * moveU;
        if (u >= 0.24 && this.rig.eyewearMode !== g.kind) {
          this.rig.setEyewear(g.kind);
        }
      } else {
        eyewearHeadBlendOverride = THREE.MathUtils.lerp(startHead, endHead, moveU);
        eyewearLiftZ = Math.sin(moveU * Math.PI) * 0.14;
      }

      // Blend right hand up to temple/forehead to hold & move the shades
      const bVal = eyewearHeadBlendOverride ?? 0;
      const reachShoulder = [-0.88 - bVal * 0.24, 0.20, 0.90 + bVal * 0.16];
      const reachElbow = [-1.42 + bVal * 0.14, -0.30, 0.42];
      const reachHand = [0.14, -0.36, -0.18];
      for (let i = 0; i < 3; i++) {
        target.armR.shoulder[i] = THREE.MathUtils.lerp(target.armR.shoulder[i], reachShoulder[i], handReach);
        target.armR.elbow[i] = THREE.MathUtils.lerp(target.armR.elbow[i], reachElbow[i], handReach);
        target.armR.hand[i] = THREE.MathUtils.lerp(target.armR.hand[i], reachHand[i], handReach);
      }
      target.armR.thumbZ = THREE.MathUtils.lerp(target.armR.thumbZ, 0.68, handReach);
      target.armR.indexCurl = THREE.MathUtils.lerp(target.armR.indexCurl, 0.85, handReach);
      target.armR.otherCurl = THREE.MathUtils.lerp(target.armR.otherCurl, 1.15, handReach);

      // Subtle cool head tilt & brow raise while adjusting sunglasses
      target.torsoRot[0] -= handReach * (bVal > 0.5 ? 0.09 : -0.05);
      target.browPosY[0] += handReach * 0.028;
      target.browPosY[1] += handReach * 0.028;
      target.morphs[1] = Math.max(target.morphs[1], handReach * 0.45);

      if (u >= 1) {
        if (g.targetPose !== 'none') {
          this.rig.setEyewear(g.kind);
          this.rig.setEyewearPose(g.targetPose);
        } else {
          this.rig.setEyewear('none');
          this.rig.setEyewearPose('eyes');
        }
        this.eyewearGesture = null;
        eyewearHeadBlendOverride = null;
      }
    }

    // Apply optional runner lane banking roll
    if (Math.abs(this.laneBank) > 0.001) {
      target.torsoRot[2] += this.laneBank;
      target.pelvisRot[2] += this.laneBank * 0.55;
      this.laneBank = damp(this.laneBank, 0, 10, dt);
    }

    // 5. Interactive poke squash bounce + spring-coupled volume preservation
    const springSq = this.squashSpring.step(dt, 0);
    if (this.pokeImpulse > 0.001) {
      this.pokeImpulse = damp(this.pokeImpulse, 0, 10, dt);
      const sq = Math.sin(this.pokeImpulse * Math.PI * 3) * this.pokeImpulse * 0.12;
      target.torsoScale = volumePreservingScale(target.torsoScale[1] - sq + springSq);
      target.capOffsetY += Math.max(0, sq) * 0.45;
    } else if (Math.abs(springSq) > 0.0005) {
      target.torsoScale = volumePreservingScale(target.torsoScale[1] + springSq);
    }

    // Keep looping 360-degree flip/spin targets monotonic across cycle wrap so damp() never snaps backward
    const c = this.currentPose;
    const meta = ANIMATION_STATES.find((s) => s.id === this.state);
    if (meta && (this.state === 'flip' || this.state === 'backflip' || this.state === 'spin')) {
      const loopIdx = Math.floor(this.stateTime / meta.loopDuration);
      if (loopIdx !== this._prevLoopIdx) {
        const deltaCycles = loopIdx - this._prevLoopIdx;
        this._prevLoopIdx = loopIdx;
        if (this.state === 'flip') c.pelvisRot[0] -= deltaCycles * Math.PI * 2;
        if (this.state === 'backflip') c.pelvisRot[0] += deltaCycles * Math.PI * 2;
        if (this.state === 'spin') c.pelvisRot[1] -= deltaCycles * Math.PI * 2;
      }
    }

    // 6. Smoothly damp currentPose -> targetPose across every channel
    const sp = 11.5;

    const dampArr = (a, b, lam = sp) => {
      for (let i = 0; i < a.length; i++) a[i] = damp(a[i], b[i], lam, dt);
    };

    dampArr(c.pelvisPos, target.pelvisPos, sp);
    dampArr(c.pelvisRot, target.pelvisRot, this.state === 'flip' || this.state === 'backflip' || this.state === 'spin' ? 22 : sp);
    dampArr(c.torsoPos, target.torsoPos, sp);
    dampArr(c.torsoRot, target.torsoRot, sp);
    dampArr(c.torsoScale, target.torsoScale, sp);
    dampArr(c.capOffsetRot, target.capOffsetRot, 14);
    c.capOffsetY = damp(c.capOffsetY, target.capOffsetY, 14, dt);

    dampArr(c.eyeGaze, target.eyeGaze, 22);
    c.upperLidL = damp(c.upperLidL, target.upperLidL, 28, dt);
    c.upperLidR = damp(c.upperLidR, target.upperLidR, 28, dt);
    c.lowerLidL = damp(c.lowerLidL, target.lowerLidL, 24, dt);
    c.lowerLidR = damp(c.lowerLidR, target.lowerLidR, 24, dt);
    dampArr(c.browPosY, target.browPosY, 16);
    dampArr(c.browRotZ, target.browRotZ, 16);
    dampArr(c.morphs, target.morphs, 14);
    c.teethScaleY = damp(c.teethScaleY, target.teethScaleY, 16, dt);
    c.lowerTeethScaleY = damp(c.lowerTeethScaleY ?? 0, target.lowerTeethScaleY ?? 0, 16, dt);
    c.tongueScale = damp(c.tongueScale, target.tongueScale, 16, dt);

    const dampArm = (ca, ta) => {
      dampArr(ca.shoulder, ta.shoulder, sp);
      dampArr(ca.elbow, ta.elbow, sp);
      dampArr(ca.hand, ta.hand, sp);
      ca.thumbZ = damp(ca.thumbZ, ta.thumbZ, 16, dt);
      ca.thumbMidZ = damp(ca.thumbMidZ ?? -0.15, ta.thumbMidZ ?? -0.15, 16, dt);
      ca.indexCurl = damp(ca.indexCurl, ta.indexCurl, 16, dt);
      ca.otherCurl = damp(ca.otherCurl, ta.otherCurl, 16, dt);
    };
    dampArm(c.armL, target.armL);
    dampArm(c.armR, target.armR);

    const dampLeg = (cl, tl) => {
      dampArr(cl.hip, tl.hip, sp);
      cl.kneeX = damp(cl.kneeX, tl.kneeX, sp, dt);
      dampArr(cl.ankle, tl.ankle, sp);
    };
    dampLeg(c.legL, target.legL);
    dampLeg(c.legR, target.legR);

    c.batMode = target.batMode;
    dampArr(c.batPos, target.batPos, sp);
    dampArr(c.batRot, target.batRot, sp);

    // 7. Secondary spring physics on cap & tzitzis based on motion
    const curY = c.pelvisPos[1];
    const curX = c.pelvisPos[0];
    const safeDt = Math.max(dt, 0.004);
    const velY = (curY - this.prevTorsoY) / safeDt;
    const velX = (curX - this.prevPelvisX) / safeDt;
    this.prevTorsoY = curY;
    this.prevPelvisX = curX;

    const springForce = -120 * this.capSpringY - 12 * this.capSpringVel - velY * 0.25;
    this.capSpringVel += springForce * dt;
    this.capSpringY = clamp(this.capSpringY + this.capSpringVel * dt, -0.04, 0.07);

    // Tzitzis pendulum sway driven by stride, jumps & torso tilt
    const strideDrive =
      this.state === 'run'
        ? Math.sin(this.stateTime * ((Math.PI * 2) / 0.72)) * 0.35
        : this.state === 'walk'
          ? Math.sin(this.stateTime * ((Math.PI * 2) / 0.96)) * 0.18
          : 0;
    const targetSwayZ = clamp(strideDrive - velX * 0.45 - c.torsoRot[2] * 0.8, -0.45, 0.45);
    const targetSwayX = clamp(-velY * 0.16 + c.torsoRot[0] * 0.5, -0.4, 0.4);
    const tzForceX = 65 * (targetSwayX - this.tzitzisSwayX) - 7.5 * this.tzitzisVelX;
    const tzForceZ = 65 * (targetSwayZ - this.tzitzisSwayZ) - 7.5 * this.tzitzisVelZ;
    this.tzitzisVelX += tzForceX * dt;
    this.tzitzisVelZ += tzForceZ * dt;
    this.tzitzisSwayX = clamp(this.tzitzisSwayX + this.tzitzisVelX * dt, -0.5, 0.5);
    this.tzitzisSwayZ = clamp(this.tzitzisSwayZ + this.tzitzisVelZ * dt, -0.5, 0.5);

    // Smooth world-space stage locomotion & facing yaw + local velocity inertia springs
    const prevWorldX = this.worldPos.x;
    const prevWorldZ = this.worldPos.y;
    this.worldPos.x = damp(this.worldPos.x, this.targetWorldPos.x, 8, dt);
    this.worldPos.y = damp(this.worldPos.y, this.targetWorldPos.y, 8, dt);

    let yawDiff = (this.targetWorldYaw - this.worldYaw) % (Math.PI * 2);
    if (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
    if (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
    const yawStep = yawDiff * (1 - Math.exp(-8 * dt));
    this.worldYaw += yawStep;
    this.rig.root.position.set(this.worldPos.x, 0, this.worldPos.y);
    this.rig.root.rotation.y = this.worldYaw;

    // Project horizontal velocity into Mili's local space for realistic lean-into-motion & braking follow-through
    const wvx = (this.worldPos.x - prevWorldX) / safeDt;
    const wvz = (this.worldPos.y - prevWorldZ) / safeDt;
    const cosY = Math.cos(this.worldYaw);
    const sinY = Math.sin(this.worldYaw);
    const localFwdVel = wvx * sinY + wvz * cosY;
    const localSideVel = wvx * cosY - wvz * sinY;
    const yawRate = yawStep / safeDt;

    const targetLeanPitch = clamp(localFwdVel * 0.042, -0.22, 0.22);
    const targetLeanRoll = clamp(-localSideVel * 0.055 - yawRate * 0.032, -0.24, 0.24);
    const leanPitch = this._leanSpringPitch.step(dt, targetLeanPitch);
    const leanRoll = this._leanSpringRoll.step(dt, targetLeanRoll);
    c.torsoRot[0] += leanPitch;
    c.torsoRot[2] += leanRoll;
    c.capOffsetRot[0] -= leanPitch * 0.45;
    c.capOffsetRot[2] -= leanRoll * 0.55;

    // Ground-contact anti-sink solver (prevents sneakers ever clipping below stage floor y = 0)
    if (Math.cos(c.pelvisRot[0]) > 0.72) {
      const minSoleY = computeMinSoleY(c);
      if (minSoleY < 0) {
        c.pelvisPos[1] += -minSoleY;
      } else if (
        minSoleY > 0.006 &&
        (this.state === 'idle' ||
          this.state === 'heroBat' ||
          this.state === 'wave' ||
          this.state === 'talk' ||
          this.state === 'laugh' ||
          this.state === 'skeptical' ||
          this.state === 'oops' ||
          this.state === 'swing')
      ) {
        c.pelvisPos[1] -= minSoleY * (1 - Math.exp(-16 * dt));
      }
    }

    // Impact & Footstep event detection (for DustPuffSystem & subtle landing blinks)
    if (!this.paused && meta) {
      const cycleU = (this.stateTime % meta.loopDuration) / meta.loopDuration;
      if (this.state === 'run' || this.state === 'walk') {
        const strideSign = Math.cos(cycleU * Math.PI * 2) >= 0 ? 1 : -1;
        if (this._prevStrideSign !== 0 && strideSign !== this._prevStrideSign) {
          this.onImpact?.('footstep', this.worldPos.x, this.worldPos.y, this.state === 'run' ? 1.0 : 0.45);
        }
        this._prevStrideSign = strideSign;
      } else if (
        (this.state === 'jump' && this._prevCycleU < 0.74 && cycleU >= 0.74) ||
        ((this.state === 'flip' || this.state === 'backflip') && this._prevCycleU < 0.78 && cycleU >= 0.78) ||
        (this.state === 'spin' && this._prevCycleU < 0.86 && cycleU >= 0.86)
      ) {
        this.onImpact?.('land', this.worldPos.x, this.worldPos.y, 1.15);
        if (this.blinkProgress === 0) this.blinkProgress = 0.001;
      }
      this._prevCycleU = cycleU;
    }

    // Apply pose + cap spring + tzitzis sway to rig
    applyPoseToRig(this.rig, c);
    this.rig.capPivot.position.y += this.capSpringY;
    this.rig.capPivot.rotation.x -= this.capSpringY * 1.4;

    if (this.eyewearGesture && this.rig.eyewearMode !== 'none') {
      const g = this.eyewearGesture;
      const u = clamp(g.elapsed / g.duration, 0, 1);
      const smooth = (x) => x * x * (3 - 2 * x);
      const moveU = u < 0.26 ? 0 : u < 0.72 ? smooth((u - 0.26) / 0.46) : 1;
      const startHead = g.startPose === 'head' ? 1 : 0;
      const endHead = g.targetPose === 'head' ? 1 : 0;
      if (g.targetPose === 'none') {
        this.rig.updateEyewearTransform(startHead, moveU * 0.28, Math.max(0.001, 1 - moveU * 0.95));
      } else if (g.startEyewear === 'none') {
        this.rig.updateEyewearTransform(endHead, (1 - moveU) * 0.28, u < 0.24 ? 0.001 : 0.25 + 0.75 * moveU);
      } else {
        this.rig.updateEyewearTransform(
          THREE.MathUtils.lerp(startHead, endHead, moveU),
          Math.sin(moveU * Math.PI) * 0.14,
          1
        );
      }
    }

    if (this.rig.tzitzisPivots) {
      const breeze = Math.sin(this.time * 2.1) * 0.025;
      const { TzitzisFL, TzitzisFR, TzitzisBL, TzitzisBR } = this.rig.tzitzisPivots;
      TzitzisFL.rotation.set(0.08 + this.tzitzisSwayX + strideDrive * 0.6, 0, 0.11 + this.tzitzisSwayZ + breeze);
      TzitzisFR.rotation.set(0.08 + this.tzitzisSwayX - strideDrive * 0.6, 0, -0.11 + this.tzitzisSwayZ - breeze);
      TzitzisBL.rotation.set(-0.07 + this.tzitzisSwayX - strideDrive * 0.5, 0, 0.11 + this.tzitzisSwayZ - breeze);
      TzitzisBR.rotation.set(-0.07 + this.tzitzisSwayX + strideDrive * 0.5, 0, -0.11 + this.tzitzisSwayZ + breeze);
    }

    // Continuous propeller beanie spin
    if (this.rig.propellerRotor && this.rig.headwearMode === 'propellerBeanie' && !this.paused) {
      const spinMult = this.state === 'run' || this.state === 'jump' || this.state === 'flip' ? 1.9 : 1.0;
      this.rig.propellerRotor.rotation.y += dt * 11 * spinMult;
    }

    // Dynamic hero cape billow coupled to sprint, jump & torso motion
    if (this.rig.capePivot && this.rig.neckwearMode === 'cape') {
      const rush = this.state === 'run' ? 0.42 : this.state === 'walk' ? 0.22 : this.state === 'slide' ? 0.55 : 0.04;
      const flutter = Math.sin(this.time * (this.state === 'run' ? 11.5 : 3.4)) * (0.06 + rush * 0.22);
      const lift = Math.max(0, c.pelvisPos[1] - 0.84) * 0.35;
      this.rig.capePivot.rotation.x = clamp(0.18 + rush + lift + flutter - c.torsoRot[0] * 0.5, 0.06, 0.98);
      this.rig.capePivot.rotation.z = clamp(-c.torsoRot[2] * 0.7 + Math.sin(this.time * 2.6) * 0.04, -0.32, 0.32);
    }
  }
}

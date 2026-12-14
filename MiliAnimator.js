import * as THREE from 'three';

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export const ANIMATION_STATES = [
  { id: 'heroBat', label: 'Hero Bat', loopDuration: 3.2, description: 'Confident bat lean & thumbs up' },
  { id: 'idle', label: 'Cool Idle', loopDuration: 3.0, description: 'Natural breathing & swagger bounce' },
  { id: 'run', label: 'Game Run', loopDuration: 0.72, description: 'Full athletic game sprint cycle' },
  { id: 'jump', label: 'Jump', loopDuration: 1.25, description: 'Anticipation, airtime & squash landing' },
  { id: 'win', label: 'Hyped Win', loopDuration: 1.5, description: 'Celebration hops & fist pumps' },
  { id: 'swing', label: 'Bat Swing', loopDuration: 1.6, description: 'Wind-up & home-run follow-through' },
  { id: 'wave', label: 'Wave Hi', loopDuration: 2.0, description: 'Friendly open-hand wave' },
  { id: 'laugh', label: 'Laugh', loopDuration: 1.6, description: 'Crescent eyes & belly chuckle' },
  { id: 'skeptical', label: 'Bruh / Think', loopDuration: 2.8, description: 'Half-lidded eyebrow raise smirk' },
  { id: 'oops', label: 'Oops / Miss', loopDuration: 1.4, description: 'Funny flinch & shrug reaction' },
];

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

    // Face
    eyeGaze: [0, 0], // [yaw, pitch]
    upperLidL: -0.78,
    upperLidR: -0.78,
    lowerLidL: 0.72,
    lowerLidR: 0.72,
    browPosY: [0, 0],
    browRotZ: [0, 0],
    morphs: [0.65, 0, 0, 0, 0], // smile, smirk, openLaugh, oh, frown
    teethScaleY: 0.6,
    tongueScale: 0.4,

    // Arms: shoulderRot [x,y,z], elbowRot [x,y,z], handRot [x,y,z], fingers [thumbZ, indexX, otherX]
    // Note: on -Y hanging arms, armL outward is -Z, armR outward is +Z, forward is -X
    armL: { shoulder: [-0.06, 0, -0.22], elbow: [-0.32, 0, 0.08], hand: [0, 0, 0], thumbZ: 0.55, indexCurl: 0.55, otherCurl: 0.65 },
    armR: { shoulder: [-0.06, 0, 0.22], elbow: [-0.32, 0, -0.08], hand: [0, 0, 0], thumbZ: -0.55, indexCurl: 0.55, otherCurl: 0.65 },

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
    const sq = 1 + bounce * 0.022;
    p.torsoScale = [1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq)];

    p.legL = { hip: [-0.08 - bounce * 0.06, 0.10, -0.06], kneeX: 0.14 + bounce * 0.10, ankle: [-0.06 - bounce * 0.04, 0, 0.05] };
    p.legR = { hip: [-0.08 - bounce * 0.06, -0.10, 0.06], kneeX: 0.14 + bounce * 0.10, ankle: [-0.06 - bounce * 0.04, 0, -0.05] };

    p.armL = {
      shoulder: [-0.08 + sway * 0.07, 0.05, -0.26 - breath * 0.03],
      elbow: [-0.42 + breath * 0.06, 0, 0.10],
      hand: [0, 0.15, -0.08],
      thumbZ: 0.65,
      indexCurl: 0.45,
      otherCurl: 0.55,
    };
    p.armR = {
      shoulder: [-0.08 - sway * 0.07, -0.05, 0.26 + breath * 0.03],
      elbow: [-0.42 - breath * 0.06, 0, -0.10],
      hand: [0, -0.15, 0.08],
      thumbZ: -0.65,
      indexCurl: 0.45,
      otherCurl: 0.55,
    };

    p.morphs = [0.68, 0.25, 0.04, 0, 0];
    p.browPosY = [0.015 + Math.sin(w * t * 0.5) * 0.012, 0.008];
    p.browRotZ = [-0.05, 0.04];
    p.upperLidL = -0.76;
    p.upperLidR = -0.76;
    p.teethScaleY = 0.72;
  } else if (state === 'heroBat') {
    const w = (Math.PI * 2) / 3.2;
    const breath = Math.sin(w * t);
    const micro = Math.sin(w * 2 * t);

    // Leaning smoothly onto the bat on viewer's left (-X), right leg planted, left leg crossed casually!
    p.pelvisPos = [-0.05, 0.81 + breath * 0.014, 0];
    p.pelvisRot = [0.02, -0.08, 0.05];
    p.torsoRot = [0.04 + breath * 0.015, 0.06, 0.07 + micro * 0.012];
    p.torsoScale = [1.01, 0.99 + breath * 0.014, 1.0];

    // Right leg planted solidly
    p.legR = { hip: [-0.04, -0.14, 0.10], kneeX: 0.08, ankle: [-0.04, 0, -0.08] };
    // Left leg crossed casually in front of right leg
    p.legL = { hip: [-0.32, 0.22, 0.34], kneeX: 0.50, ankle: [0.18, -0.06, -0.14] };

    // Left arm (-X) swung outward & forearm resting smoothly on top of the bat knob
    p.armL = {
      shoulder: [-0.26, 0.14, -0.52 - breath * 0.02],
      elbow: [-1.02, 0.08, 0.28],
      hand: [0.42, 0.15, -0.22],
      thumbZ: 0.45,
      indexCurl: 0.55,
      otherCurl: 0.65,
    };

    // Right arm (+X) raised outward with forearm angled up for a textbook upright Thumbs Up!
    p.armR = {
      shoulder: [-0.15, -0.15, 1.02 + breath * 0.03],
      elbow: [-0.25, 0.10, 1.98],
      hand: [0.0, -0.35, 1.52],
      thumbZ: -1.52, // Thumb sits on top of inward-curled fist and points straight UP (+Y)!
      indexCurl: 2.25,
      otherCurl: 2.35,
    };

    // Confident smirk + raised left eyebrow (viewer's left)
    p.morphs = [0.45, 0.75, 0.18, 0, 0];
    p.browPosY = [0.052 + breath * 0.008, -0.012];
    p.browRotZ = [-0.20, 0.12];
    p.upperLidL = -0.80;
    p.upperLidR = -0.64; // slight cool squint on one eye!
    p.lowerLidL = 0.68;
    p.lowerLidR = 0.56;
    p.teethScaleY = 0.85;
    p.tongueScale = 0.75;

    if (showBat) {
      p.batMode = 'groundLean';
      p.batPos = [-1.06, 1.44, 0.28];
      p.batRot = [-0.04, 0.15, Math.PI - 0.10];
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
    p.torsoScale = [1 - hop * 0.03, 1 + hop * 0.04, 1 - hop * 0.03];
    p.capOffsetRot = [-0.08 + hop * 0.08, 0, 0];

    p.legL = {
      hip: [-stride * 0.82 - 0.15, 0, -0.04],
      kneeX: 0.25 + liftL * 0.95 + (stride < 0 ? 0.35 : 0),
      ankle: [stride * 0.32 - liftL * 0.25, 0, 0],
    };
    p.legR = {
      hip: [stride * 0.82 - 0.15, 0, 0.04],
      kneeX: 0.25 + liftR * 0.95 + (stride > 0 ? 0.35 : 0),
      ankle: [-stride * 0.32 - liftR * 0.25, 0, 0],
    };

    // Opposite arms pump energetically
    p.armL = {
      shoulder: [stride * 0.85, 0.1, -0.28],
      elbow: [-1.15 - stride * 0.25, 0, 0.08],
      hand: [0, 0, 0],
      thumbZ: 0.35,
      indexCurl: 1.35,
      otherCurl: 1.45,
    };
    p.armR = {
      shoulder: [-stride * 0.85, -0.1, 0.28],
      elbow: [-1.15 + stride * 0.25, 0, -0.08],
      hand: [0, 0, 0],
      thumbZ: -0.35,
      indexCurl: 1.35,
      otherCurl: 1.45,
    };

    p.morphs = [0.85, 0, 0.25, 0, 0];
    p.browPosY = [0.02, 0.02];
    p.browRotZ = [0.08, -0.08]; // focused athletic angle
    p.teethScaleY = 0.85;
  } else if (state === 'jump') {
    const u = (t % 1.25) / 1.25; // 0..1
    let py = 0.84;
    let crouch = 0;
    let air = 0;
    let sx = 1;
    let sy = 1;

    if (u < 0.22) {
      // Anticipation crouch
      const k = Math.sin((u / 0.22) * Math.PI * 0.5);
      crouch = k;
      py = 0.84 - k * 0.19;
      sy = 1 - k * 0.12;
      sx = 1 + k * 0.08;
    } else if (u < 0.72) {
      // Airborne parabolic arc
      const a = (u - 0.22) / 0.50;
      air = Math.sin(a * Math.PI);
      py = 0.84 + air * 0.88;
      sy = 1 + (1 - Math.abs(a - 0.5) * 2) * 0.06;
      sx = 1 / Math.sqrt(sy);
    } else {
      // Cushioned squash landing
      const l = 1 - (u - 0.72) / 0.28;
      const sq = Math.sin(l * Math.PI);
      crouch = sq * 0.85;
      py = 0.84 - sq * 0.16;
      sy = 1 - sq * 0.13;
      sx = 1 + sq * 0.09;
    }

    p.pelvisPos = [0, py, 0];
    p.torsoScale = [sx, sy, sx];
    p.torsoRot = [crouch * 0.18 - air * 0.12, 0, 0];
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
      shoulder: [crouch * 0.45 - air * 1.45, 0, -0.28 - air * 0.65],
      elbow: [-0.45 - air * 0.35, 0, 0],
      hand: [0, 0, 0],
      thumbZ: 0.4,
      indexCurl: 0.25,
      otherCurl: 0.35,
    };
    p.armR = {
      shoulder: [crouch * 0.45 - air * 1.45, 0, 0.28 + air * 0.65],
      elbow: [-0.45 - air * 0.35, 0, 0],
      hand: [0, 0, 0],
      thumbZ: -0.4,
      indexCurl: 0.25,
      otherCurl: 0.35,
    };

    p.morphs = [0.65, 0, air * 0.7, crouch * 0.35, 0];
    p.upperLidL = -0.85 - air * 0.12;
    p.upperLidR = -0.85 - air * 0.12;
    p.browPosY = [air * 0.055, air * 0.055];
    p.teethScaleY = 0.85;
    p.tongueScale = 0.7;
  } else if (state === 'win') {
    const w = (Math.PI * 2) / 0.75;
    const hop = Math.abs(Math.sin(w * t));
    const alt = Math.sin(w * t);

    p.pelvisPos = [alt * 0.06, 0.80 + hop * 0.26, 0];
    p.pelvisRot = [0, alt * 0.16, alt * 0.06];
    p.torsoRot = [-0.08 - hop * 0.08, -alt * 0.1, alt * 0.06];
    p.torsoScale = [1 - hop * 0.03, 1 + hop * 0.05, 1 - hop * 0.03];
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

    // Alternating celebratory fist pumps!
    p.armL = {
      shoulder: [-1.25 + alt * 0.35, 0.15, -0.68],
      elbow: [-0.85 + alt * 0.35, 0, 0.15],
      hand: [0, 0.4, 0],
      thumbZ: 0.45,
      indexCurl: 1.5,
      otherCurl: 1.6,
    };
    p.armR = {
      shoulder: [-1.25 - alt * 0.35, -0.15, 0.68],
      elbow: [-0.85 - alt * 0.35, 0, -0.15],
      hand: [0, -0.4, 0],
      thumbZ: -0.45,
      indexCurl: 1.5,
      otherCurl: 1.6,
    };

    p.morphs = [0.75, 0, 0.8, 0, 0];
    p.browPosY = [0.045, 0.045];
    p.upperLidL = -0.82;
    p.upperLidR = -0.82;
    p.lowerLidL = 0.50;
    p.lowerLidR = 0.50;
    p.teethScaleY = 1.0;
    p.tongueScale = 0.9;
  } else if (state === 'swing') {
    const u = (t % 1.6) / 1.6;
    let twist = 0;
    let armSwing = 0;
    let lean = 0;

    if (u < 0.35) {
      // Coil back
      const k = Math.sin((u / 0.35) * Math.PI * 0.5);
      twist = -0.75 * k;
      armSwing = -0.7 * k;
      lean = 0.08 * k;
    } else if (u < 0.56) {
      // Explosive swing whip!
      const k = (u - 0.35) / 0.21;
      const ease = 1 - Math.pow(1 - k, 3);
      twist = -0.75 + 1.65 * ease;
      armSwing = -0.7 + 1.95 * ease;
      lean = 0.08 - 0.24 * ease;
    } else {
      // Follow-through hold & return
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
      thumbZ: -0.45,
      indexCurl: 1.5,
      otherCurl: 1.6,
    };
    p.armL = {
      shoulder: [-0.52, 0.4 + armSwing * 0.55, -0.42],
      elbow: [-0.88, -0.25, 0.2],
      hand: [0.1, 0.2, 0],
      thumbZ: 0.45,
      indexCurl: 1.35,
      otherCurl: 1.45,
    };

    p.batMode = 'handR';
    p.morphs = [0.4, 0.6, u > 0.36 && u < 0.7 ? 0.5 : 0, 0, 0];
    p.browRotZ = [0.16, -0.16];
    p.teethScaleY = 0.9;
  } else if (state === 'wave') {
    const w = (Math.PI * 2) / 2.0;
    const waveOsc = Math.sin(w * 2 * t);
    const sway = Math.sin(w * t);

    p.pelvisPos = [-0.03 + sway * 0.03, 0.84 + Math.abs(sway) * 0.02, 0];
    p.torsoRot = [-0.03, 0.10, -0.06 + sway * 0.04];

    p.legL = { hip: [-0.08, 0.10, -0.06], kneeX: 0.12, ankle: [-0.04, 0, 0.04] };
    p.legR = { hip: [-0.08, -0.10, 0.06], kneeX: 0.12, ankle: [-0.04, 0, -0.04] };

    // Left arm relaxed on hip/side
    p.armL = {
      shoulder: [0.12, 0, -0.32],
      elbow: [-0.55, 0, 0.25],
      hand: [0, 0, 0],
      thumbZ: 0.5,
      indexCurl: 0.45,
      otherCurl: 0.55,
    };
    // Right arm waving enthusiastically with open hand!
    p.armR = {
      shoulder: [-1.05, 0.15, 0.98 + waveOsc * 0.22],
      elbow: [-0.85, -0.2, -0.25 - waveOsc * 0.32],
      hand: [0, -0.25, -waveOsc * 0.28],
      thumbZ: -0.35,
      indexCurl: 0.06,
      otherCurl: 0.08,
    };

    p.morphs = [0.95, 0, 0.25, 0, 0];
    p.browPosY = [0.03, 0.03];
    p.lowerLidL = 0.55;
    p.lowerLidR = 0.55;
    p.teethScaleY = 0.95;
  } else if (state === 'laugh') {
    const w = (Math.PI * 2) / 0.4;
    const chuckle = Math.sin(w * t);

    p.pelvisPos = [0, 0.82 + Math.abs(chuckle) * 0.035, 0];
    p.torsoRot = [-0.16 + chuckle * 0.045, 0, chuckle * 0.03];
    p.torsoScale = [1 + chuckle * 0.025, 1 - chuckle * 0.025, 1 + chuckle * 0.025];
    p.capOffsetRot = [-0.08 + chuckle * 0.04, 0, 0];

    p.legL = { hip: [-0.14, 0.14, -0.08], kneeX: 0.26, ankle: [-0.12, 0, 0.06] };
    p.legR = { hip: [-0.14, -0.14, 0.08], kneeX: 0.26, ankle: [-0.12, 0, -0.06] };

    p.armL = {
      shoulder: [-0.35 + chuckle * 0.08, 0.25, -0.38],
      elbow: [-1.15, -0.25, 0.3],
      hand: [0, 0, 0],
      thumbZ: 0.5,
      indexCurl: 0.9,
      otherCurl: 1.0,
    };
    p.armR = {
      shoulder: [-0.35 - chuckle * 0.08, -0.25, 0.38],
      elbow: [-1.15, 0.25, -0.3],
      hand: [0, 0, 0],
      thumbZ: -0.5,
      indexCurl: 0.9,
      otherCurl: 1.0,
    };

    // Happy squinted crescent eyes + big open laugh!
    p.upperLidL = -0.28;
    p.upperLidR = -0.28;
    p.lowerLidL = 0.24;
    p.lowerLidR = 0.24;
    p.browPosY = [0.04, 0.04];
    p.browRotZ = [-0.12, 0.12];
    p.morphs = [0.35, 0, 0.95 + chuckle * 0.12, 0, 0];
    p.teethScaleY = 1.05;
    p.tongueScale = 1.05;
  } else if (state === 'skeptical') {
    const w = (Math.PI * 2) / 2.8;
    const shift = Math.sin(w * t);

    p.pelvisPos = [0.06, 0.83, 0];
    p.pelvisRot = [0, -0.14, -0.06];
    p.torsoRot = [0.04, 0.12, -0.08 + shift * 0.02];

    p.legL = { hip: [-0.12, 0.15, -0.12], kneeX: 0.20, ankle: [-0.08, 0, 0.08] };
    p.legR = { hip: [-0.06, -0.08, 0.02], kneeX: 0.08, ankle: [-0.02, 0, 0] };

    // Left hand on hip, right hand raised slightly palm-up ("seriously?")
    p.armL = {
      shoulder: [0.15, 0.15, -0.48],
      elbow: [-1.05, 0, 0.68],
      hand: [0, 0.3, 0.2],
      thumbZ: 0.55,
      indexCurl: 0.7,
      otherCurl: 0.85,
    };
    p.armR = {
      shoulder: [-0.38, -0.15, 0.48],
      elbow: [-1.05, 0.25, -0.2 - shift * 0.08],
      hand: [-0.35, -0.55, 0.2],
      thumbZ: -0.35,
      indexCurl: 0.2,
      otherCurl: 0.25,
    };

    // High schooler "bruh" face: half-lidded eyes + one brow raised + side smirk
    p.upperLidL = -0.42;
    p.upperLidR = -0.30;
    p.lowerLidL = 0.52;
    p.lowerLidR = 0.45;
    p.browPosY = [0.065, -0.025];
    p.browRotZ = [-0.20, 0.22];
    p.eyeGaze = [0.22 + shift * 0.06, 0.06];
    p.morphs = [0.05, 0.90, 0, 0, 0.15];
    p.teethScaleY = 0.15;
  } else if (state === 'oops') {
    const w = (Math.PI * 2) / 1.4;
    const shake = Math.sin(w * 2 * t) * Math.exp(-((t % 1.4) * 1.4));

    p.pelvisPos = [0, 0.79, 0];
    p.torsoRot = [0.14, shake * 0.18, -0.06];
    p.torsoScale = [1.04, 0.94, 1.04];

    p.legL = { hip: [-0.16, 0.18, -0.10], kneeX: 0.32, ankle: [-0.14, 0, 0.06] };
    p.legR = { hip: [-0.16, -0.18, 0.10], kneeX: 0.32, ankle: [-0.14, 0, -0.06] };

    p.armL = {
      shoulder: [-0.55, 0.25, -0.58],
      elbow: [-1.15, -0.25, 0.25],
      hand: [-0.25, -0.4, 0],
      thumbZ: 0.4,
      indexCurl: 0.25,
      otherCurl: 0.35,
    };
    p.armR = {
      shoulder: [-0.55, -0.25, 0.58],
      elbow: [-1.15, 0.25, -0.25],
      hand: [-0.25, 0.4, 0],
      thumbZ: -0.4,
      indexCurl: 0.25,
      otherCurl: 0.35,
    };

    // Asymmetric wince!
    p.upperLidL = -0.25;
    p.upperLidR = -0.68;
    p.lowerLidL = 0.32;
    p.lowerLidR = 0.65;
    p.browPosY = [-0.015, 0.035];
    p.browRotZ = [0.24, -0.18];
    p.morphs = [0, 0, 0, 0.45, 0.65];
    p.teethScaleY = 0.45;
  }

  return p;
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
  rig.eyeL.browPivot.position.y = 0.195 + pose.browPosY[0];
  rig.eyeR.browPivot.position.y = 0.195 + pose.browPosY[1];
  rig.eyeL.browPivot.rotation.z = pose.browRotZ[0];
  rig.eyeR.browPivot.rotation.z = pose.browRotZ[1];

  // Morphs & inner mouth
  for (let i = 0; i < pose.morphs.length; i++) {
    rig.mouthMesh.morphTargetInfluences[i] = pose.morphs[i];
  }
  rig.teeth.scale.set(1, Math.max(0.01, pose.teethScaleY), 1);
  rig.teeth.visible = pose.teethScaleY > 0.08;
  rig.tongue.scale.setScalar(Math.max(0.01, pose.tongueScale));
  rig.tongue.visible = pose.tongueScale > 0.15;

  // Arms
  const applyArm = (arm, a) => {
    arm.shoulder.rotation.set(...a.shoulder);
    arm.elbow.rotation.set(...a.elbow);
    arm.hand.rotation.set(...a.hand);
    arm.thumb.basePivot.rotation.z = a.thumbZ;
    arm.indexFinger.basePivot.rotation.x = -a.indexCurl * 0.55;
    arm.indexFinger.midPivot.rotation.x = -a.indexCurl * 0.6;
    arm.otherFingers.rotation.x = -a.otherCurl * 0.55;
    for (const tip of arm.otherFingerTips) {
      tip.rotation.x = -a.otherCurl * 0.65;
    }
  };
  applyArm(rig.armL, pose.armL);
  applyArm(rig.armR, pose.armR);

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
    rig.bat.position.set(0, -0.09, 0.03);
    rig.bat.rotation.set(-Math.PI * 0.46, 0, -0.15);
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

    // Secondary spring state for cap & tzitzis follow-through
    this.capSpringVel = 0;
    this.capSpringY = 0;
    this.prevTorsoY = 0.78;
    this.prevPelvisX = 0;
    this.tzitzisSwayX = 0;
    this.tzitzisSwayZ = 0;
    this.tzitzisVelX = 0;
    this.tzitzisVelZ = 0;

    // Current interpolated pose
    this.currentPose = evaluateStatePose(this.state, 0, { showBat: this.showBat });

    // Optional manual expression override (null = animation-driven)
    this.expressionOverride = null;
  }

  setState(nextState) {
    if (this.state === nextState) return;
    this.state = nextState;
    this.stateTime = 0;
  }

  setPointer(nx, ny) {
    this.pointer.set(clamp(nx, -1, 1), clamp(ny, -1, 1));
  }

  triggerPoke() {
    this.pokeImpulse = 1.0;
    this.blinkProgress = 0.01;
  }

  setExpressionOverride(presetOrNull) {
    this.expressionOverride = presetOrNull;
  }

  update(rawDt) {
    const dt = Math.min(rawDt, 0.05);
    this.time += dt;
    this.stateTime += dt;

    // 1. Evaluate target pose for current state
    const target = evaluateStatePose(this.state, this.stateTime, { showBat: this.showBat });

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

    // Blend cursor look into eyes & subtle torso head-turn
    const lookYaw = this.smoothPointer.x * 0.24 + this.saccadeCurrent.x;
    const lookPitch = this.smoothPointer.y * 0.16 + this.saccadeCurrent.y;
    target.eyeGaze[0] += lookYaw;
    target.eyeGaze[1] += lookPitch;
    if (this.followCursor) {
      target.torsoRot[1] += this.smoothPointer.x * 0.16;
      target.torsoRot[0] -= this.smoothPointer.y * 0.09;
    }

    // 3. Natural randomized blinking (with occasional double-blinks)
    let blinkClose = 0;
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
        target.morphs = [0.95, 0, 0.1, 0, 0];
        target.browPosY = [0.025, 0.025];
        target.browRotZ = [0, 0];
        target.teethScaleY = 0.9;
      } else if (ex === 'smirk') {
        target.morphs = [0.2, 0.95, 0, 0, 0];
        target.browPosY = [0.06, -0.015];
        target.browRotZ = [-0.22, 0.14];
        target.teethScaleY = 0.6;
      } else if (ex === 'laugh') {
        target.morphs = [0.3, 0, 1.0, 0, 0];
        target.upperLidL = -0.26;
        target.upperLidR = -0.26;
        target.lowerLidL = 0.22;
        target.lowerLidR = 0.22;
        target.teethScaleY = 1.05;
        target.tongueScale = 1.05;
      } else if (ex === 'shock') {
        target.morphs = [0, 0, 0.1, 0.95, 0];
        target.upperLidL = -0.98;
        target.upperLidR = -0.98;
        target.browPosY = [0.075, 0.075];
        target.teethScaleY = 0.2;
      } else if (ex === 'oops') {
        target.morphs = [0, 0, 0, 0.35, 0.75];
        target.upperLidL = -0.28;
        target.upperLidR = -0.68;
        target.browPosY = [-0.01, 0.03];
        target.browRotZ = [0.24, -0.18];
      }
    }

    // 5. Interactive poke squash bounce
    if (this.pokeImpulse > 0.001) {
      this.pokeImpulse = damp(this.pokeImpulse, 0, 10, dt);
      const sq = Math.sin(this.pokeImpulse * Math.PI * 3) * this.pokeImpulse * 0.14;
      target.torsoScale[0] += sq;
      target.torsoScale[1] -= sq * 1.1;
      target.torsoScale[2] += sq;
      target.capOffsetY += Math.max(0, -sq) * 0.45;
    }

    // 6. Smoothly damp currentPose -> targetPose across every channel
    const c = this.currentPose;
    const sp = 11.5;

    const dampArr = (a, b, lam = sp) => {
      for (let i = 0; i < a.length; i++) a[i] = damp(a[i], b[i], lam, dt);
    };

    dampArr(c.pelvisPos, target.pelvisPos, sp);
    dampArr(c.pelvisRot, target.pelvisRot, sp);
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
    c.tongueScale = damp(c.tongueScale, target.tongueScale, 16, dt);

    const dampArm = (ca, ta) => {
      dampArr(ca.shoulder, ta.shoulder, sp);
      dampArr(ca.elbow, ta.elbow, sp);
      dampArr(ca.hand, ta.hand, sp);
      ca.thumbZ = damp(ca.thumbZ, ta.thumbZ, 16, dt);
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
    const velY = (curY - this.prevTorsoY) / Math.max(dt, 0.001);
    const velX = (curX - this.prevPelvisX) / Math.max(dt, 0.001);
    this.prevTorsoY = curY;
    this.prevPelvisX = curX;
    const springForce = -120 * this.capSpringY - 12 * this.capSpringVel - velY * 0.25;
    this.capSpringVel += springForce * dt;
    this.capSpringY = clamp(this.capSpringY + this.capSpringVel * dt, -0.04, 0.07);

    // Tzitzis pendulum sway driven by stride, jumps & torso tilt
    const strideDrive = this.state === 'run' ? Math.sin(this.stateTime * ((Math.PI * 2) / 0.72)) * 0.35 : 0;
    const targetSwayZ = clamp(strideDrive - velX * 0.45 - c.torsoRot[2] * 0.8, -0.45, 0.45);
    const targetSwayX = clamp(-velY * 0.16 + c.torsoRot[0] * 0.5, -0.4, 0.4);
    const tzForceX = 65 * (targetSwayX - this.tzitzisSwayX) - 7.5 * this.tzitzisVelX;
    const tzForceZ = 65 * (targetSwayZ - this.tzitzisSwayZ) - 7.5 * this.tzitzisVelZ;
    this.tzitzisVelX += tzForceX * dt;
    this.tzitzisVelZ += tzForceZ * dt;
    this.tzitzisSwayX = clamp(this.tzitzisSwayX + this.tzitzisVelX * dt, -0.5, 0.5);
    this.tzitzisSwayZ = clamp(this.tzitzisSwayZ + this.tzitzisVelZ * dt, -0.5, 0.5);

    // Apply pose + cap spring + tzitzis sway to rig
    applyPoseToRig(this.rig, c);
    this.rig.capPivot.position.y += this.capSpringY;
    this.rig.capPivot.rotation.x -= this.capSpringY * 1.4;

    if (this.rig.tzitzisPivots) {
      const breeze = Math.sin(this.time * 2.1) * 0.025;
      const { TzitzisFL, TzitzisFR, TzitzisBL, TzitzisBR } = this.rig.tzitzisPivots;
      TzitzisFL.rotation.set(0.08 + this.tzitzisSwayX + strideDrive * 0.6, 0, 0.11 + this.tzitzisSwayZ + breeze);
      TzitzisFR.rotation.set(0.08 + this.tzitzisSwayX - strideDrive * 0.6, 0, -0.11 + this.tzitzisSwayZ - breeze);
      TzitzisBL.rotation.set(-0.07 + this.tzitzisSwayX - strideDrive * 0.5, 0, 0.11 + this.tzitzisSwayZ - breeze);
      TzitzisBR.rotation.set(-0.07 + this.tzitzisSwayX + strideDrive * 0.5, 0, -0.11 + this.tzitzisSwayZ + breeze);
    }
  }
}

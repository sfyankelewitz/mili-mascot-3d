import * as THREE from 'three';
import { ANIMATION_STATES, applyPoseToRig, evaluateStatePose } from './MiliAnimator.js';

/**
 * Samples our natural procedural animations into standard Three.js AnimationClips
 * so GLTFExporter embeds full game-ready animations inside exported .glb files!
 */
export function bakeMiliAnimationClips(rig, fps = 30) {
  const trackedNodes = [
    rig.pelvis,
    rig.torso,
    rig.capPivot,
    rig.eyeL.eyeballGroup,
    rig.eyeR.eyeballGroup,
    rig.eyeL.upperLid,
    rig.eyeR.upperLid,
    rig.eyeL.lowerLid,
    rig.eyeR.lowerLid,
    rig.eyeL.browPivot,
    rig.eyeR.browPivot,
    rig.armL.shoulder,
    rig.armL.elbow,
    rig.armL.hand,
    rig.armL.thumb.basePivot,
    rig.armL.thumb.midPivot,
    rig.armL.indexFinger.basePivot,
    rig.armL.indexFinger.midPivot,
    rig.armL.otherFingers,
    rig.armR.shoulder,
    rig.armR.elbow,
    rig.armR.hand,
    rig.armR.thumb.basePivot,
    rig.armR.thumb.midPivot,
    rig.armR.indexFinger.basePivot,
    rig.armR.indexFinger.midPivot,
    rig.armR.otherFingers,
    rig.legL.hip,
    rig.legL.knee,
    rig.legL.ankle,
    rig.legR.hip,
    rig.legR.knee,
    rig.legR.ankle,
    rig.mouthMesh,
    rig.bat,
    rig.tzitzisPivots.TzitzisFL,
    rig.tzitzisPivots.TzitzisFR,
    rig.tzitzisPivots.TzitzisBL,
    rig.tzitzisPivots.TzitzisBR,
  ];

  const clips = [];

  for (const stateMeta of ANIMATION_STATES) {
    const duration = stateMeta.loopDuration;
    const frameCount = Math.max(12, Math.round(duration * fps));
    const times = [];

    const posSamples = new Map();
    const quatSamples = new Map();
    const scaleSamples = new Map();
    const morphSamples = [];

    for (const node of trackedNodes) {
      posSamples.set(node.name, []);
      quatSamples.set(node.name, []);
      scaleSamples.set(node.name, []);
    }

    for (let f = 0; f <= frameCount; f++) {
      const t = (f / frameCount) * duration;
      times.push(t);

      // Keep bat/prop in batWorldPivot for a clean single GLTF hierarchy during clip baking
      const hasProp = rig.propMode !== 'none';
      const pose = evaluateStatePose(stateMeta.id, t, { showBat: stateMeta.id === 'heroBat' && hasProp });
      if (pose.batMode === 'handR') {
        pose.batMode = 'hidden';
      }
      applyPoseToRig(rig, pose);
      rig.bat.visible = hasProp;
      rig.bat.scale.setScalar(hasProp && pose.batMode !== 'hidden' ? 1 : 0.0001);

      for (const node of trackedNodes) {
        posSamples.get(node.name).push(node.position.x, node.position.y, node.position.z);
        quatSamples.get(node.name).push(
          node.quaternion.x,
          node.quaternion.y,
          node.quaternion.z,
          node.quaternion.w
        );
        scaleSamples.get(node.name).push(node.scale.x, node.scale.y, node.scale.z);
      }

      morphSamples.push(...rig.mouthMesh.morphTargetInfluences);
    }

    const tracks = [];
    for (const node of trackedNodes) {
      tracks.push(
        new THREE.VectorKeyframeTrack(`${node.name}.position`, times, posSamples.get(node.name)),
        new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, quatSamples.get(node.name)),
        new THREE.VectorKeyframeTrack(`${node.name}.scale`, times, scaleSamples.get(node.name))
      );
    }

    tracks.push(
      new THREE.NumberKeyframeTrack(
        `${rig.mouthMesh.name}.morphTargetInfluences`,
        times,
        morphSamples
      )
    );

    clips.push(new THREE.AnimationClip(stateMeta.id, duration, tracks));
  }

  return clips;
}

# Mili 3D — Game Character & Website Mascot (`milimgames.com`)

A completely 3D, naturally animated, expressive character rig for **Mili** (featuring the Hebrew **מ** badge, baseball cap, stitched seams, wristbands, high-top sneakers, and wooden bat) built in Three.js with:

- **10 Full-Body Game Animations**: `heroBat`, `idle`, `run`, `jump`, `win`, `swing`, `wave`, `laugh`, `skeptical`, and `oops`.
- **Pixar-Style Facial Rig**: Glossy iris/cornea eyes, cursor & saccade tracking, randomized blinking (with double-blinks), independent 3D eyebrows (for asymmetrical smirks), morphable 3D mouth cavity (`smile`, `smirk`, `openLaugh`, `oh`, `frown`), upper teeth, and tongue.
- **Secondary Spring Physics**: Cap follow-through bounce, squash-and-stretch breathing, and interactive click/poke reactions.
- **One-Click Animated `.GLB` Export**: Bakes all 10 `AnimationClip`s + PBR textures + morph targets into `mili-game-character.glb` for Three.js, React Three Fiber, Unity, Godot, or Blender.
- **Drop-In `<mili-mascot>` Web Component**: Embed directly on `milimgames.com` with `mili.react('win')` game event hooks.

## Preview Locally (Zero-Build)

Run a local static server from this folder:

```powershell
python -m http.server 5173
```

Then open `http://localhost:5173` in your browser.

*(Or with Node/Vite if your environment trusts npm registry certs: `npm install && npm run dev`.)*

## Embed on `milimgames.com`

Copy `src/mili/` to your site and drop in `<mili-mascot>`:

```html
<script type="module" src="/mili/MiliWebComponent.js"></script>
<mili-mascot id="mili" state="heroBat" transparent track-cursor style="width:340px;height:400px;"></mili-mascot>

<script>
  const mili = document.getElementById('mili');
  // Game hooks: 'win' | 'homerun' | 'wrong' | 'hello' | 'think' | 'run' | 'jump' | 'laugh'
  mili.react('win');
</script>
```

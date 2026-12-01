# KinoDrop Oscar studio scene

`oscar-studio.mp4` is a code-rendered film from the supplied GLB, not an AI-generated video.

- Duration: approximately 8 seconds.
- Delivery: H.264, 1080 × 1080, constant 60 fps, fast-start MP4.
- Motion: descent and a soft landing, then one complete rotation through the figure's right shoulder.
- Artwork: `oscar_trophy.glb`, supplied by the user. Oscar Trophy by thegraphicsgeek, CC BY 4.0. See `MODEL-CREDITS.md` for source and attribution. Geometry is preserved; scale, materials and lighting are adapted for the website.
- Source recording: `oscar-studio-film.mp4`.
- Still/fallback: `oscar-studio-poster.webp`.
- Re-render: open `../../tools/oscar-render.html` after `npm run build:oscar-render`.

The actual page uses the same live 3D scene so scroll direction, reversal and pauses can be rendered continuously without video seeking or hundreds of JPEG requests. Six real SpotLights illuminate the mesh, accompanied by a symmetric fan of soft stage beams. They hold white for 1.75 seconds and blend to gold over 2.1 seconds. This colour cue runs independently of the fall and scroll position, including after scroll restoration and early wheel input. Reduced motion suppresses the fall and rotation but retains the gentle non-spatial colour fade.

Broad softboxes and neutral reflection fill keep the legs and face readable; reduced light peaks and a consistent satin-polished gold material replace the legacy mirror-like material maps. The supplied plinth stays static while the gold figure descends and rotates. The full-height canvas sits behind the title; the landed sculpture is below the title.

Three.js 0.180.0, GLTFLoader and the complete GLB are embedded in `oscars.bundle.js`, a classic deferred script. Textures are embedded inside the GLB and decoded from local blob URLs. The public HTML does not use module imports or fetch a model, avoiding module CORS restrictions when opened through `file://`. Keep the HTML with its CSS and assets folder. External fonts/posters still require internet; fonts have system fallbacks. WebGL must be enabled for live 3D, otherwise the local poster is shown. The browser automation environment only allows HTTP(S), so direct-file runtime verification was not possible here.

Rebuild the page: `npm run build:oscars`. Rebuild export: `npm run build:oscar-render`. To replace the model, update `oscar_trophy.glb`, its credits and any mesh-specific setup, then rebuild both bundles. `build:sculpture` is only the legacy procedural generator, no longer used by the page. Checks: `node tools/check-oscar-page.mjs` for packaging, and `node tools/check-oscar-motion.mjs` for fresh/restored loads, scroll/resize interruptions and reduced motion. Three.js's MIT license is included in `../vendor/three.LICENSE.txt`.

Historical notes are linked to the Academy's official statuette page from the site. Model credits are also displayed below the collection.

# Drawn cockpit reconstruction

The trainer draws the Lunar Module FDAI and the related Panel 3 / Panel 1 switches. It does not use cockpit photographs as live textures. Compare photographs remain under the bench view for checking legends and detents.

References:

- [Apollo 15 Falcon closeout photos](https://www.apollojournals.org/alsj/a15/a15LMCloseOutPhotos.html), NASA negatives scanned by Paul Fjeld
- [Apollo Lunar Surface Journal LM FDAI reference](https://www.apollojournals.org/alsj/alsj-FDAI.html) (Antares instrument photograph)

Drawn features that follow those photographs:

- FDAI: gray octagonal bezel, four corner screws, cream ROLL / PITCH / YAW RATE windows, black rate arrows, amber error needles, white reticle, gray roll yoke, red gimbal-lock sectors on the fixed roll ring, ivory/black eight-ball with tens numerals
- Panel 3: STAB / CONT legends, three-position paddles (AUTO / MODE CONT up, ATT HOLD / PULSE to the right, OFF / DIR down), PGNS guard, orange boots, hexagonal nuts
- GUID CONT: two-position locking PGNS / AGS toggle

The ball is an orthographic sphere. Vehicle motion is a training response, not an LM inertia model. Bump the service worker cache after changing `js/fdai.js` or `js/panels.js`.

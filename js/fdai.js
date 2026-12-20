(() => {
  "use strict";

  // The fixed face uses NASA's Apollo 15 LM-10 closeout negative lm10-co1.jpg
  // (Panel 2), scanned by Paul Fjeld. Perspective corrected and retouched only
  // where the live parts and adjacent panel intruded. Layout cross-checked
  // against the Antares photo (reference only; no pixels used).
  // https://www.apollojournals.org/alsj/a15/a15LMCloseOutPhotos.html
  const face = new Image();
  const ready = new Promise((resolve) => {
    face.onload = () => resolve(true);
    face.onerror = () => resolve(false);
  });
  face.src = new URL("../img/fdai-face.webp", document.currentScript.src).href;

  const SIZE = 640, CX = 301, CY = 338, R = 125;
  const DEG = Math.PI / 180;
  const TEX_P = 1440, TEX_Y = 720;
  const BALL = 360;
  const axes = ["roll", "pitch", "yaw"];
  const rateWindows = [
    { x: 313, y: 130, range: 88, turn: 0 },
    { x: 511, y: 324, range: 82, turn: Math.PI / 2 },
    { x: 317, y: 528, range: 86, turn: Math.PI }
  ];

  const finite = (n) => Number.isFinite(n) ? n : 0;
  const angle = (n) => (finite(n) % 360 + 360) % 360;
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const deflection = (value, scale) =>
    Number.isFinite(scale) && scale > 0 ? clamp(finite(value) / scale, -1, 1) : 0;

  function surface(width, height) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas.getContext("2d");
  }

  function line(g, x0, y0, x1, y1) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }

  // Artwork in angular coordinates, not screen coordinates. Pitch meridians
  // are great semicircles about the yaw poles; yaw parallels are small circles.
  // Handbook-style tens numerals ("3", "33"), emphasized yaw-zero graduations,
  // sparse minor ticks, and interrupted meridians leave space around the ink.
  function makeBallTexture() {
    const g = surface(TEX_P, TEX_Y);
    const ppd = TEX_P / 360;
    const p = (n) => n * ppd;
    const y = (n) => (n + 90) * ppd;
    const ivory = "#ded9c6", black = "#242526", darkInk = "#4a4940", lightInk = "#d5cead";
    const ink = (pitch) => pitch < 180 ? darkInk : lightInk;

    g.fillStyle = ivory;
    g.fillRect(0, 0, TEX_P / 2, TEX_Y);
    g.fillStyle = black;
    g.fillRect(TEX_P / 2, 0, TEX_P / 2, TEX_Y);

    // The LM's red warnings are on the fixed, photographed roll ring.
    // Unlike the Command Module FDAI, this sphere has no red pole caps.

    for (let pitch = 0; pitch < 360; pitch += 5) {
      g.strokeStyle = ink(pitch);
      g.lineWidth = pitch % 30 === 0 ? 2 : 1.4;
      for (const yaw of [-70, -60, -45, -30, -15, 15, 30, 45, 60, 70]) {
        const tick = pitch % 15 === 0 ? 1.15 : 0.55;
        if (pitch % 30 !== 0 || Math.abs(yaw) % 30 !== 0) {
          line(g, p(pitch), y(yaw - tick), p(pitch), y(yaw + tick));
        }
      }
    }

    for (let pitch = 0; pitch < 360; pitch++) {
      const major = pitch % 10 === 0;
      const whole = pitch % 5 === 0;
      g.strokeStyle = ink(pitch);
      g.lineWidth = major ? 2.2 : whole ? 1.7 : 1.1;
      const tick = major ? 2.7 : whole ? 1.85 : 1.1;
      line(g, p(pitch), y(-tick), p(pitch), y(tick));
    }
    for (const [start, end] of [[0, 180], [180, 360]]) {
      g.strokeStyle = ink(start);
      g.lineWidth = 2.6;
      line(g, p(start), y(0), p(end), y(0));
      for (const yaw of [-60, 60]) {
        g.lineWidth = 1.8;
        line(g, p(start), y(yaw), p(end), y(yaw));
      }
    }

    function number(label, pitch, yaw, color, size) {
      g.save();
      g.translate(p(pitch), y(yaw));
      // Positive texture u points up on the unrolled ball; positive v right.
      g.rotate(Math.PI / 2);
      g.fillStyle = color;
      g.font = `${size}px "Arial Narrow", Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(label, 0, 0);
      g.restore();
    }

    for (let pitch = 0; pitch <= 360; pitch += 30) {
      const seam = pitch % 180 === 0;
      if (!seam) {
        g.strokeStyle = ink(pitch);
        g.lineWidth = 3.2;
        for (const [a, b] of [[-74, -64], [-56, -34], [-26, -5], [5, 26], [34, 56], [64, 74]]) {
          line(g, p(pitch), y(a), p(pitch), y(b));
        }
      }
      for (const yaw of [-60, -30, -8, 8, 30, 60]) {
        if (Math.abs(yaw) === 60 && pitch % 60 !== 0) continue;
        if (seam) {
          g.fillStyle = ivory;
          g.beginPath();
          g.ellipse(p(pitch), y(yaw), 10, 7, 0, 0, Math.PI * 2);
          g.fill();
        }
        number(String((pitch % 360) / 10), pitch, yaw, seam ? darkInk : ink(pitch), 15);
      }
      if (seam) continue;
      for (const yaw of [-60, -30, 30, 60]) {
        const label = String(((yaw + 360) % 360) / 10);
        number(label, pitch + 15, yaw, ink(pitch + 15), 13);
      }
    }
    return g.getImageData(0, 0, TEX_P, TEX_Y).data;
  }

  // The orthographic near hemisphere is sampled by inverse rotation. Using a
  // single continuous surface avoids flat strips, back-face markings and seams.
  // Keep the sphere geometry and lighting fixed to the instrument, not its ink.
  let globe;
  function makeGlobe() {
    const g = surface(BALL, BALL);
    const frame = g.createImageData(BALL, BALL);
    const samples = [];
    for (let row = 0; row < BALL; row++) {
      for (let column = 0; column < BALL; column++) {
        const x = (column + 0.5) * 2 / BALL - 1;
        const y = 1 - (row + 0.5) * 2 / BALL;
        const distance = Math.hypot(x, y);
        const alpha = clamp((1 - distance) * BALL / 2 + 0.5, 0, 1);
        if (alpha === 0) continue;
        const z = Math.sqrt(Math.max(0, 1 - distance * distance));
        const i = (row * BALL + column) * 4;
        frame.data[i + 3] = 255 * alpha;
        const diffuse = Math.max(0, -0.39 * x + 0.43 * y + 0.81 * z);
        const light = 0.64 + 0.32 * diffuse - 0.09 * (1 - z) ** 2
          + 0.075 * Math.max(0, -0.21 * x + 0.23 * y + 0.95 * z) ** 14;
        samples.push(x, y, z, light, i);
      }
    }
    return { g, frame, samples: new Float32Array(samples), paint: makeBallTexture() };
  }

  function projectBall(roll, pitch, yaw) {
    globe ||= makeGlobe();
    const { g, frame, samples, paint } = globe;
    if (roll === globe.roll && pitch === globe.pitch && yaw === globe.yaw) return g.canvas;

    const sr = Math.sin(roll), cr = Math.cos(roll);
    const sp = Math.sin(pitch), cp = Math.cos(pitch);
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    const pixel = frame.data;
    for (let j = 0; j < samples.length; j += 5) {
      const x = samples[j], y = samples[j + 1], z = samples[j + 2];
      const light = samples[j + 3], dest = samples[j + 4];

      // Undo the roll frame, then yaw and pitch. The sight-line through the
      // reticle samples sin(yaw), sin(pitch)*cos(yaw), cos(pitch)*cos(yaw).
      const xr = cr * x + sr * y, yr = cr * y - sr * x;
      const xb = cy * xr + sy * z, zy = cy * z - sy * xr;
      const yb = cp * yr + sp * zy, zb = cp * zy - sp * yr;
      let u = Math.atan2(yb, zb) * (TEX_P / (2 * Math.PI));
      if (u < 0) u += TEX_P;
      if (u === TEX_P) u = 0;
      const v = (0.5 + Math.asin(clamp(xb, -1, 1)) / Math.PI) * (TEX_Y - 1);
      const col = Math.floor(u), row = Math.floor(v);
      const du = u - col, dv = v - row;
      const nextCol = col + 1 === TEX_P ? 0 : col + 1;
      const nextRow = Math.min(row + 1, TEX_Y - 1);
      const a = (row * TEX_P + col) * 4, b = (row * TEX_P + nextCol) * 4;
      const c = (nextRow * TEX_P + col) * 4, d = (nextRow * TEX_P + nextCol) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const top = paint[a + channel] * (1 - du) + paint[b + channel] * du;
        const bottom = paint[c + channel] * (1 - du) + paint[d + channel] * du;
        pixel[dest + channel] = light * (top * (1 - dv) + bottom * dv);
      }
    }
    g.putImageData(frame, 0, 0);
    Object.assign(globe, { roll, pitch, yaw });
    return g.canvas;
  }

  function polygon(g, points) {
    g.beginPath();
    g.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
    g.closePath();
    g.fill();
  }

  function drawYoke(g, roll) {
    // The narrow metal roll member moves with the ball. It is not the fixed
    // sight, which is the fine cross on the instrument glass drawn last.
    g.save();
    g.translate(CX, CY);
    g.rotate(-roll);
    const metal = g.createLinearGradient(-7, 0, 7, 0);
    metal.addColorStop(0, "#25313a");
    metal.addColorStop(0.35, "#43515a");
    metal.addColorStop(0.55, "#8d9794");
    metal.addColorStop(0.8, "#596571");
    metal.addColorStop(1, "#333f49");
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(-6, -R + 1);
    g.quadraticCurveTo(-3, 0, -6, R - 1);
    g.lineTo(3, R - 1);
    g.quadraticCurveTo(10, 0, 3, -R + 1);
    g.closePath();
    g.fill();

    g.fillStyle = "#e0d9c5";
    polygon(g, [[-7, -R + 5], [6, -R + 5], [-0.5, -R - 8]]);
    g.fillStyle = "#68777e";
    polygon(g, [[-6, R - 7], [5, R - 7], [4, R + 3], [-5, R + 3]]);
    g.restore();
  }

  function drawReticle(g) {
    // LM fixed sight: a fine continuous cross, not the CM inverted wing
    // or a broken HUD crosshair. The photo's neutral roll yoke is separate.
    for (const [ink, width] of [["#242626", 2.35], ["#e6debf", 1.2]]) {
      g.strokeStyle = ink;
      g.lineWidth = width;
      line(g, CX - 120, CY, CX + 120, CY);
      line(g, CX, CY - 109, CX, CY + 109);
    }
  }

  function drawRate(g, def, i) {
    const { x, y, turn, range } = rateWindows[i];
    g.save();
    g.translate(x + (i === 1 ? 0 : def * range),
      y + (i === 1 ? def * range : 0));
    g.rotate(turn);
    g.fillStyle = "#171b1b";
    polygon(g, [[-0.8, -9], [0.8, -9], [0.9, -4], [4.1, 1],
      [3, 4], [0, 10.1], [-3, 4], [-4.1, 1], [-0.9, -4]]);
    g.restore();
  }

  function drawError(g, def, i) {
    const radial = [0, Math.PI / 2, Math.PI][i];
    const spread = [24, 28, 22][i] * DEG;
    const start = [157, 162, 151][i], end = [76, 80, 78][i];
    g.save();
    g.translate(CX, CY);
    g.rotate(radial + (i === 2 ? -def : def) * spread);
    g.lineCap = "round";
    g.strokeStyle = "#442f1b";
    g.lineWidth = 4;
    line(g, 0, -start, 0, -end);
    g.strokeStyle = "#d99b37";
    g.lineWidth = 2.6;
    line(g, 0, -start, 0, -end);
    g.strokeStyle = "#f3ca70";
    g.lineWidth = 0.7;
    line(g, -0.5, -start + 1, -0.5, -end);
    g.restore();
  }

  function drawFallback(g) {
    // Keeps the indicators legible if the photograph is still loading or the
    // network is unavailable before the trainer's offline cache is installed.
    g.fillStyle = "#8b9090";
    g.fillRect(0, 0, SIZE, SIZE);
    g.fillStyle = "#20282d";
    polygon(g, [[220, 100], [422, 100], [550, 227], [550, 419],
      [422, 547], [222, 547], [98, 418], [98, 222]]);
    g.strokeStyle = "#7a786e";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(CX, CY, R + 11, 0, Math.PI * 2);
    g.stroke();
    rateWindows.forEach(({ x, y, turn, range }, i) => {
      g.save();
      g.translate(x, y);
      g.rotate(turn);
      g.fillStyle = "#e1ddc8";
      g.fillRect(-range - 4, -7, (range + 4) * 2, 14);
      g.strokeStyle = "#b0aa96";
      g.lineWidth = 1.5;
      for (let j = -5; j <= 5; j++) line(g, j * range / 5, 7, j * range / 5, j ? 13 : 17);
      g.fillStyle = "#e1ddc8";
      g.font = "bold 12px sans-serif";
      g.textAlign = "center";
      if (i !== 0) g.rotate(Math.PI);
      g.fillText(`${axes[i].toUpperCase()} RATE`, 0, i === 0 ? -12 : i === 1 ? -11 : 22);
      g.restore();
    });
  }

  let instrument;
  function fixedFace() {
    if (instrument) return instrument;
    const g = surface(SIZE * 2, SIZE * 2);
    g.scale(2, 2);
    g.drawImage(face, 0, 0, SIZE, SIZE);
    // Trace these printed legends from the closeout photo. Preserve the
    // original cream windows, tick marks, zeroes and red ring warnings.
    g.fillStyle = "#d4d0b9";
    g.textAlign = "center";
    g.font = "700 13px Arial, sans-serif";
    g.fillText("ROLL RATE", 312, 120);
    g.font = "700 11px Arial, sans-serif";
    g.fillText("YAW RATE", 318, 546);
    [..."PITCH RATE"].forEach((letter, i) => g.fillText(letter, 528, 263 + 14 * i));
    instrument = g.canvas;
    return instrument;
  }

  function drawGlass(g) {
    const glare = g.createLinearGradient(237, 232, 343, 358);
    glare.addColorStop(0, "rgba(255,248,227,.13)");
    glare.addColorStop(.45, "rgba(255,248,227,.04)");
    glare.addColorStop(1, "rgba(255,248,227,0)");
    g.fillStyle = glare;
    // A soft reflection near the top edge of the glass, in cockpit
    // coordinates so it does not turn with the ball or its painted marks.
    g.beginPath();
    g.ellipse(255, 263, 57, 14, -.58, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(12,21,24,.29)";
    g.lineWidth = 2;
    g.beginPath();
    g.arc(CX, CY, R - 1, 0, Math.PI * 2);
    g.stroke();
  }

  const lastFrame = new WeakMap();
  // Angles in degrees, rates in degrees/sec, and scale in the units of the
  // corresponding input. Signs are trainer control coordinates: roll/yaw
  // positive right, pitch positive up. Rate needles point against motion;
  // error needles take a signed correction (desired minus actual).
  function draw(canvas, { roll, pitch, yaw, rate, rateScale = 5, errors, errorScale = 5 } = {}) {
    const g = canvas.getContext("2d");
    const width = canvas.width, height = canvas.height;
    if (!g || !width || !height) return;
    const scale = Math.min(width, height) / SIZE;
    const r = angle(roll), p = angle(pitch), y = angle(yaw);
    const rates = axes.map((axis) => deflection(rate?.[axis], rateScale));
    const commands = axes.map((axis) => deflection(errors?.[axis], errorScale));
    const photographed = face.naturalWidth > 0;
    const key = [width, height, photographed, r, p, y, ...rates, ...commands].join(",");
    if (lastFrame.get(canvas) === key) return;
    const sphere = projectBall(r * DEG, p * DEG, y * DEG);

    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, width, height);
    g.translate((width - SIZE * scale) / 2, (height - SIZE * scale) / 2);
    g.scale(scale, scale);
    if (photographed) g.drawImage(fixedFace(), 0, 0, SIZE, SIZE);
    else drawFallback(g);
    g.drawImage(sphere, CX - R, CY - R, 2 * R, 2 * R);
    drawYoke(g, r * DEG);
    drawReticle(g);
    axes.forEach((_, i) => {
      const sign = i === 1 ? 1 : -1;
      drawRate(g, sign * rates[i], i);
      drawError(g, -sign * commands[i], i);
    });
    drawGlass(g);
    g.restore();
    lastFrame.set(canvas, key);
  }

  window.LmFdai = { draw, ready };
})();

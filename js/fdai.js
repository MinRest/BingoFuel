(() => {
  "use strict";

  // Drawn reconstruction of the Lunar Module FDAI. Layout, colors, rate
  // windows, roll-ring warnings, and needle conventions follow the Apollo 15
  // Falcon closeouts and the Antares FDAI photograph. No cockpit photo is
  // used as a texture. The ball is an orthographic eight-ball, not a flat grid.
  const SIZE = 640, CX = 320, CY = 322, R = 118;
  const DEG = Math.PI / 180;
  const TEX_P = 1440, TEX_Y = 720;
  const BALL = 400;
  const axes = ["roll", "pitch", "yaw"];
  const rateWindows = [
    { x: CX, y: CY - R - 52, range: 78, turn: 0, label: "ROLL RATE", ticks: 1, stacked: false },
    { x: CX + R + 52, y: CY, range: 72, turn: Math.PI / 2, label: "PITCH RATE", ticks: 1, stacked: true },
    { x: CX, y: CY + R + 52, range: 78, turn: Math.PI, label: "YAW RATE", ticks: -1, stacked: false }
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

  function octagon(g, x, y, r) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + i * Math.PI / 4;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
  }

  function polygon(g, points) {
    g.beginPath();
    g.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) g.lineTo(...points[i]);
    g.closePath();
    g.fill();
  }

  function screw(g, x, y, slot) {
    const metal = g.createRadialGradient(x - 3, y - 4, 1, x, y, 11);
    metal.addColorStop(0, "#eceee8");
    metal.addColorStop(0.45, "#b7bbb6");
    metal.addColorStop(1, "#5e6462");
    g.fillStyle = metal;
    g.beginPath();
    g.arc(x, y, 10, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#3d4342";
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(x, y, 10, 0, Math.PI * 2);
    g.stroke();
    g.save();
    g.translate(x, y);
    g.rotate(slot);
    g.strokeStyle = "#2a2e2d";
    g.lineWidth = 1.8;
    g.lineCap = "round";
    line(g, -5.5, 0, 5.5, 0);
    g.fillStyle = "rgba(255,255,255,.28)";
    g.beginPath();
    g.arc(-3, -3.5, 2.2, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function makeBallTexture() {
    const g = surface(TEX_P, TEX_Y);
    const ppd = TEX_P / 360;
    const p = (n) => n * ppd;
    const y = (n) => (n + 90) * ppd;
    const ivory = "#e8e2cc", black = "#161718", darkInk = "#2c2b27", lightInk = "#d9d2ba";
    const ink = (pitch) => pitch < 180 ? darkInk : lightInk;

    g.fillStyle = ivory;
    g.fillRect(0, 0, TEX_P / 2, TEX_Y);
    g.fillStyle = black;
    g.fillRect(TEX_P / 2, 0, TEX_P / 2, TEX_Y);

    const band = g.createLinearGradient(0, 0, 14 * ppd, 0);
    band.addColorStop(0, "#8b8d86");
    band.addColorStop(0.5, "#c5c6be");
    band.addColorStop(1, "#8b8d86");
    for (const seam of [0, 180]) {
      g.fillStyle = seam === 0 ? band : "#6a6c66";
      g.fillRect(p(seam) - 5 * ppd, 0, 10 * ppd, TEX_Y);
    }

    for (let pitch = 0; pitch < 360; pitch += 5) {
      g.strokeStyle = ink(pitch);
      g.lineWidth = pitch % 30 === 0 ? 2.1 : 1.15;
      for (const yaw of [-70, -60, -45, -30, -15, 15, 30, 45, 60, 70]) {
        const tick = pitch % 15 === 0 ? 1.2 : 0.5;
        if (pitch % 30 !== 0 || Math.abs(yaw) % 30 !== 0) {
          line(g, p(pitch), y(yaw - tick), p(pitch), y(yaw + tick));
        }
      }
    }
    for (let pitch = 0; pitch < 360; pitch++) {
      const major = pitch % 10 === 0;
      const whole = pitch % 5 === 0;
      g.strokeStyle = ink(pitch);
      g.lineWidth = major ? 2.2 : whole ? 1.4 : 0.9;
      const tick = major ? 2.8 : whole ? 1.8 : 1.05;
      line(g, p(pitch), y(-tick), p(pitch), y(tick));
    }
    for (const [start, end] of [[0, 180], [180, 360]]) {
      g.strokeStyle = ink(start);
      g.lineWidth = 3.2;
      line(g, p(start), y(0), p(end), y(0));
      for (const yaw of [-60, 60]) {
        g.lineWidth = 1.7;
        line(g, p(start), y(yaw), p(end), y(yaw));
      }
    }

    function number(label, pitch, yaw, color, size) {
      g.save();
      g.translate(p(pitch), y(yaw));
      g.rotate(Math.PI / 2);
      g.fillStyle = color;
      g.font = `700 ${size}px "Arial Narrow", Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(label, 0, 0);
      g.restore();
    }

    for (let pitch = 0; pitch <= 360; pitch += 30) {
      const seam = pitch % 180 === 0;
      if (!seam) {
        g.strokeStyle = ink(pitch);
        g.lineWidth = 3.1;
        for (const [a, b] of [[-74, -64], [-56, -34], [-26, -5], [5, 26], [34, 56], [64, 74]]) {
          line(g, p(pitch), y(a), p(pitch), y(b));
        }
      }
      for (const yaw of [-60, -30, -9, 9, 30, 60]) {
        if (Math.abs(yaw) === 60 && pitch % 60 !== 0) continue;
        if (seam) {
          g.fillStyle = ivory;
          g.beginPath();
          g.ellipse(p(pitch), y(yaw), 11, 8, 0, 0, Math.PI * 2);
          g.fill();
        }
        number(String((pitch % 360) / 10), pitch, yaw, seam ? darkInk : ink(pitch), 16);
      }
      if (seam) continue;
      for (const yaw of [-60, -30, 30, 60]) {
        number(String(((yaw + 360) % 360) / 10), pitch + 15, yaw, ink(pitch + 15), 14);
      }
    }
    return g.getImageData(0, 0, TEX_P, TEX_Y).data;
  }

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
        const diffuse = Math.max(0, -0.36 * x + 0.46 * y + 0.81 * z);
        const light = 0.64 + 0.32 * diffuse - 0.09 * (1 - z) ** 2
          + 0.1 * Math.max(0, -0.18 * x + 0.28 * y + 0.94 * z) ** 16;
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

  function drawYoke(g, roll) {
    g.save();
    g.translate(CX, CY);
    g.rotate(-roll);
    const metal = g.createLinearGradient(-10, 0, 12, 0);
    metal.addColorStop(0, "#2c343c");
    metal.addColorStop(0.28, "#6a757c");
    metal.addColorStop(0.48, "#d0d6d1");
    metal.addColorStop(0.72, "#7a858c");
    metal.addColorStop(1, "#2a3238");
    g.fillStyle = metal;
    g.beginPath();
    g.moveTo(-6.5, -R + 2);
    g.quadraticCurveTo(-3, 0, -6.5, R - 2);
    g.lineTo(5, R - 2);
    g.quadraticCurveTo(10, 0, 5, -R + 2);
    g.closePath();
    g.fill();
    g.fillStyle = "#f0ead6";
    polygon(g, [[-8, -R + 2], [7, -R + 2], [0, -R - 12]]);
    g.fillStyle = "#4e585e";
    polygon(g, [[-6, R - 7], [5, R - 7], [4, R + 5], [-5, R + 5]]);
    g.restore();
  }

  function drawReticle(g) {
    g.save();
    g.lineCap = "butt";
    for (const [ink, width] of [["#1a1c1c", 2.6], ["#f2ecda", 1.25]]) {
      g.strokeStyle = ink;
      g.lineWidth = width;
      line(g, CX - 118, CY, CX + 118, CY);
      line(g, CX, CY - 110, CX, CY + 110);
    }
    g.fillStyle = "#f2ecda";
    g.beginPath();
    g.arc(CX, CY, 2.2, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  function drawRate(g, def, i) {
    const { x, y, turn, range } = rateWindows[i];
    g.save();
    g.translate(x + (i === 1 ? 0 : def * range), y + (i === 1 ? def * range : 0));
    g.rotate(turn);
    g.fillStyle = "#121414";
    polygon(g, [
      [-1.1, -7.5], [1.1, -7.5], [1.2, -2.8], [5, 1.2],
      [3.2, 4.2], [0, 9.5], [-3.2, 4.2], [-5, 1.2], [-1.2, -2.8]
    ]);
    g.restore();
  }

  function drawError(g, def, i) {
    const radial = [0, Math.PI / 2, Math.PI][i];
    const spread = [26, 28, 24][i] * DEG;
    const start = [R + 20, R + 22, R + 18][i], end = [R - 48, R - 44, R - 46][i];
    g.save();
    g.translate(CX, CY);
    g.rotate(radial + (i === 2 ? -def : def) * spread);
    g.lineCap = "round";
    g.strokeStyle = "#4a3014";
    g.lineWidth = 4.4;
    line(g, 0, -start, 0, -end);
    g.strokeStyle = "#e8b02a";
    g.lineWidth = 2.7;
    line(g, 0, -start, 0, -end);
    g.strokeStyle = "#ffe27a";
    g.lineWidth = 0.85;
    line(g, -0.6, -start + 1, -0.6, -end);
    g.restore();
  }

  function rateScale(g, spec) {
    const { x, y, turn, range, label, ticks, stacked } = spec;
    g.save();
    g.translate(x, y);
    g.rotate(turn);
    g.fillStyle = "#0e1010";
    g.fillRect(-range - 10, -11, (range + 10) * 2, 22);
    const well = g.createLinearGradient(0, -6, 0, 6);
    well.addColorStop(0, "#9a9b93");
    well.addColorStop(0.35, "#efe9d4");
    well.addColorStop(0.7, "#d8d2bc");
    well.addColorStop(1, "#8f9088");
    g.fillStyle = well;
    g.fillRect(-range - 6, -5.5, (range + 6) * 2, 11);
    g.strokeStyle = "#2a2c2a";
    g.lineWidth = 1;
    g.strokeRect(-range - 6, -5.5, (range + 6) * 2, 11);
    g.strokeStyle = "#efe9d4";
    g.lineWidth = 1.15;
    g.beginPath();
    for (let i = -5; i <= 5; i++) {
      const tx = i * range / 5;
      const tall = i === 0 ? 9 : i % 5 === 0 ? 7 : 5;
      g.moveTo(tx, 5.5 * ticks);
      g.lineTo(tx, 5.5 * ticks + tall * ticks);
    }
    g.stroke();
    g.fillStyle = "#efe9d4";
    g.font = "700 11px Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("0", 0, ticks > 0 ? 20 : -20);
    if (stacked) {
      g.restore();
      g.save();
      g.fillStyle = "#f0ead8";
      g.font = "700 12px Arial, sans-serif";
      g.textAlign = "center";
      [...label].forEach((letter, i) => g.fillText(letter, x + 30, y - 62 + i * 13));
    } else {
      if (turn === Math.PI) g.rotate(Math.PI);
      g.font = "700 13px Arial, sans-serif";
      g.fillStyle = "#f0ead8";
      g.fillText(label, 0, turn === 0 ? -20 : 22);
    }
    g.restore();
  }

  function panelGrain(g) {
    const speck = surface(128, 128);
    const data = speck.getImageData(0, 0, 128, 128);
    for (let i = 0; i < data.data.length; i += 4) {
      const n = 118 + Math.random() * 22;
      data.data[i] = n;
      data.data[i + 1] = n + 2;
      data.data[i + 2] = n + 4;
      data.data[i + 3] = 40;
    }
    speck.putImageData(data, 0, 0);
    const fill = g.createPattern(speck.canvas, "repeat");
    g.fillStyle = fill;
    g.fillRect(0, 0, SIZE, SIZE);
  }

  function drawFace(g) {
    const panel = g.createLinearGradient(0, 0, SIZE, SIZE);
    panel.addColorStop(0, "#9aa19f");
    panel.addColorStop(0.45, "#8b9194");
    panel.addColorStop(1, "#7c8284");
    g.fillStyle = panel;
    g.fillRect(0, 0, SIZE, SIZE);
    panelGrain(g);

    octagon(g, CX, CY, 304);
    const flange = g.createLinearGradient(CX - 210, CY - 220, CX + 230, CY + 250);
    flange.addColorStop(0, "#cfd3d0");
    flange.addColorStop(0.35, "#a4aaa9");
    flange.addColorStop(1, "#6a7071");
    g.fillStyle = flange;
    g.fill();
    g.strokeStyle = "#4e5455";
    g.lineWidth = 2.2;
    g.stroke();

    octagon(g, CX, CY, 292);
    g.fillStyle = "#9ea4a3";
    g.fill();

    octagon(g, CX, CY, 270);
    g.fillStyle = "#121618";
    g.fill();

    const shade = g.createRadialGradient(CX - 40, CY - 50, 40, CX, CY, 270);
    shade.addColorStop(0, "rgba(255,255,255,.04)");
    shade.addColorStop(1, "rgba(0,0,0,.22)");
    g.fillStyle = shade;
    g.fill();

    [1, 3, 5, 7].forEach((i, n) => {
      const a = Math.PI / 8 + i * Math.PI / 4;
      screw(g, CX + Math.cos(a) * 288, CY + Math.sin(a) * 288, (n * 37 + 18) * DEG);
    });

    g.beginPath();
    g.arc(CX, CY, R + 26, 0, Math.PI * 2);
    g.fillStyle = "#0b0e10";
    g.fill();

    const ring = g.createRadialGradient(CX - 8, CY - 10, R, CX, CY, R + 26);
    ring.addColorStop(0, "#1c2226");
    ring.addColorStop(1, "#0a0c0e");
    g.beginPath();
    g.arc(CX, CY, R + 26, 0, Math.PI * 2);
    g.arc(CX, CY, R + 1, 0, Math.PI * 2, true);
    g.fillStyle = ring;
    g.fill();

    g.save();
    g.translate(CX, CY);
    g.fillStyle = "#c4452c";
    for (const [from, to] of [[158, 200], [-22, 18]]) {
      g.beginPath();
      g.arc(0, 0, R + 25, from * DEG, to * DEG);
      g.arc(0, 0, R + 4, to * DEG, from * DEG, true);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = "#e8e1cb";
    g.lineWidth = 1.2;
    for (let i = 0; i < 72; i++) {
      const a = (i * 5 - 90) * DEG;
      const inner = i % 6 === 0 ? R + 6 : i % 2 === 0 ? R + 11 : R + 16;
      line(g, Math.cos(a) * inner, Math.sin(a) * inner, Math.cos(a) * (R + 24), Math.sin(a) * (R + 24));
    }
    g.fillStyle = "#f0ead6";
    polygon(g, [[-7, -R - 8], [7, -R - 8], [0, -R + 2]]);
    g.restore();

    rateWindows.forEach((spec) => rateScale(g, spec));
  }

  function drawGlass(g) {
    const shade = g.createRadialGradient(CX - 22, CY - 28, 16, CX, CY, R);
    shade.addColorStop(0, "rgba(255,248,230,.11)");
    shade.addColorStop(0.42, "rgba(255,248,230,0)");
    shade.addColorStop(1, "rgba(6,10,12,.32)");
    g.beginPath();
    g.arc(CX, CY, R - 1, 0, Math.PI * 2);
    g.fillStyle = shade;
    g.fill();
    g.strokeStyle = "rgba(8,12,14,.55)";
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(CX, CY, R - 1, 0, Math.PI * 2);
    g.stroke();
  }

  let instrument;
  function fixedFace() {
    if (instrument) return instrument;
    const g = surface(SIZE * 2, SIZE * 2);
    g.scale(2, 2);
    drawFace(g);
    instrument = g.canvas;
    return instrument;
  }

  const lastFrame = new WeakMap();
  function draw(canvas, { roll, pitch, yaw, rate, rateScale: scale = 5, errors, errorScale = 5 } = {}) {
    const g = canvas.getContext("2d");
    const width = canvas.width, height = canvas.height;
    if (!g || !width || !height) return;
    const fit = Math.min(width, height) / SIZE;
    const r = angle(roll), p = angle(pitch), y = angle(yaw);
    const rates = axes.map((axis) => deflection(rate?.[axis], scale));
    const commands = axes.map((axis) => deflection(errors?.[axis], errorScale));
    const key = [width, height, r, p, y, ...rates, ...commands].join(",");
    if (lastFrame.get(canvas) === key) return;
    const sphere = projectBall(r * DEG, p * DEG, y * DEG);

    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, width, height);
    g.translate((width - SIZE * fit) / 2, (height - SIZE * fit) / 2);
    g.scale(fit, fit);
    g.drawImage(fixedFace(), 0, 0, SIZE, SIZE);
    g.save();
    g.beginPath();
    g.arc(CX, CY, R, 0, Math.PI * 2);
    g.clip();
    g.drawImage(sphere, CX - R, CY - R, 2 * R, 2 * R);
    g.restore();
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

  window.LmFdai = { draw, ready: Promise.resolve(true) };
})();

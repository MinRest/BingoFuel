// Drawn reconstruction of LM Panel 3 STAB/CONT and the related Panel 1
// attitude switches. Layout, legends, colors, and three-position detents
// follow Apollo 15 Falcon closeouts: AUTO/MODE CONT up, ATT HOLD/PULSE to
// the right, OFF/DIR down. GYRO TEST and IMU CAGE are drawn for orientation.
(() => {
  const control = (key, name, x, y, width, options, type = "paddle") =>
    ({ key, name, x, y, width, options, type });

  const ink = "#f3efe4";
  const faces = {
    center: {
      w: 720, h: 680,
      label: "STAB / CONT section of Lunar Module Panel 3",
      art: panel3Art,
      controls: [
        control("deadband", "AGS ATT DEAD BAND", 92, 150, 78, ["MAX", "MIN"]),
        control("axis.roll", "ROLL ATTITUDE CONTROL", 118, 338, 78, ["MODE CONT", "PULSE", "DIR"]),
        control("axis.pitch", "PITCH ATTITUDE CONTROL", 360, 338, 78, ["MODE CONT", "PULSE", "DIR"]),
        control("axis.yaw", "YAW ATTITUDE CONTROL", 602, 338, 78, ["MODE CONT", "PULSE", "DIR"]),
        control("pgnsMode", "PGNS MODE CONTROL", 118, 548, 78, ["AUTO", "ATT HOLD", "OFF"], "guarded"),
        control("agsMode", "AGS MODE CONTROL", 360, 548, 78, ["AUTO", "ATT HOLD", "OFF"])
      ]
    },
    guide: {
      w: 220, h: 280,
      label: "GUID CONT, beside the commander's FDAI on Panel 1",
      art: guidArt,
      controls: [control("guid", "GUID CONT", 110, 150, 92, ["PGNS", "AGS"], "round")]
    },
    monitor: {
      w: 220, h: 400,
      label: "RATE/ERR MON and ATTITUDE MON, left of the commander's FDAI",
      art: monitorArt,
      controls: [
        control("rateErr", "RATE/ERR MON", 110, 110, 72, ["RNDZ RADAR", "LDG RDR/CMPTR"], "round"),
        control("attMon", "ATTITUDE MON", 110, 300, 72, ["PGNS", "AGS"], "round")
      ]
    },
    rate: {
      w: 220, h: 240,
      label: "RATE SCALE, below the commander's FDAI",
      art: rateArt,
      controls: [control("rateScale", "RATE SCALE", 110, 120, 84, ["25", "5"])]
    },
    rcs: {
      w: 360, h: 240,
      label: "ATT/TRANSL and BAL CPL, lower Panel 1",
      art: rcsArt,
      controls: [
        control("attTrans", "ATT/TRANSL", 110, 124, 84, ["4 JETS", "2 JETS"]),
        control("balCpl", "BAL CPL", 250, 124, 84, ["ON", "OFF"], "round")
      ]
    }
  };

  let hardwareId = 0;
  function t(x, y, text, size = 16, extra = "") {
    return `<text x="${x}" y="${y}" font-size="${size}" ${extra}>${text}</text>`;
  }
  function plaque(x, y, line1, line2) {
    return `<rect x="${x}" y="${y}" width="86" height="44" rx="2" fill="#151515"/>
      ${t(x + 43, y + 18, line1, 12, 'fill="#f4f0e4"')}
      ${t(x + 43, y + 36, line2, 14, 'fill="#f4f0e4" font-weight="700"')}`;
  }
  function bracket(x0, x1, y, label) {
    return `<path d="M${x0} ${y + 10}V${y}H${x1}V${y + 10}" fill="none" stroke="${ink}" stroke-width="2"/>
      ${t((x0 + x1) / 2, y - 6, label, 15, 'letter-spacing="0.12em"')}`;
  }
  function staticSwitch(x, y, kind, detent) {
    const paddle = kind === "round"
      ? `<ellipse cx="0" cy="-46" rx="9" ry="16" fill="#d5d8d3" stroke="#8c918c" stroke-width="1.5"/>
         <rect x="-3.2" y="-36" width="6.4" height="30" rx="1.5" fill="#9aa09b"/>`
      : `<path d="M-12-66 12-66 13.5-32-13.5-32Z" fill="#c9ccc4" stroke="#8d918a" stroke-width="1.2"/>
         <rect x="-3.2" y="-34" width="6.4" height="28" rx="1.5" fill="#9aa09b"/>`;
    const turn = detent === "down" ? 180 : detent === "right" ? 82 : 0;
    return `<g transform="translate(${x} ${y})">
      <ellipse cx="0" cy="2" rx="22" ry="18" fill="#6d7370"/>
      <polygon points="-16,-9 0,-16 16,-9 16,9 0,16 -16,9" fill="#aeb3ae" stroke="#d7dbd4" stroke-width="1"/>
      <ellipse cx="0" cy="-2" rx="11" ry="9" fill="#c45c32"/>
      <g transform="rotate(${turn})">${paddle}</g>
    </g>`;
  }

  function panel3Art() {
    return `
      <rect width="720" height="680" fill="#8c9296"/>
      <rect width="720" height="680" fill="url(#grain-center)" pointer-events="none"/>
      ${t(360, 32, "STAB / CONT", 18, 'letter-spacing="0.18em"')}
      ${t(92, 58, "AGS ATT", 13)}
      ${t(92, 78, "DEAD BAND", 16, 'letter-spacing="0.08em"')}
      ${t(34, 124, "5°", 14)}
      ${t(132, 118, "MAX", 14)}
      ${t(34, 196, "1/3", 12)}
      ${t(132, 196, "MIN", 14)}
      ${plaque(168, 104, "FDAI", "14.4")}
      ${plaque(168, 156, "FDAI", "1.7")}
      ${bracket(250, 560, 52, "GYRO TEST")}
      ${t(400, 118, "PITCH", 13)}
      ${t(300, 198, "YAW", 13)}
      ${t(500, 198, "NEG RT", 13)}
      ${t(568, 114, "L/D/R", 12)}
      ${t(558, 136, "OFF", 13)}
      ${staticSwitch(300, 142, "paddle", "up")}
      ${staticSwitch(500, 142, "round", "up")}
      ${bracket(40, 680, 228, "ATTITUDE CONTROL")}
      ${t(118, 250, "ROLL", 15)}
      ${t(360, 250, "PITCH", 15)}
      ${t(602, 250, "YAW", 15)}
      ${t(70, 332, "MO", 12)}
      ${t(312, 332, "MO", 12)}
      ${t(554, 332, "MO", 12)}
      ${t(150, 332, "CONT", 12)}
      ${t(392, 332, "CONT", 12)}
      ${t(634, 332, "CONT", 12)}
      ${t(186, 338, "PULSE", 13, 'text-anchor="start"')}
      ${t(428, 338, "PULSE", 13, 'text-anchor="start"')}
      ${t(670, 338, "PULSE", 13, 'text-anchor="start"')}
      ${t(118, 412, "DIR", 13)}
      ${t(360, 412, "DIR", 13)}
      ${t(602, 412, "DIR", 13)}
      ${bracket(40, 470, 448, "MODE CONTROL")}
      ${t(118, 478, "PGNS", 15)}
      ${t(360, 478, "AGS", 15)}
      ${t(118, 500, "AUTO", 13)}
      ${t(360, 500, "AUTO", 13)}
      ${t(218, 548, "ATT HOLD", 13, 'text-anchor="start"')}
      ${t(460, 548, "ATT HOLD", 13, 'text-anchor="start"')}
      ${t(118, 628, "OFF", 13)}
      ${t(360, 628, "OFF", 13)}
      ${t(602, 468, "IMU CAGE", 15)}
      ${t(602, 628, "OFF", 13)}
      ${staticSwitch(602, 548, "round", "down")}
    `;
  }

  function guidArt() {
    return `
      <rect width="220" height="280" fill="#8c9296"/>
      <rect width="220" height="280" fill="url(#grain-guide)"/>
      ${t(110, 36, "GUID CONT", 16, 'letter-spacing="0.08em"')}
      ${t(110, 78, "PGNS", 15)}
      ${t(110, 252, "AGS", 15)}
    `;
  }

  function monitorArt() {
    return `
      <rect width="220" height="400" fill="#8c9296"/>
      <rect width="220" height="400" fill="url(#grain-monitor)"/>
      ${t(110, 28, "RATE/ERR MON", 13)}
      ${t(110, 52, "RNDZ RADAR", 12)}
      ${t(110, 196, "LDG RDR/CMPTR", 11)}
      ${t(110, 236, "ATTITUDE MON", 13)}
      ${t(110, 258, "PGNS", 12)}
      ${t(110, 376, "AGS", 12)}
    `;
  }

  function rateArt() {
    return `
      <rect width="220" height="240" fill="#8c9296"/>
      <rect width="220" height="240" fill="url(#grain-rate)"/>
      ${t(110, 28, "RATE SCALE", 15)}
      ${t(110, 56, "25°/SEC", 13)}
      ${t(110, 214, "5°/SEC", 13)}
    `;
  }

  function rcsArt() {
    return `
      <rect width="360" height="240" fill="#8c9296"/>
      <rect width="360" height="240" fill="url(#grain-rcs)"/>
      ${t(110, 28, "ATT/TRANSL", 14)}
      ${t(250, 28, "BAL CPL", 14)}
      ${t(110, 56, "4 JETS", 13)}
      ${t(250, 56, "ON", 13)}
      ${t(110, 214, "2 JETS", 13)}
      ${t(250, 214, "OFF", 13)}
    `;
  }

  function hardware({ type }) {
    const id = `hw${hardwareId++}`;
    const paddle = type === "round"
      ? `<ellipse cx="0" cy="-54" rx="11" ry="18" fill="url(#${id}-tip)" stroke="#8a8f8a" stroke-width="1.4"/>
         <rect x="-3.6" y="-42" width="7.2" height="36" rx="1.6" fill="url(#${id}-stem)"/>`
      : `<path d="M-14-78 14-78 16.5-36-16.5-36Z" fill="url(#${id}-blade)" stroke="#868b84" stroke-width="1.3"/>
         <rect x="-3.6" y="-38" width="7.2" height="32" rx="1.6" fill="url(#${id}-stem)"/>`;
    const guard = type === "guarded"
      ? `<path d="M-28-38 C-46-18-46 8-28 22 L-16 12 C-28 4-30-16-16-30Z" fill="#9aa39e" stroke="#5c6561" stroke-width="2"/>`
      : "";
    return `<svg class="switch-hardware" viewBox="-80 -80 160 160" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-rim" x2="1" y2="1">
          <stop stop-color="#dfe3dc"/><stop offset=".45" stop-color="#9aa09b"/><stop offset="1" stop-color="#6a706c"/>
        </linearGradient>
        <linearGradient id="${id}-nut" x1="0" y1="1" x2="1" y2="0">
          <stop stop-color="#5a605c"/><stop offset=".35" stop-color="#cfd3cc"/><stop offset="1" stop-color="#7a807c"/>
        </linearGradient>
        <radialGradient id="${id}-seal" cx=".35" cy=".3">
          <stop stop-color="#e08a58"/><stop offset=".55" stop-color="#c45c32"/><stop offset="1" stop-color="#8a3a22"/>
        </radialGradient>
        <linearGradient id="${id}-blade" x2="1">
          <stop stop-color="#f2f4ee"/><stop offset=".45" stop-color="#c4c8c0"/><stop offset="1" stop-color="#8d928b"/>
        </linearGradient>
        <linearGradient id="${id}-stem" x2="1">
          <stop stop-color="#d5d8d2"/><stop offset="1" stop-color="#7e8480"/>
        </linearGradient>
        <linearGradient id="${id}-tip" x2="0" y2="1">
          <stop stop-color="#f0f2ec"/><stop offset="1" stop-color="#9aa09a"/>
        </linearGradient>
      </defs>
      ${guard}
      <ellipse cx="0" cy="3" rx="24" ry="20" fill="url(#${id}-rim)"/>
      <polygon points="-17,-10 0,-18 17,-10 17,10 0,18 -17,10" fill="url(#${id}-nut)" stroke="#d5d9d2" stroke-width="1.1"/>
      <ellipse cx="0" cy="-2" rx="12" ry="10" fill="url(#${id}-seal)"/>
      <ellipse cx="-3" cy="-5" rx="5" ry="3.5" fill="#e7a07a" opacity=".45"/>
      <g class="switch-paddle">${paddle}</g>
    </svg>`;
  }

  function defs(id) {
    return `<defs>
      <pattern id="grain-${id}" width="6" height="6" patternUnits="userSpaceOnUse">
        <rect width="6" height="6" fill="#8c9296"/>
        <circle cx="1" cy="2" r=".4" fill="#969c9f" opacity=".35"/>
        <circle cx="4" cy="5" r=".35" fill="#7f8588" opacity=".28"/>
      </pattern>
    </defs>`;
  }

  function build(host, keys, read, write) {
    const switches = [];
    const settings = document.createElement("div");
    settings.className = "switch-settings";
    const name = document.createElement("label");
    const select = document.createElement("select");
    select.id = `${host.id}-switch-value`;
    name.htmlFor = select.id;
    const status = document.createElement("span");
    status.className = "switch-status";
    status.setAttribute("role", "status");
    settings.append(name, select, status);
    let active;
    let renderedKey;
    const surface = document.createElement("div");
    surface.className = keys.length === 1 ? "panel-board" : "panel-board panel-board-p1";
    host.append(surface, settings);

    for (const key of keys) {
      const { w, h, label, art, controls } = faces[key];
      const plate = document.createElement("div");
      plate.className = `panel-plate plate-${key}`;
      plate.innerHTML = `<svg class="panel-art" viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">
        ${defs(key)}${art()}
      </svg>`;
      for (const spec of controls) {
        const { key: setting, x, y, width, options } = spec;
        const unit = document.createElement("div");
        unit.className = `panel-switch switch-${spec.type}`;
        unit.style.cssText = `left:${x / w * 100}%;top:${y / h * 100}%;width:${width / w * 100}%`;
        unit.innerHTML = `${hardware(spec)}<button type="button" class="switch-target"></button>`;
        plate.appendChild(unit);
        const button = unit.querySelector("button");
        button.addEventListener("focus", () => { active = spec; update(); });
        button.addEventListener("click", () => {
          active = spec;
          write(setting, options[(options.indexOf(read(setting)) + 1) % options.length]);
        });
        switches.push({ spec, button, unit });
      }
      surface.appendChild(plate);
    }
    active = switches[0].spec;
    select.addEventListener("change", () => write(active.key, select.value));

    function update() {
      for (const { spec, button, unit } of switches) {
        const value = read(spec.key);
        const detent = spec.options.indexOf(value);
        unit.dataset.detent = detent === 0 ? "up" : detent === spec.options.length - 1 ? "down" : "center";
        const turn = unit.dataset.detent === "up" ? 0 : unit.dataset.detent === "down" ? 180 : 90;
        unit.querySelector(".switch-paddle").setAttribute("transform", `rotate(${turn})`);
        button.setAttribute("aria-label", `${spec.name}: ${value}. Advance to ${spec.options[(detent + 1) % spec.options.length]}.`);
        button.title = `${spec.name} — ${value}`;
      }
      if (renderedKey !== active.key) {
        renderedKey = active.key;
        name.textContent = active.name;
        select.replaceChildren(...active.options.map((value) =>
          new Option(active.key === "rateScale" ? `${value}°/sec` : value, value)));
      }
      select.value = read(active.key);
      status.textContent = active.key === "guid"
        ? `GUID CONT selected ${read("guid")}; lever locked in position.` : "";
    }
    return update;
  }

  window.LmPanels = { build };
})();

// Fixed hardware and exposed legends are registered to Apollo 15 Falcon
// closeout frames 1, 8 and 34. Only the controls wired to the trainer move.
(() => {
  const control = (key, name, x, y, width, options, type = "paddle") =>
    ({ key, name, x, y, width, options, type });
  const faces = {
    center: {
      photo: "panel3-face", w: 740, h: 700,
      label: "STAB / CONT section of Apollo 15 Lunar Module Panel 3",
      legends: [
        [112,106,"MAX"], [109,270,"ROLL"], [112,300,"MODE CONT"],
        [363,269,"PITCH"], [363,300,"MODE CONT"],
        [612,268,"YAW"], [611,299,"MODE CONT"],
        [107,530,"AUTO"], [358,529,"AUTO"]
      ],
      controls: [
        control("deadband", "AGS ATT DEAD BAND", 110, 142, 93, ["MAX", "MIN"]),
        control("axis.roll", "ROLL ATTITUDE CONTROL", 104, 342, 96, ["MODE CONT", "PULSE", "DIR"]),
        control("axis.pitch", "PITCH ATTITUDE CONTROL", 355, 341, 96, ["MODE CONT", "PULSE", "DIR"]),
        control("axis.yaw", "YAW ATTITUDE CONTROL", 610, 339, 96, ["MODE CONT", "PULSE", "DIR"]),
        control("pgnsMode", "PGNS MODE CONTROL", 107, 577, 96, ["AUTO", "ATT HOLD", "OFF"], "guarded"),
        control("agsMode", "AGS MODE CONTROL", 354, 577, 96, ["AUTO", "ATT HOLD", "OFF"])
      ]
    },
    guide: {
      photo: "panel1-guide", w: 385, h: 349,
      label: "GUID CONT, beside the commander's FDAI on Panel 1",
      legends: [[191,66,"GUID CONT",33], [191,121,"PGNS",27], [191,304,"AGS",27]],
      controls: [control("guid", "GUID CONT", 191, 224, 152, ["PGNS", "AGS"], "round")]
    },
    monitor: {
      photo: "panel1-monitor", w: 178, h: 305,
      label: "RATE/ERR MON and ATTITUDE MON, left of the commander's FDAI",
      controls: [
        control("rateErr", "RATE/ERR MON", 97, 82, 57, ["RNDZ RADAR", "LDG RDR/CMPTR"]),
        control("attMon", "ATTITUDE MON", 98, 219, 59, ["PGNS", "AGS"])
      ]
    },
    rate: {
      photo: "panel1-rate", w: 232, h: 192,
      label: "RATE SCALE, below the commander's FDAI",
      legends: [[116,24,"RATE SCALE"], [116,61,"25°/SEC"], [116,171,"5°/SEC"]],
      controls: [control("rateScale", "RATE SCALE", 116, 117, 81, ["25", "5"])]
    },
    rcs: {
      photo: "panel1-rcs", w: 303, h: 210,
      label: "ATT/TRANSL and BAL CPL, lower Panel 1",
      legends: [
        [75,27,"ATT/TRANSL"], [224,27,"BAL CPL"],
        [75,61,"4 JETS",18], [224,61,"ON",18],
        [75,181,"2 JETS",18], [224,181,"OFF",18]
      ],
      controls: [
        control("attTrans", "ATT/TRANSL", 75, 120, 79, ["4 JETS", "2 JETS"]),
        control("balCpl", "BAL CPL", 224, 120, 79, ["ON", "OFF"], "round")
      ]
    }
  };

  function hardware({ type }) {
    const round = type === "round";
    return `<svg class="switch-hardware" viewBox="-61 -88 122 163" aria-hidden="true">
      <image href="img/switch-bushing.webp" x="-54" y="-44" width="109" height="90"/>
      ${type === "guarded" ? `<path d="M-34-34Q-57-23-54 4L-48 21-27 30-17 19-25 8-35 2Q-39-15-27-28Z"
        fill="#858e8b" stroke="#4b5651" stroke-width="3"/><path d="M-32-37Q-56-26-55-1L-51 16-28 25-18 17-28 5-35-1Q-40-18-25-30Z" fill="#b7c0b9"/>` : ""}
      <g class="switch-paddle">
        <path d="M-1-8-35-42-40-58-19-63 2-44 17-19 10-5Z" fill="#17211f" opacity=".62"/>
        <path d="M-10-11-11-32H7L9-12Q0-3-10-11Z" fill="#656d65" stroke="#474842" stroke-width="2"/>
        ${round
          ? '<image href="img/switch-round.webp" x="-35" y="-78" width="65" height="80"/>'
          : '<image href="img/switch-paddle.webp" x="-34" y="-75" width="61" height="67"/>'}
      </g>
    </svg>`;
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
    surface.className = keys.length === 1 ? "photo-board" : "photo-board photo-board-p1";
    host.append(surface, settings);

    for (const key of keys) {
      const { photo, w, h, label, legends = [], controls } = faces[key];
      const plate = document.createElement("div");
      plate.className = `photo-plate plate-${key}`;
      const image = new Image();
      image.src = `img/${photo}.webp`;
      image.alt = label;
      image.width = w;
      image.height = h;
      plate.appendChild(image);
      if (legends.length) {
        plate.insertAdjacentHTML("beforeend", `<svg class="photo-legends" viewBox="0 0 ${w} ${h}" aria-hidden="true">
          ${legends.map(([x, y, text, size = 21]) => `<text x="${x}" y="${y}" font-size="${size}">${text}</text>`).join("")}
        </svg>`);
      }
      for (const spec of controls) {
        const { key: setting, x, y, width, options } = spec;
        const unit = document.createElement("div");
        unit.className = `photo-switch switch-${spec.type}`;
        unit.style.cssText = `left:${x / w * 100}%;top:${y / h * 100}%;width:${width / w * 100}%`;
        unit.innerHTML = `${hardware(spec)}<button type="button" class="switch-target"></button>`;
        plate.appendChild(unit);
        const button = unit.querySelector("button");
        button.addEventListener("focus", () => { active = spec; update(); });
        button.addEventListener("click", () => {
          active = spec;
          choose(options[(options.indexOf(read(setting)) + 1) % options.length]);
        });
        switches.push({ spec, button, unit });
      }
      surface.appendChild(plate);
    }
    active = switches[0].spec;
    select.addEventListener("change", () => choose(select.value));

    function choose(value) {
      if (active.key === "guid" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const paddle = switches.find(({ spec }) => spec === active).unit.querySelector(".switch-paddle");
        paddle.getAnimations().forEach((animation) => animation.cancel());
        paddle.animate([
          { transform: value === "PGNS" ? "none" : "translateY(-5px) scaleY(-.83)", offset: 0 },
          { transform: value === "PGNS" ? "none" : "translateY(-5px) scaleY(-.83)", offset: 0.6 },
          { transform: "translateY(3px) scale(.96, .52)", offset: 1 }
        ], { duration: 230, easing: "ease-out" });
      }
      write(active.key, value);
    }

    function update() {
      for (const { spec, button, unit } of switches) {
        const value = read(spec.key);
        const detent = spec.options.indexOf(value);
        unit.dataset.detent = spec.key === "guid" ? "center" :
          detent === 0 ? "up" : detent === spec.options.length - 1 ? "down" : "center";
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
        ? `GUID CONT selected ${read("guid")}; lever centered.` : "";
    }
    return update;
  }

  window.LmPanels = { build };
})();

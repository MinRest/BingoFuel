(() => {
  const $ = (id) => document.getElementById(id);

  const state = {
    guid: "PGNS",
    pgnsMode: "ATT HOLD",
    agsMode: "ATT HOLD",
    axisSw: { roll: "MODE CONT", pitch: "MODE CONT", yaw: "MODE CONT" },
    deadband: "MIN",
    attTrans: "2 JETS",
    balCpl: "ON",
    attMon: "PGNS",
    rateErr: "LDG RDR/CMPTR",
    rateScale: 5,
    docked: false,
    engine: false,
    pulses: false,
    needle: "mode1",
    addr400: "00000",
    rotMode: true,
    hardover: false,
    detentOnly: false,
    held: new Set(),
    roll: 0,
    pitch: 0,
    yaw: 0,
    rate: { roll: 0, pitch: 0, yaw: 0 },
    hold: { roll: 0, pitch: 0, yaw: 0 },
    n22: { roll: 0, pitch: 10, yaw: 0 },
    jets: false,
    lastPulse: { roll: 0, pitch: 0, yaw: 0 },
    pulseArmed: { roll: true, pitch: true, yaw: true },
    lesson: 0,
    dap: { A: "2", B: "2", C: "1", D: "1", E: "2", D2: "0", E2: "0" },
    maneuver: null
  };

  const lessons = [
    ["1. Two guidance sections", "PGNS is the primary system: IMU, LM Guidance Computer, and DSKY. The computer’s digital autopilot, the LM DAP, fires the RCS. AGS is the abort backup: abort sensors, Abort Electronics Assembly, and DEDA. GUID CONT on the center-panel group selects which section commands the Control Electronics Section. The other section can still be displayed."],
    ["2. GUID CONT", "GUID CONT is spring-loaded to a center lock. Push it to PGNS or AGS and release; the selection stays. PGNS sends ACA rate commands to the computer and enables the primary jet preamplifiers. AGS sends proportional commands to the ATCA and enables the abort preamplifiers. When PGNS is in control, the AGS follows and does not steer."],
    ["3. MODE CONTROL", "Each guidance section has its own MODE CONTROL switch: OFF, ATT HOLD, AUTO. The switch that matters is the one for the section selected on GUID CONT. OFF limits the ACA to hardover and disables translation. ATT HOLD lets you command a rate with the ACA and holds the new attitude when the ACA returns to detent. AUTO lets the selected guidance section steer. Hardover remains available in every mode."],
    ["4. ATTITUDE CONTROL", "ROLL, PITCH, and YAW each have MODE CONT, PULSE, and DIR. MODE CONT is the normal setting: proportional control under ATT HOLD, computer or AGS steering under AUTO. PULSE does nothing while PGNS is in control. Under AGS, PULSE opens that axis and fires a train of two-jet pulses while the ACA is past 2.5 degrees. DIR, past 2.5 degrees, fires two jets continuously. Both PULSE and DIR are open loop: the rate stays until you command the opposite acceleration. Return the switch to MODE CONT to restore automatic control of that axis."],
    ["5. ACA and the number pad", "The real ACA is a pistol grip. Left or right commands roll. Forward commands pitch down, aft commands pitch up. Twist clockwise for yaw right. NASSP maps that grip onto the number pad: 2 pitch up, 8 pitch down, 4 roll left, 6 roll right, 1 yaw left, 3 yaw right. A key is a full command, not a partial stick deflection. Alt with a rotation key is hardover. Slash toggles rotation and translation."],
    ["6. Minimum impulse", "With PGNS in ATT HOLD, Verb 76 selects minimum impulse. Each ACA movement past 2.5 degrees gives one pulse, about 14 milliseconds, and the ACA must return to detent before the next pulse. The computer can accept about five of those commands per second. Verb 77 restores rate command and attitude hold. The NO DAP light comes on in minimum impulse. Do not fly a powered maneuver in this mode."],
    ["7. Deadband", "Under PGNS the DAP deadband comes from Noun 46, not from the DEAD BAND switch. That switch is for AGS: MAX is ±5 degrees, MIN is ±0.3 degree in roll and pitch and ±0.4 degree in yaw. If the ascent or descent engine is on, AGS uses the narrow deadband automatically. Powered PGNS programs often force a 1 degree deadband even if you loaded something else."],
    ["8. FDAI", "The LM FDAI ball is light above and black below, with a white crosshair, a roll index, orange error needles, and rate needles labeled ROLL RATE, PITCH RATE, and YAW RATE. ATTITUDE MON chooses PGNS or AGS for the ball. RATE/ERR MON chooses attitude errors or rendezvous-radar angles. RATE SCALE sets the rate needles to 5 or 25 degrees per second. Needles are fly-to: move the control toward the needle."],
    ["9. Noun 46", "Verb 48 calls DAP data load, routine R03. Register 1 is five octal digits, ABCDE. A is vehicle configuration. B is X translation jets. C is ACA scaling. D is deadband. E is the automatic maneuver rate. Register 2 is 0D0DE: the first D accepts or ignores the throttle discrete, and E accepts or ignores the abort discretes. Load Noun 46 through Verb 48. A plain Noun load does not decode the DAP."],
    ["10. AGS steering", "DEDA address 400 selects the AGS submode: +00000 attitude hold, +10000 guidance steering, +20000 Z-body-axis steering. Address 410 selects the guidance routine. Guidance steering points the X axis along the thrust vector. Z-axis steering points the Z axis. The AGS steers only when GUID CONT is AGS, MODE CONTROL AGS is AUTO, and the axis switches are MODE CONT."]
  ];

  function deadbandPg() {
    const map = { "0": 0.3, "1": 1.0, "2": 5.0 };
    return map[state.dap.D] ?? null;
  }
  function acaMax() {
    const fine = state.dap.C === "0";
    const base = fine ? 4 : 20;
    return state.docked ? base / 10 : base;
  }
  function maneuverRate() {
    return { "0": 0.2, "1": 0.5, "2": 2, "3": 10 }[state.dap.E];
  }
  function activeMode() {
    return state.guid === "PGNS" ? state.pgnsMode : state.agsMode;
  }
  function agsDeadband(axis) {
    if (state.engine || state.deadband === "MIN") return axis === "yaw" ? 0.4 : 0.3;
    return 5;
  }

  function axisLaw(axis) {
    const sw = state.axisSw[axis];
    const mode = activeMode();
    if (state.hardoverHeld()) {
      return { kind: "hardover", jets: "four", text: "Hardover. ACA at or beyond 12 degrees fires four jets through the secondary coils and overrides the selected guidance section." };
    }
    if (mode === "OFF") {
      return { kind: "hardover-only", jets: "none", text: "MODE CONTROL is OFF. The handbook limits the ACA to hardover and disables translation. A partial number-pad command does nothing." };
    }
    if (sw === "PULSE" && state.guid === "PGNS") {
      return { kind: "ignored-pulse", jets: "auto", text: "PULSE is inoperative while PGNS is in control. This axis stays under the PGNS mode. PGNS minimum impulse is Verb 76, not this switch." };
    }
    if (sw === "DIR") {
      return { kind: "direct", jets: "two", text: "DIR. Past 2.5 degrees of ACA travel, two jets fire continuously on the secondary coils. Open loop: the rate remains until you command the opposite acceleration." };
    }
    if (sw === "PULSE" && state.guid === "AGS") {
      return { kind: "ags-pulse", jets: "two pulsed", text: "AGS PULSE. Past 2.5 degrees, two jets fire in a fixed low-frequency train. The flight handbook does not give the pulse rate in the passages used here. Open loop, and attitude is not held until the switch returns to MODE CONT." };
    }
    if (state.guid === "PGNS" && state.pulses && state.pgnsMode === "ATT HOLD") {
      return { kind: "min-impulse", jets: "minimum impulse", text: "Verb 76 minimum impulse. One pulse each time the ACA passes 2.5 degrees. Return to detent before the next pulse. No attitude hold and no rate damping." };
    }
    if (mode === "ATT HOLD") {
      return { kind: "rate", jets: "proportional", text: "Attitude hold. A held key commands the Noun 46 ACA rate. Release the key and the selected section stops the rate and holds the new attitude." };
    }
    if (mode === "AUTO") {
      if (state.guid === "AGS") {
        return { kind: "ags-auto", jets: "AGS", text: "AGS AUTO. With the axis in MODE CONT, the AGS error and the rate gyros steer. An ACA displacement still commands a rate and will disturb the steered attitude." };
      }
      return { kind: "pgns-auto", jets: "DAP", text: "PGNS AUTO. The DAP holds attitude when no maneuver is running. An automatic maneuver uses the Noun 46 digit E rate. Hardover still overrides." };
    }
    return { kind: "none", jets: "none", text: "No attitude law is active." };
  }

  state.hardoverHeld = () => state.hardover || state.held.has("hard");

  function commandFor(axis) {
    const map = {
      pitch: { pos: "2", neg: "8" },
      roll: { pos: "6", neg: "4" },
      yaw: { pos: "3", neg: "1" }
    };
    const keys = map[axis];
    let sign = 0;
    if (state.held.has(keys.pos)) sign += 1;
    if (state.held.has(keys.neg)) sign -= 1;
    return sign;
  }

  function step(dt) {
    const now = performance.now() / 1000;
    let anyJet = false;
    ["roll", "pitch", "yaw"].forEach((axis) => {
      const law = axisLaw(axis);
      const cmd = state.rotMode ? commandFor(axis) : 0;
      const rate = state.rate[axis];
      if (state.detentOnly) {
        state.rate[axis] *= Math.max(0, 1 - dt * 2);
        return;
      }
      if (law.kind === "hardover") {
        state.rate[axis] += cmd * 8 * dt;
        anyJet = anyJet || cmd !== 0;
        return;
      }
      if (law.kind === "hardover-only" || law.kind === "none") {
        return;
      }
      if (law.kind === "direct" || law.kind === "ags-pulse") {
        if (cmd) {
          const pulseOn = law.kind === "direct" || Math.sin(now * 6) > 0;
          if (pulseOn) state.rate[axis] += cmd * 3 * dt;
          anyJet = true;
        }
        return;
      }
      if (law.kind === "min-impulse") {
        if (cmd && state.pulseArmed[axis]) {
          state.rate[axis] += cmd * 0.15;
          state.pulseArmed[axis] = false;
          anyJet = true;
        }
        if (!cmd) state.pulseArmed[axis] = true;
        return;
      }
      if (law.kind === "rate" || law.kind === "ignored-pulse") {
        if (cmd) {
          const target = cmd * acaMax();
          state.rate[axis] += (target - state.rate[axis]) * Math.min(1, dt * 3);
          state.hold[axis] = state[axis];
          anyJet = true;
        } else {
          state.rate[axis] += (0 - state.rate[axis]) * Math.min(1, dt * 10);
          if (Math.abs(state.rate[axis]) < 0.35) {
            state.rate[axis] = 0;
            state.hold[axis] = state[axis];
          }
          const db = state.guid === "PGNS" ? (deadbandPg() ?? 1) : agsDeadband(axis);
          const err = wrap(state.hold[axis] - state[axis]);
          if (state.rate[axis] === 0 && Math.abs(err) > db) {
            state.rate[axis] = Math.sign(err) * Math.min(1.2, Math.abs(err));
            anyJet = true;
          }
        }
        return;
      }
      if (law.kind === "pgns-auto" || law.kind === "ags-auto") {
        if (cmd && law.kind === "ags-auto") {
          const target = cmd * acaMax();
          state.rate[axis] += (target - state.rate[axis]) * Math.min(1, dt * 3);
          anyJet = true;
          return;
        }
        let targetAngle = state.hold[axis];
        if (law.kind === "ags-auto" && state.addr400 === "10000" && axis === "pitch") targetAngle = 0;
        if (law.kind === "ags-auto" && state.addr400 === "20000" && axis === "yaw") targetAngle = 0;
        if (state.maneuver) targetAngle = state.maneuver[axis];
        const err = wrap(targetAngle - state[axis]);
        const maxRate = state.maneuver ? maneuverRate() : 2;
        const desired = Math.max(-maxRate, Math.min(maxRate, err * 0.8));
        state.rate[axis] += (desired - state.rate[axis]) * Math.min(1, dt * 3);
        if (Math.abs(err) > 0.2) anyJet = true;
        if (state.maneuver && Math.abs(err) < 0.4 && Math.abs(state.rate[axis]) < 0.2) state.hold[axis] = state.maneuver[axis];
      }
    });
    ["roll", "pitch", "yaw"].forEach((axis) => {
      state[axis] = wrap360(state[axis] + state.rate[axis] * dt);
    });
    if (state.maneuver) {
      const done = ["roll", "pitch", "yaw"].every((axis) => Math.abs(wrap(state.maneuver[axis] - state[axis])) < 0.5);
      if (done) {
        state.hold = { ...state.maneuver };
        state.maneuver = null;
      }
    }
    state.jets = anyJet;
  }

  function wrap(a) {
    while (a > 180) a -= 360;
    while (a < -180) a += 360;
    return a;
  }
  function wrap360(a) {
    a %= 360;
    if (a < 0) a += 360;
    return a;
  }

  function switchBlock(name, key, options, panel) {
    const wrapEl = document.createElement("div");
    wrapEl.className = "toggle";
    wrapEl.innerHTML = `<div class="name">${name}<br>${panel}</div><div class="positions"></div>`;
    const box = wrapEl.querySelector(".positions");
    options.forEach((opt) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = opt;
      b.dataset.key = key;
      b.dataset.opt = opt;
      b.addEventListener("click", () => {
        if (key.startsWith("axis.")) state.axisSw[key.slice(5)] = opt;
        else if (key === "rateScale") state.rateScale = Number(opt);
        else state[key] = opt;
        if (key === "pgnsMode" || key === "agsMode" || key === "guid") captureHold();
        renderControls();
        explain();
      });
      box.appendChild(b);
    });
    return wrapEl;
  }

  function captureHold() {
    state.hold = { roll: state.roll, pitch: state.pitch, yaw: state.yaw };
  }

  function switchValue(key) {
    return key.startsWith("axis.") ? state.axisSw[key.slice(5)] : String(state[key]);
  }

  function renderControls() {
    document.querySelectorAll(".bat").forEach((bat) => {
      const key = bat.dataset.key;
      const options = bat.dataset.options.split("|");
      const current = key === "guid" ? "CENTER" : switchValue(key);
      const index = Math.max(0, options.indexOf(current));
      const angle = options.length === 2 ? (index === 0 ? 0 : 180) : (index === 0 ? 0 : index === 1 ? 38 : 180);
      const shown = key === "guid" ? 0 : angle;
      bat.querySelector(".stick").style.transform = "rotate(" + shown + "deg)";
      bat.querySelector(".tip").style.transform = "rotate(" + shown + "deg)";
      bat.querySelectorAll(".legends span").forEach((span) => {
        span.classList.toggle("on", span.dataset.opt === (key === "guid" ? state.guid : current) || (key === "guid" && span.dataset.opt === state.guid));
      });
    });
    $("guidLatch").textContent = "GUID CONT latched " + state.guid + ". The lever springs back to center.";
    $("dapCode").textContent = "V04 N46  R1 " + state.dap.A + state.dap.B + state.dap.C + state.dap.D + state.dap.E + "   R2 0" + state.dap.D2 + "0" + state.dap.D2 + state.dap.E2;
  }

  function batSwitch(name, key, options) {
    const bat = document.createElement("div");
    bat.className = "bat";
    bat.dataset.key = key;
    bat.dataset.options = (key === "guid" ? ["PGNS", "CENTER", "AGS"] : options).join("|");
    const legends = (key === "guid" ? ["PGNS", "AGS"] : options).map((opt) => `<span data-opt="${opt}">${opt}</span>`).join("");
    bat.innerHTML = `<div class="placard">${name}</div>
      <button type="button" class="lever" aria-label="${name}">
        <span class="stick"></span><span class="tip"></span><span class="barrel"></span>
      </button>
      <div class="legends">${legends}</div>`;
    const apply = (opt) => {
      if (key === "guid") state.guid = opt;
      else if (key.startsWith("axis.")) state.axisSw[key.slice(5)] = opt;
      else if (key === "rateScale") state.rateScale = Number(opt);
      else state[key] = opt;
      if (key === "pgnsMode" || key === "agsMode" || key === "guid") captureHold();
      renderControls();
      explain();
    };
    bat.querySelector(".lever").addEventListener("click", () => {
      if (key === "guid") {
        apply(state.guid === "PGNS" ? "AGS" : "PGNS");
        return;
      }
      const current = switchValue(key);
      const next = options[(options.indexOf(current) + 1) % options.length];
      apply(next);
    });
    bat.querySelectorAll(".legends span").forEach((span) => {
      span.addEventListener("click", () => apply(span.dataset.opt));
    });
    return bat;
  }

  function group(title, switches) {
    const box = document.createElement("div");
    box.className = "group";
    box.innerHTML = `<div class="group-title">${title}</div>`;
    const row = document.createElement("div");
    row.className = "switch-row";
    switches.forEach((sw) => row.appendChild(sw));
    box.appendChild(row);
    return box;
  }

  function buildPanels() {
    const p3 = $("panel3");
    p3.innerHTML = "<h3>STAB / CONT</h3>";
    p3.appendChild(group("DEAD BAND", [batSwitch("", "deadband", ["MAX", "MIN"])]));
    p3.appendChild(group("ATTITUDE CONTROL", [
      batSwitch("ROLL", "axis.roll", ["MODE CONT", "PULSE", "DIR"]),
      batSwitch("PITCH", "axis.pitch", ["MODE CONT", "PULSE", "DIR"]),
      batSwitch("YAW", "axis.yaw", ["MODE CONT", "PULSE", "DIR"])
    ]));
    p3.appendChild(group("MODE CONTROL", [
      batSwitch("PGNS", "pgnsMode", ["OFF", "ATT HOLD", "AUTO"]),
      batSwitch("AGS", "agsMode", ["OFF", "ATT HOLD", "AUTO"])
    ]));

    const p1 = $("panel1");
    p1.innerHTML = "<h3>PANEL 1</h3>";
    const guidGroup = group("GUID CONT", [batSwitch("", "guid", ["PGNS", "AGS"])]);
    guidGroup.insertAdjacentHTML("beforeend", `<div class="latched" id="guidLatch"></div>`);
    p1.appendChild(guidGroup);
    p1.appendChild(group("FDAI", [
      batSwitch("ATTITUDE MON", "attMon", ["PGNS", "AGS"]),
      batSwitch("RATE/ERR MON", "rateErr", ["LDG RDR/CMPTR", "RNDZ RADAR"]),
      batSwitch("RATE SCALE", "rateScale", ["5", "25"])
    ]));
    p1.appendChild(group("AGS RCS", [
      batSwitch("ATT/TRANSL", "attTrans", ["2 JETS", "4 JETS"]),
      batSwitch("BAL CPL", "balCpl", ["ON", "OFF"])
    ]));
    const extra = document.createElement("div");
    extra.className = "keyrow";
    extra.innerHTML = `
      <button type="button" id="engBtn">Engine off</button>
      <button type="button" id="dockBtn">LM alone</button>
      <button type="button" id="v76">V76 impulse</button>
      <button type="button" id="v77">V77 rate hold</button>`;
    p1.appendChild(extra);
    $("engBtn").onclick = () => { state.engine = !state.engine; $("engBtn").textContent = state.engine ? "Engine on" : "Engine off"; explain(); };
    $("dockBtn").onclick = () => { state.docked = !state.docked; $("dockBtn").textContent = state.docked ? "CSM docked" : "LM alone"; explain(); };
    $("v76").onclick = () => { state.pulses = true; explain(); };
    $("v77").onclick = () => { state.pulses = false; captureHold(); explain(); };
  }

  function buildPad() {
    const keys = [
      ["7", ""], ["8", "Pitch down"], ["9", ""],
      ["4", "Roll left"], ["5", ""], ["6", "Roll right"],
      ["1", "Yaw left"], ["2", "Pitch up"], ["3", "Yaw right"]
    ];
    const pad = $("numpad");
    keys.forEach(([k, label]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.k = k;
      b.innerHTML = `${k}<small>${label || " "}</small>`;
      bindHold(b, k);
      pad.appendChild(b);
    });
    const row = $("keyrow");
    [["/", "Rot / Trans"], ["0", "unused here"], [".", "unused here"], ["hard", "Hardover"]].forEach(([k, label]) => {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.k = k;
      b.innerHTML = `${k === "hard" ? "ALT" : k}<small>${label}</small>`;
      if (k === "/") b.onclick = () => { state.rotMode = !state.rotMode; explain(); };
      else if (k === "hard") bindHold(b, "hard");
      row.appendChild(b);
    });
    $("padNote").textContent = "Rotation: 2 pitch up, 8 pitch down, 4 roll left, 6 roll right, 1 yaw left, 3 yaw right. Translation after slash: 2 +X up, 8 −X down, 6 +Z forward, 9 −Z aft, 1 −Y left, 3 +Y right. Hold ALT, or the on-screen ALT key, with a rotation key for hardover. A physical keyboard works the same way.";
  }

  function bindHold(button, key) {
    const down = (e) => {
      e.preventDefault();
      button.setPointerCapture(e.pointerId);
      state.held.add(key);
      button.classList.add("held");
      explain();
    };
    const up = (e) => {
      if (button.hasPointerCapture && e && e.pointerId != null && button.hasPointerCapture(e.pointerId)) {
        button.releasePointerCapture(e.pointerId);
      }
      state.held.delete(key);
      button.classList.remove("held");
      explain();
    };
    button.addEventListener("pointerdown", down);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", up);
  }

  function buildDap() {
    const box = $("dap");
    const fields = [
      ["A", "A configuration", [["1", "1 ascent stage"], ["2", "2 ascent and descent"], ["3", "3 docked with CSM"]]],
      ["B", "B X translation", [["0", "0 two-jet, system A"], ["1", "1 two-jet, system B"], ["2", "2 four-jet"], ["3", "3 four-jet"]]],
      ["C", "C ACA scaling", [["0", "0 fine, 4 deg/sec"], ["1", "1 normal, 20 deg/sec"]]],
      ["D", "D deadband", [["0", "0  0.3 degree"], ["1", "1  1.0 degree"], ["2", "2  5.0 degrees"]]],
      ["E", "E maneuver rate", [["0", "0  0.2 deg/sec"], ["1", "1  0.5 deg/sec"], ["2", "2  2 deg/sec"], ["3", "3  10 deg/sec"]]],
      ["D2", "R2 throttle bit", [["0", "0 accept throttle discrete"], ["1", "1 assume auto throttle"]]],
      ["E2", "R2 abort bit", [["0", "0 accept abort discretes"], ["1", "1 ignore abort discretes"]]]
    ];
    box.innerHTML = `<div id="dapCode"></div>`;
    fields.forEach(([key, label, opts]) => {
      const lab = document.createElement("label");
      lab.innerHTML = `<span>${label}</span>`;
      const sel = document.createElement("select");
      opts.forEach(([v, t]) => {
        const o = document.createElement("option");
        o.value = v;
        o.textContent = t;
        if (state.dap[key] === v) o.selected = true;
        sel.appendChild(o);
      });
      sel.onchange = () => { state.dap[key] = sel.value; renderControls(); explain(); };
      lab.appendChild(sel);
      box.appendChild(lab);
    });
    const note = document.createElement("p");
    note.className = "sources";
    note.textContent = "Digits B=2 and B=3 both select four-jet translation. They differ only in minimum-impulse jet selection. ACA rates shown are for the LM alone; docked with the CSM they are ten times smaller. Digit D=0 is 0.3 degree in the Luminary DAP description. A scanned crew procedure can look like 3.3 because the leading zero is easy to misread. This trainer uses 0.3.";
    box.appendChild(note);
    const man = document.createElement("button");
    man.type = "button";
    man.className = "ghost";
    man.textContent = "AUTO maneuver +20° pitch";
    man.onclick = () => {
      if (activeMode() !== "AUTO") return;
      state.maneuver = { roll: state.roll, pitch: wrap360(state.pitch + 20), yaw: state.yaw };
      explain();
    };
    box.appendChild(man);
    const a400 = document.createElement("label");
    a400.innerHTML = `<span>DEDA 400</span>`;
    const sel = document.createElement("select");
    [["00000", "+00000 attitude hold"], ["10000", "+10000 guidance steering"], ["20000", "+20000 Z-axis steering"]].forEach(([v, t]) => {
      const o = document.createElement("option");
      o.value = v; o.textContent = t; sel.appendChild(o);
    });
    sel.onchange = () => { state.addr400 = sel.value; explain(); };
    a400.appendChild(sel);
    box.appendChild(a400);
  }

  function buildLessons() {
    const box = $("lessons");
    lessons.forEach((lesson, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = lesson[0];
      b.onclick = () => { state.lesson = i; explain(); };
      box.appendChild(b);
    });
    $("sources").innerHTML = "Apollo Operations Handbook, LM, Volume I, subsystems data, including attitude modes, Panel 3 deadband, jet logic, and FDAI signal sources. Luminary GSOP sections 3 and 4 for the DAP, Noun 46, Verbs 60, 61, 62, 76, and 77. LM/AGS operating manual and AOH Volume II for DEDA addresses 400 and 410. Apollo 14 LM FDAI photograph for the instrument face: octagonal bezel, crosshair, light and black hemispheres, labeled rate scales. NASSP Quick Start Guide revision 1.6.1 for the number-pad map. Training motion shows the documented mode. It is not a mass-properties simulation, and it does not invent jet-pair tables where the handbook scan is unreadable.";
  }

  function explain() {
    const laws = ["roll", "pitch", "yaw"].map((axis) => [axis, axisLaw(axis)]);
    const lesson = lessons[state.lesson];
    const translating = !state.rotMode;
    let live = "";
    if (translating) {
      const t = [];
      if (state.held.has("2")) t.push("+X, up, the thrust axis");
      if (state.held.has("8")) t.push("−X, down");
      if (state.held.has("6")) t.push("+Z, forward, out the windows");
      if (state.held.has("9")) t.push("−Z, aft");
      if (state.held.has("1")) t.push("−Y, left");
      if (state.held.has("3")) t.push("+Y, right");
      const blocked = activeMode() === "OFF";
      live = blocked
        ? "Translation is disabled because the active MODE CONTROL switch is OFF."
        : (t.length ? "TTCA command: " + t.join("; ") + ". " + (state.guid === "AGS" ? "AGS X translation uses the ATT/TRANSL switch, now " + state.attTrans + "." : "PGNS X translation jet count comes from Noun 46 digit B, now " + state.dap.B + ".") : "Translation mode. The number pad now commands the TTCA, not attitude.");
    } else {
      const moving = ["roll", "pitch", "yaw"].filter((axis) => commandFor(axis));
      live = moving.length
        ? "ACA command: " + moving.map((axis) => axis + (commandFor(axis) > 0 ? " positive" : " negative")).join(", ") + ". " + laws.find((row) => row[0] === moving[0])[1].text
        : "ACA in detent. " + (activeMode() === "ATT HOLD" || activeMode() === "AUTO" ? "The active guidance section is holding or steering, subject to the axis switches." : "No proportional command is being made.");
    }
    $("explain").innerHTML = `
      <p><strong>${lesson[0]}.</strong> ${lesson[1]}</p>
      <p><strong>Now.</strong> GUID CONT ${state.guid}. PGNS mode ${state.pgnsMode}. AGS mode ${state.agsMode}. Active mode switch: ${activeMode()}. ${state.pulses ? "PGNS minimum impulse is selected." : "PGNS rate command is selected."}</p>
      <p>${live}</p>
      <table class="axis-table"><thead><tr><th>Axis</th><th>Switch</th><th>What a rotation command does</th></tr></thead><tbody>
        ${laws.map(([axis, law]) => `<tr><td>${axis}</td><td>${state.axisSw[axis]}</td><td>${law.text}</td></tr>`).join("")}
      </tbody></table>
      <p>Noun 46 deadband ${deadbandPg() ?? "not one of the three DAP values"} deg. ACA full command ${acaMax()} deg/sec. Maneuver rate ${maneuverRate()} deg/sec. AGS deadband switch ${state.deadband}, and it does not set the PGNS deadband. BAL CPL ${state.balCpl}${state.balCpl === "OFF" ? " removes the abort preamplifiers for upward jets A1U, B2U, A3U, and B4U" : ""}.</p>`;
    $("banner").textContent = "Instructor: " + lesson[1];
  }

  function drawFdai() {
    const c = $("fdaiCanvas");
    const g = c.getContext("2d");
    const w = c.width, h = c.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = "#8d9397";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#b7bdc0";
    octagon(g, w / 2, h / 2, 292);
    g.fill();
    g.fillStyle = "#141614";
    octagon(g, w / 2, h / 2, 262);
    g.fill();
    [[36, 36], [w - 36, 36], [36, h - 36], [w - 36, h - 36]].forEach(([x, y]) => {
      g.fillStyle = "#cfd3d5";
      g.beginPath();
      g.arc(x, y, 8, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#5c6266";
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x - 4, y);
      g.lineTo(x + 4, y);
      g.stroke();
    });

    const cx = w / 2;
    const cy = h / 2 + 2;
    const r = 148;
    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.clip();
    g.translate(cx, cy);
    g.rotate(-state.roll * Math.PI / 180);
    const pitch = state.pitch * Math.PI / 180;
    const yaw = state.yaw * Math.PI / 180;
    const ballGrad = g.createRadialGradient(-40, -50, 20, 0, 0, r);
    ballGrad.addColorStop(0, "#ece8dc");
    ballGrad.addColorStop(1, "#b7b3a6");
    g.fillStyle = ballGrad;
    g.fillRect(-r, -r, r * 2, r * 2);
    g.save();
    g.beginPath();
    for (let y = -r; y <= r; y += 2) {
      const lat = Math.asin(Math.max(-1, Math.min(1, -y / r)));
      if (Math.sin(lat + pitch) < 0) g.rect(-r, y, r * 2, 2);
    }
    g.clip();
    g.fillStyle = "#242424";
    g.fillRect(-r, -r, r * 2, r * 2);
    g.restore();
    g.fillStyle = "rgba(40,40,40,0.55)";
    for (let py = -r + 8; py < r; py += 9) {
      for (let px = -r + 8; px < r; px += 9) {
        if (px * px + py * py < (r - 6) * (r - 6)) {
          g.beginPath();
          g.arc(px, py, 0.7, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    g.lineWidth = 1;
    for (let p = -60; p <= 60; p += 15) {
      const lat = (p * Math.PI / 180) - pitch;
      if (Math.abs(lat) > 1.2) continue;
      const yy = -Math.sin(lat) * r;
      const half = Math.cos(lat) * r;
      g.strokeStyle = Math.sin(p * Math.PI / 180) >= 0 ? "#2a2a2a" : "#e6e2d6";
      g.beginPath();
      g.moveTo(-half, yy);
      g.lineTo(half, yy);
      g.stroke();
    }
    for (let yw = 0; yw < 360; yw += 30) {
      const lon = yw * Math.PI / 180 - yaw;
      const x = Math.sin(lon) * r;
      if (Math.cos(lon) < 0.15) continue;
      g.strokeStyle = "rgba(40,40,40,0.55)";
      g.beginPath();
      g.moveTo(x, -r);
      g.lineTo(x, r);
      g.stroke();
    }
    g.font = "13px sans-serif";
    g.textAlign = "center";
    for (let p = 0; p < 360; p += 30) {
      const lat = p * Math.PI / 180 - pitch;
      if (Math.cos(lat) < 0.25) continue;
      const yy = -Math.sin(lat) * r;
      const label = String(Math.round(p / 10));
      g.fillStyle = (p % 360) < 180 || p >= 360 ? "#1c1c1c" : "#f0ece2";
      if (Math.sin(lat + pitch) < 0) g.fillStyle = "#f0ece2";
      else g.fillStyle = "#1c1c1c";
      g.fillText(label, 18, yy - 3);
    }
    const lockLon = 82 * Math.PI / 180 - yaw;
    if (Math.cos(lockLon) > 0) {
      g.fillStyle = "#c4332c";
      g.beginPath();
      g.arc(Math.sin(lockLon) * r * 0.92, 0, 11, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    g.strokeStyle = "#111";
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(cx - 86, cy);
    g.lineTo(cx - 10, cy);
    g.moveTo(cx + 10, cy);
    g.lineTo(cx + 86, cy);
    g.moveTo(cx, cy - 86);
    g.lineTo(cx, cy - 10);
    g.moveTo(cx, cy + 10);
    g.lineTo(cx, cy + 86);
    g.stroke();
    g.strokeStyle = "#f7f3e6";
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(cx - 86, cy);
    g.lineTo(cx - 10, cy);
    g.moveTo(cx + 10, cy);
    g.lineTo(cx + 86, cy);
    g.moveTo(cx, cy - 86);
    g.lineTo(cx, cy - 10);
    g.moveTo(cx, cy + 10);
    g.lineTo(cx, cy + 86);
    g.stroke();

    g.strokeStyle = "#d5d0c2";
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx, cy, r + 16, 0, Math.PI * 2);
    g.stroke();
    for (let i = 0; i < 72; i++) {
      const a = (i * 5 + state.roll - 90) * Math.PI / 180;
      const inner = i % 2 === 0 ? r + 8 : r + 12;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
      g.lineTo(cx + Math.cos(a) * (r + 18), cy + Math.sin(a) * (r + 18));
      g.stroke();
    }
    g.fillStyle = "#f4f0e4";
    g.beginPath();
    g.moveTo(cx, cy + r + 4);
    g.lineTo(cx - 7, cy + r + 18);
    g.lineTo(cx + 7, cy + r + 18);
    g.closePath();
    g.fill();

    const errScale = errorScale();
    drawGoldNeedle(g, cx, cy, errorValue("roll"), errScale, "roll");
    drawGoldNeedle(g, cx, cy, errorValue("pitch"), errScale, "pitch");
    drawGoldNeedle(g, cx, cy, errorValue("yaw"), errScale, "yaw");

    drawRateWindow(g, cx, cy - 214, state.rate.roll, true, "ROLL RATE");
    drawRateWindow(g, cx + 214, cy, state.rate.pitch, false, "PITCH RATE");
    drawRateWindow(g, cx, cy + 214, state.rate.yaw, true, "YAW RATE");
  }

  function drawGoldNeedle(g, cx, cy, err, scale, axis) {
    const def = Math.max(-1, Math.min(1, err / scale));
    g.strokeStyle = "#e0b23a";
    g.lineWidth = 3;
    g.beginPath();
    if (axis === "pitch") {
      const x = cx + 150;
      const y = cy + def * 54;
      g.moveTo(x - 18, y);
      g.lineTo(x + 8, y);
    } else if (axis === "roll") {
      const x = cx + def * 54;
      g.moveTo(x, cy - 158);
      g.lineTo(x, cy - 132);
    } else {
      const x = cx + def * 54;
      g.moveTo(x, cy + 132);
      g.lineTo(x, cy + 158);
    }
    g.stroke();
  }

  function drawRateWindow(g, x, y, rate, horizontal, label) {
    g.fillStyle = "#f3f0e6";
    if (horizontal) g.fillRect(x - 78, y - 16, 156, 28);
    else g.fillRect(x - 16, y - 78, 28, 156);
    g.strokeStyle = "#2a2a2a";
    g.lineWidth = 1;
    g.beginPath();
    if (horizontal) {
      g.moveTo(x - 70, y);
      g.lineTo(x + 70, y);
      for (let i = -5; i <= 5; i++) {
        g.moveTo(x + i * 14, y - (i === 0 ? 8 : 4));
        g.lineTo(x + i * 14, y + (i === 0 ? 8 : 4));
      }
    } else {
      g.moveTo(x, y - 70);
      g.lineTo(x, y + 70);
      for (let i = -5; i <= 5; i++) {
        g.moveTo(x - (i === 0 ? 8 : 4), y + i * 14);
        g.lineTo(x + (i === 0 ? 8 : 4), y + i * 14);
      }
    }
    g.stroke();
    const def = Math.max(-1, Math.min(1, -rate / state.rateScale));
    g.strokeStyle = "#e0b23a";
    g.lineWidth = 3;
    g.beginPath();
    if (horizontal) {
      g.moveTo(x + def * 64, y - 14);
      g.lineTo(x + def * 64, y + 14);
    } else {
      g.moveTo(x - 14, y + def * 64);
      g.lineTo(x + 14, y + def * 64);
    }
    g.stroke();
    g.fillStyle = "#f4f1e4";
    g.font = "11px sans-serif";
    g.textAlign = "center";
    if (horizontal) g.fillText(label, x, y - 22);
    else {
      g.save();
      g.translate(x + 24, y);
      g.rotate(-Math.PI / 2);
      g.fillText(label, 0, 0);
      g.restore();
    }
  }

  function errorScale() {
    if (state.rateErr === "RNDZ RADAR") return 50;
    if (state.attMon === "AGS" || state.guid === "AGS") return (state.engine || state.deadband === "MIN") ? 1.7 : 14.4;
    if (state.needle === "rate") return 1.25;
    return 5;
  }
  function errorValue(axis) {
    if (state.rateErr === "RNDZ RADAR") return 0;
    if (state.needle === "rate") return state.rate[axis];
    const ref = state.needle === "mode2" ? state.n22[axis] : state.hold[axis];
    return wrap(ref - state[axis]);
  }
  function drawNeedle(g, x, y, rate, scale, horizontal) {
    const def = Math.max(-1, Math.min(1, -rate / scale));
    g.strokeStyle = "#111";
    g.lineWidth = 2;
    g.beginPath();
    if (horizontal) {
      g.moveTo(x - 46, y);
      g.lineTo(x + 46, y);
      g.moveTo(x + def * 40, y - 6);
      g.lineTo(x + def * 40, y + 6);
    } else {
      g.moveTo(x, y - 46);
      g.lineTo(x, y + 46);
      g.moveTo(x - 6, y + def * 40);
      g.lineTo(x + 6, y + def * 40);
    }
    g.stroke();
  }
  function drawError(g, x, y, err, scale, horizontal) {
    const def = Math.max(-1, Math.min(1, -err / scale));
    g.strokeStyle = "#e0a23a";
    g.lineWidth = 3;
    g.beginPath();
    if (horizontal) {
      g.moveTo(x + def * 36, y - 10);
      g.lineTo(x + def * 36, y + 10);
    } else {
      g.moveTo(x - 10, y + def * 36);
      g.lineTo(x + 10, y + def * 36);
    }
    g.stroke();
  }
  function octagon(g, x, y, r) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 8) + i * Math.PI / 4;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    }
    g.closePath();
  }

  function drawLm() {
    const c = $("lmCanvas");
    const g = c.getContext("2d");
    g.clearRect(0, 0, c.width, c.height);
    g.fillStyle = "#10120f";
    g.fillRect(0, 0, c.width, c.height);
    g.save();
    g.translate(c.width / 2, c.height / 2 + 10);
    g.rotate(-state.roll * Math.PI / 180);
    const squash = Math.cos(state.pitch * Math.PI / 180);
    const yaw = Math.sin(state.yaw * Math.PI / 180);
    g.fillStyle = "#c5b48a";
    g.beginPath();
    g.moveTo(-70, -20);
    g.lineTo(70, -20);
    g.lineTo(50, 36);
    g.lineTo(-50, 36);
    g.closePath();
    g.fill();
    g.fillStyle = "#d9d3c4";
    g.fillRect(-28, -78, 56, 58);
    g.fillStyle = "#2b2b2b";
    g.fillRect(-16, -64, 14, 12);
    g.fillRect(4, -64, 14, 12);
    g.strokeStyle = "#ddd";
    g.lineWidth = 3;
    [[-78, 40], [78, 40], [-58, 70], [58, 70]].forEach(([x, y]) => {
      g.beginPath();
      g.moveTo(x * 0.6, 30);
      g.lineTo(x, y);
      g.stroke();
      g.beginPath();
      g.moveTo(x - 10, y);
      g.lineTo(x + 10, y);
      g.stroke();
    });
    g.fillStyle = state.jets ? "#e0a23a" : "#666";
    [[-62, -8], [62, -8], [-48, 28], [48, 28]].forEach(([x, y]) => {
      g.beginPath();
      g.arc(x, y, 6, 0, Math.PI * 2);
      g.fill();
    });
    g.restore();
    g.fillStyle = "#ece7d8";
    g.font = "13px sans-serif";
    g.fillText("Attitude view  +X up, +Z forward, +Y right", 16, 24);
    g.fillText(state.jets ? "RCS commanded" : "RCS quiet", 16, 44);
    g.fillText("Pitch " + state.pitch.toFixed(1) + "   yaw cue " + yaw.toFixed(2) + "   face " + squash.toFixed(2), 16, c.height - 18);
  }

  function readout() {
    $("readout").innerHTML = `
      <div>Roll ${state.roll.toFixed(1)}°<br>rate ${state.rate.roll.toFixed(2)}°/s</div>
      <div>Pitch ${state.pitch.toFixed(1)}°<br>rate ${state.rate.pitch.toFixed(2)}°/s</div>
      <div>Yaw ${state.yaw.toFixed(1)}°<br>rate ${state.rate.yaw.toFixed(2)}°/s</div>`;
  }

  function loop(prev) {
    const now = performance.now();
    const dt = Math.min(0.05, (now - prev) / 1000);
    step(dt);
    drawFdai();
    if (!document.body.classList.contains("fdai-only")) drawLm();
    readout();
    requestAnimationFrame(() => loop(now));
  }

  window.addEventListener("keydown", (e) => {
    const key = e.key.length === 1 ? e.key : "";
    if (e.code.startsWith("Numpad") || ["2", "4", "6", "8", "1", "3"].includes(key)) {
      const digit = e.code.startsWith("Numpad") ? e.code.replace("Numpad", "") : key;
      state.held.add(digit);
      if (e.altKey) state.held.add("hard");
      e.preventDefault();
      explain();
    }
    if (e.code === "NumpadDivide" || e.key === "/") {
      state.rotMode = !state.rotMode;
      explain();
    }
    if (e.key === "k" || e.key === "K") {
      state.pgnsMode = state.pgnsMode === "AUTO" ? "ATT HOLD" : "AUTO";
      renderControls();
      explain();
    }
  });
  window.addEventListener("keyup", (e) => {
    const digit = e.code.startsWith("Numpad") ? e.code.replace("Numpad", "") : e.key;
    state.held.delete(digit);
    if (!e.altKey) state.held.delete("hard");
    explain();
  });

  $("modeFdai").onclick = () => {
    document.body.classList.add("fdai-only");
    $("modeFdai").classList.add("active");
    $("modeBench").classList.remove("active");
  };
  $("modeBench").onclick = () => {
    document.body.classList.remove("fdai-only");
    $("modeBench").classList.add("active");
    $("modeFdai").classList.remove("active");
  };
  $("resetBtn").onclick = () => {
    state.roll = state.pitch = state.yaw = 0;
    state.rate = { roll: 0, pitch: 0, yaw: 0 };
    captureHold();
  };

  buildPanels();
  buildPad();
  buildDap();
  buildLessons();
  renderControls();
  explain();
  requestAnimationFrame(() => loop(performance.now()));
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();

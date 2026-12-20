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
    ["1. Two guidance sections", "PGNS is the primary system: IMU, LM Guidance Computer, and DSKY. The computer’s digital autopilot, the LM DAP, fires the RCS. AGS is the abort backup: abort sensors, Abort Electronics Assembly, and DEDA. GUID CONT beside the commander's FDAI on Panel 1 selects which section commands the Control Electronics Section. The other section can still be displayed."],
    ["2. GUID CONT", "GUID CONT is a two-position locking toggle: PGNS at the top and AGS at the bottom. The switch holds its selected detent. PGNS sends ACA rate commands to the computer and enables the primary jet preamplifiers. AGS sends proportional commands to the ATCA and enables the abort preamplifiers. When PGNS is in control, the AGS follows and does not steer."],
    ["3. MODE CONTROL", "Each guidance section has its own MODE CONTROL switch: AUTO at the top, ATT HOLD in the center, OFF at the bottom. The switch that matters is the one for the section selected on GUID CONT. OFF disables guidance steering, proportional control and translation. Hardover remains available, and DIR still gives two-jet manual control on any axis set to DIR. ATT HOLD lets you command a rate with the ACA and holds the new attitude when the ACA returns to detent. AUTO lets the selected guidance section steer."],
    ["4. ATTITUDE CONTROL", "ROLL, PITCH, and YAW each have MODE CONT, PULSE, and DIR. MODE CONT is the normal setting: proportional control under ATT HOLD, computer or AGS steering under AUTO. PULSE does nothing while PGNS is in control. Under AGS, PULSE opens that axis and fires a train of two-jet pulses while the ACA is past one quarter of full travel. At the same threshold DIR fires two jets continuously. Both PULSE and DIR are open loop: the rate stays until you command the opposite acceleration. Return the switch to MODE CONT to restore automatic control of that axis."],
    ["5. ACA and the number pad", "The real ACA is a pistol grip. Left or right commands roll. Forward commands pitch down, aft commands pitch up. Twist clockwise for yaw right. NASSP maps that grip onto the number pad: 2 pitch up, 8 pitch down, 4 roll left, 6 roll right, 1 yaw left, 3 yaw right. A key is a full command, not a partial stick deflection. Alt with a rotation key is hardover. Slash toggles rotation and translation."],
    ["6. Minimum impulse", "With PGNS in ATT HOLD, Verb 76 selects minimum impulse. Each ACA movement past 2.5 degrees gives one pulse, about 14 milliseconds, and the ACA must return to detent before the next pulse. The computer can accept about five of those commands per second. Verb 77 restores rate command and attitude hold. The NO DAP light comes on in minimum impulse. Do not fly a powered maneuver in this mode."],
    ["7. Deadband", "Under PGNS the DAP deadband comes from Noun 46, not from the DEAD BAND switch. That switch is for AGS: MAX is ±5 degrees, MIN is ±0.3 degree in roll and pitch and ±0.4 degree in yaw. If the ascent or descent engine is on, AGS uses the narrow deadband automatically. Powered PGNS programs often force a 1 degree deadband even if you loaded something else."],
    ["8. FDAI", "Read attitude at the fixed crosshair and roll index. Black arrows on the light scales show ROLL RATE (top), PITCH RATE (right), and YAW RATE (bottom). Amber needles over the ball show a separate error signal. ATTITUDE MON selects PGNS or AGS; RATE/ERR MON selects attitude errors or rendezvous-radar angles. RATE SCALE sets full-scale body rate to 5 or 25 degrees per second. The rate arrows point toward the control input that would cancel the rotation."],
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
    if (mode === "OFF" && sw !== "DIR") {
      return { kind: "hardover-only", jets: "none", text: "MODE CONTROL is OFF. This axis has only hardover response unless you select DIR. Guidance steering and translation are disabled." };
    }
    if (sw === "PULSE" && state.guid === "PGNS") {
      return { kind: "ignored-pulse", jets: "auto", text: "PULSE is inoperative while PGNS is in control. This axis stays under the PGNS mode. PGNS minimum impulse is Verb 76, not this switch." };
    }
    if (sw === "DIR") {
      return { kind: "direct", jets: "two", text: "DIR remains available even with MODE CONTROL OFF. Past one quarter of full ACA travel, two jets fire continuously on the secondary coils. Open loop: the rate remains until you command the opposite acceleration." };
    }
    if (sw === "PULSE" && state.guid === "AGS") {
      return { kind: "ags-pulse", jets: "two pulsed", text: "AGS PULSE. Past one quarter of full ACA travel, two jets fire in a fixed pulse train. Open loop, and attitude is not held until the switch returns to MODE CONT." };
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

  function captureHold() {
    state.hold = { roll: state.roll, pitch: state.pitch, yaw: state.yaw };
  }

  function switchValue(key) {
    return key.startsWith("axis.") ? state.axisSw[key.slice(5)] : String(state[key]);
  }

  const panelUpdates = [];
  function renderControls() {
    panelUpdates.forEach((update) => update());
    $("dapCode").textContent = "V04 N46  R1 " + state.dap.A + state.dap.B + state.dap.C + state.dap.D + state.dap.E + "   R2 0" + state.dap.D2 + "0" + state.dap.D2 + state.dap.E2;
  }

  function applySwitch(key, value) {
    if (key.startsWith("axis.")) state.axisSw[key.slice(5)] = value;
    else if (key === "rateScale") state.rateScale = Number(value);
    else state[key] = value;
    if (key === "pgnsMode" || key === "agsMode" || key === "guid") captureHold();
    renderControls();
    explain();
  }

  function buildPanels() {
    const p1 = $("panel1");
    panelUpdates.push(
      window.LmPanels.build($("panel3"), ["center"], switchValue, applySwitch),
      window.LmPanels.build(p1, ["guide", "monitor", "rate", "rcs"], switchValue, applySwitch)
    );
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
    $("sources").innerHTML = `
      Apollo Operations Handbook, LM, Volume I for attitude modes, Panel 3 deadband, jet logic, and FDAI signal sources.
      <a href="https://www.ibiblio.org/apollo/Documents/lm-10,subs_elementary_functional_diagrams.pdf">Grumman LM-10 and subsequent Elementary Functional Diagrams</a> (9-1005.2 and 11-1005.1–2) for switch detents and MODE CONTROL OFF.
      Luminary GSOP sections 3 and 4 for the DAP, Noun 46, and DAP verbs.
      LM/AGS operating manual and AOH Volume II for DEDA addresses 400 and 410.
      NASSP Quick Start Guide revision 1.6.1 for the number-pad map.
      Cockpit drawing follows the <a href="https://www.apollojournals.org/alsj/a15/a15LMCloseOutPhotos.html">Apollo 15 Falcon closeout photos</a>
      (NASA, scanned by Paul Fjeld) and the <a href="https://www.apollojournals.org/alsj/alsj-FDAI.html">Apollo Lunar Surface Journal LM FDAI reference</a>.
      The FDAI and panels are drawn instruments, not photographs. Switch positions and instrument motion are simulated; the trainer is not an LM mass-properties simulation.`;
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
    window.LmFdai.draw($("fdaiCanvas"), {
      roll: state.roll, pitch: state.pitch, yaw: state.yaw,
      rate: state.rate, rateScale: state.rateScale,
      errors: { roll: errorValue("roll"), pitch: errorValue("pitch"), yaw: errorValue("yaw") },
      errorScale: errorScale()
    });
  }

  function errorScale() {
    if (state.rateErr === "RNDZ RADAR") return 50;
    if (state.attMon === "AGS") return state.deadband === "MIN" ? 1.7 : 14.4;
    if (state.needle === "rate") return 1.25;
    return 5;
  }
  function errorValue(axis) {
    if (state.rateErr === "RNDZ RADAR") return 0;
    if (state.needle === "rate") return state.rate[axis];
    const ref = state.needle === "mode2" ? state.n22[axis] : state.hold[axis];
    return wrap(ref - state[axis]);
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
  loop(performance.now());
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();

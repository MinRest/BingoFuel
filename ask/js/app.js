(() => {
  const $ = (id) => document.getElementById(id);
  const SAMPLE_ID = "sample";

  const state = {
    docs: [],
    active: null,
    index: null,
    lastQuestion: ""
  };

  function setStatus(text, ready) {
    $("status").textContent = text;
    $("status").classList.toggle("ready", !!ready);
  }

  function showLibrary(open) {
    $("library").classList.toggle("open", open);
    if (open) $("library").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function showError(message) {
    const node = $("libraryError");
    node.hidden = !message;
    node.textContent = message || "";
    if (message) showLibrary(true);
  }

  function uid() {
    return "doc-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
  }

  function wordCount(text) {
    return (String(text).trim().match(/\S+/g) || []).length;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function appendHighlighted(parent, text, query) {
    const parts = DocEngine.highlight(text, query);
    for (const part of parts) {
      if (part.mark) {
        const mark = document.createElement("mark");
        mark.textContent = part.text;
        parent.appendChild(mark);
      } else {
        parent.appendChild(document.createTextNode(part.text));
      }
    }
  }

  function renderWelcome() {
    const thread = $("thread");
    clear(thread);
    const card = document.createElement("section");
    card.className = "card empty";
    const title = document.createElement("h2");
    title.textContent = state.active ? "Ask anything in this document" : "Load a document to begin";
    const copy = document.createElement("p");
    copy.className = "hint";
    copy.textContent = state.active
      ? "Try a short question, such as what something means, what to do, or when a rule applies. Answers stay on this device."
      : "Open Documents to load a PDF, Word file, or pasted text. A sample is included so you can try it now.";
    card.append(title, copy);
    if (state.active) {
      const chips = document.createElement("div");
      chips.className = "row";
      const suggestions = state.active.id === SAMPLE_ID
        ? ["When is the library open?", "How do I reserve a study room?", "What happens if I return a book late?"]
        : ["What is this document about?", "What are the main rules?", "What should I do first?"];
      for (const suggestion of suggestions) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip";
        chip.textContent = suggestion;
        chip.addEventListener("click", () => ask(suggestion));
        chips.appendChild(chip);
      }
      card.appendChild(chips);
    }
    thread.appendChild(card);
  }

  function renderAnswer(result) {
    const thread = $("thread");
    if (thread.querySelector(".empty")) clear(thread);

    const you = document.createElement("section");
    you.className = "card bubble you";
    const youLabel = document.createElement("h2");
    youLabel.textContent = "You asked";
    const youText = document.createElement("p");
    youText.className = "answer";
    youText.textContent = result.question;
    you.append(youLabel, youText);

    const reply = document.createElement("section");
    reply.className = "card bubble";
    const label = document.createElement("h2");
    label.textContent = result.found ? "Plain answer" : "No clear match";
    const answer = document.createElement("p");
    answer.className = "answer";
    answer.textContent = result.answer;
    reply.append(label, answer);

    if (result.details && result.details.length) {
      const list = document.createElement("ul");
      list.className = "details";
      for (const detail of result.details) {
        const item = document.createElement("li");
        item.textContent = detail;
        list.appendChild(item);
      }
      reply.appendChild(list);
    }

    if (result.found) {
      const simpler = document.createElement("button");
      simpler.type = "button";
      simpler.className = "chip";
      simpler.textContent = "Say it more simply";
      simpler.addEventListener("click", () => ask(result.question, true));
      reply.appendChild(simpler);
    }

    if (result.sources && result.sources.length) {
      const box = document.createElement("details");
      box.className = "source";
      box.open = !result.found;
      const summary = document.createElement("summary");
      summary.textContent = "Where this comes from";
      box.appendChild(summary);
      for (const source of result.sources) {
        const heading = document.createElement("p");
        heading.innerHTML = "";
        const strong = document.createElement("strong");
        strong.textContent = source.section;
        heading.appendChild(strong);
        const passage = document.createElement("p");
        appendHighlighted(passage, source.text, result.question);
        box.append(heading, passage);
      }
      reply.appendChild(box);
    }

    if (result.followUps && result.followUps.length) {
      const chips = document.createElement("div");
      chips.className = "row";
      chips.style.marginTop = "12px";
      for (const follow of result.followUps) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip";
        chip.textContent = follow;
        chip.addEventListener("click", () => ask(follow));
        chips.appendChild(chip);
      }
      reply.appendChild(chips);
    }

    thread.append(you, reply);
    reply.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderDocList() {
    const list = $("docList");
    clear(list);
    for (const doc of state.docs) {
      const row = document.createElement("div");
      row.className = "docitem";
      const info = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = doc.title;
      const meta = document.createElement("div");
      meta.className = "meta";
      meta.textContent = wordCount(doc.text) + " words";
      info.append(name, meta);
      const actions = document.createElement("div");
      actions.className = "row";
      const open = document.createElement("button");
      open.type = "button";
      open.className = "ghost";
      open.textContent = state.active && state.active.id === doc.id ? "Open now" : "Open";
      open.addEventListener("click", () => openDoc(doc.id));
      actions.appendChild(open);
      if (doc.id !== SAMPLE_ID) {
        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "ghost";
        remove.textContent = "Remove";
        remove.addEventListener("click", () => removeDoc(doc.id));
        actions.appendChild(remove);
      }
      row.append(info, actions);
      list.appendChild(row);
    }
  }

  function updateDocBar() {
    if (!state.active) {
      $("docTitle").textContent = "No document yet";
      $("docMeta").textContent = "Load a file to begin.";
      return;
    }
    $("docTitle").textContent = state.active.title;
    $("docMeta").textContent = wordCount(state.active.text) + " words · saved on this device";
  }

  async function refreshDocs() {
    const saved = await DocStore.listDocs();
    const sample = saved.find((doc) => doc.id === SAMPLE_ID);
    state.docs = saved.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!sample) {
      const text = await fetch("docs/sample.md").then((res) => res.text());
      const doc = {
        id: SAMPLE_ID,
        title: "North Pier Library notes",
        text,
        sourceName: "sample.md",
        updatedAt: 1
      };
      await DocStore.saveDoc(doc);
      state.docs.unshift(doc);
    }
    renderDocList();
  }

  async function openDoc(id) {
    const doc = state.docs.find((item) => item.id === id) || await DocStore.getDoc(id);
    if (!doc) return;
    state.active = doc;
    state.index = DocEngine.buildIndex(doc.text);
    await DocStore.setMeta("activeId", id);
    updateDocBar();
    renderWelcome();
    renderDocList();
    showLibrary(false);
    showError("");
  }

  async function addDoc(partial) {
    const text = DocEngine.normalize(partial.text).trim();
    if (!text) throw new Error("That file did not contain readable text.");
    const doc = {
      id: uid(),
      title: (partial.title || DocEngine.titleFromText(text, "Untitled document")).slice(0, 80),
      text,
      sourceName: partial.sourceName || "pasted text",
      updatedAt: Date.now()
    };
    await DocStore.saveDoc(doc);
    await refreshDocs();
    await openDoc(doc.id);
  }

  async function removeDoc(id) {
    await DocStore.deleteDoc(id);
    await refreshDocs();
    if (state.active && state.active.id === id) await openDoc(SAMPLE_ID);
    else renderDocList();
  }

  async function ask(question, simpler) {
    const q = String(question || "").trim();
    if (!q) return;
    if (!state.index) {
      showError("Load a document before asking a question.");
      return;
    }
    state.lastQuestion = q;
    $("question").value = "";
    const result = DocEngine.answer(state.index, q, { simpler: !!simpler });
    renderAnswer(result);
  }

  async function onFile(file) {
    if (!file) return;
    setStatus("Reading file…");
    try {
      const extracted = await DocExtract.extractFile(file);
      await addDoc(extracted);
      setStatus(navigator.onLine ? "Ready" : "Offline · ready", true);
    } catch (error) {
      showError(error.message || "That file could not be read.");
      setStatus(navigator.onLine ? "Ready" : "Offline · ready", true);
    }
  }

  function bind() {
    $("openLibrary").addEventListener("click", () => showLibrary(true));
    $("closeLibrary").addEventListener("click", () => showLibrary(false));
    $("useSample").addEventListener("click", () => openDoc(SAMPLE_ID));
    $("file").addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      onFile(file);
    });
    $("savePaste").addEventListener("click", async () => {
      try {
        await addDoc({ title: $("pasteTitle").value.trim(), text: $("pasteText").value, sourceName: "pasted text" });
        $("pasteTitle").value = "";
        $("pasteText").value = "";
      } catch (error) {
        showError(error.message || "Paste some text first.");
      }
    });
    $("askForm").addEventListener("submit", (event) => {
      event.preventDefault();
      ask($("question").value);
    });
    $("question").addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        ask($("question").value);
      }
    });
    window.addEventListener("online", () => setStatus("Ready", true));
    window.addEventListener("offline", () => setStatus("Offline · ready", true));
  }

  async function registerWorker() {
    if (!("serviceWorker" in navigator)) return;
    try {
      const hadController = !!navigator.serviceWorker.controller;
      let refreshing = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (!hadController || refreshing) return;
        refreshing = true;
        location.reload();
      });
      const reg = await navigator.serviceWorker.register("sw.js");
      try { reg.update(); } catch (error) {}
    } catch (error) {}
  }

  async function start() {
    bind();
    setStatus("Opening…");
    await refreshDocs();
    const activeId = (await DocStore.getMeta("activeId")) || SAMPLE_ID;
    await openDoc(state.docs.some((doc) => doc.id === activeId) ? activeId : SAMPLE_ID);
    await registerWorker();
    setStatus(navigator.onLine ? "Ready" : "Offline · ready", true);
  }

  start().catch((error) => {
    setStatus("Could not open");
    showError(error.message || "The app could not start.");
  });
})();

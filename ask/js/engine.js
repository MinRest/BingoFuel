(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.DocEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const STOP = new Set(("a an the and or but if then else when while of to in on at by for from with without into over after before about as is are was were be been being am do does did doing have has had having can could should would may might must shall will just than too very also not no yes it its this that these those i you he she they we me my your our their what which who whom whose how why where there here all any each few more most other some such only own same so than too very s t can will just don should now").split(/\s+/));

  function normalize(text) {
    return String(text || "")
      .replace(/\u00a0/g, " ")
      .replace(/[“”]/g, '"')
      .replace(/[‘’]/g, "'")
      .replace(/\r\n?/g, "\n");
  }

  function stem(word) {
    let w = word;
    if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
    else if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
    else if (w.length > 4 && w.endsWith("ied")) w = w.slice(0, -3) + "y";
    else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
    else if (w.length > 4 && w.endsWith("es") && !w.endsWith("ses")) w = w.slice(0, -2);
    else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us")) w = w.slice(0, -1);
    if (w.length > 5 && w.endsWith("tion")) w = w.slice(0, -3);
    return w;
  }

  function tokenize(text) {
    const raw = normalize(text).toLowerCase().match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];
    const out = [];
    for (const token of raw) {
      const clean = token.replace(/'s$/, "");
      if (!clean || STOP.has(clean) || clean.length < 2) continue;
      out.push(stem(clean));
    }
    return out;
  }

  function splitSentences(text) {
    const cleaned = normalize(text).replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
    if (!cleaned) return [];
    const parts = cleaned.match(/[^.!?]+(?:[.!?]+|$)/g) || [cleaned];
    return parts.map((part) => part.trim()).filter((part) => part.length > 1);
  }

  function splitSections(text) {
    const lines = normalize(text).split("\n");
    const sections = [];
    let title = "Opening";
    let buf = [];
    const flush = () => {
      const body = buf.join("\n").trim();
      if (body) sections.push({ title, text: body });
      buf = [];
    };
    for (const line of lines) {
      const heading = line.match(/^\s{0,3}#{1,6}\s+(.+?)\s*$/) || line.match(/^\s*([A-Z][A-Za-z0-9 /&'-]{2,60})\s*$/);
      const looksLikeHeading = heading && (line.trim().startsWith("#") || (line.trim() === line.trim().toUpperCase() && line.trim().length < 48) || /^[A-Z][a-z]+(?: [A-Z][a-z0-9]+)+$/.test(line.trim()) && line.trim().split(" ").length <= 6);
      if (line.trim().startsWith("#") && heading) {
        flush();
        title = heading[1].replace(/#/g, "").trim();
        continue;
      }
      if (!line.trim().startsWith("#") && looksLikeHeading && buf.join("").trim().length > 40) {
        flush();
        title = line.trim();
        continue;
      }
      buf.push(line);
    }
    flush();
    if (!sections.length && normalize(text).trim()) sections.push({ title: "Document", text: normalize(text).trim() });
    return sections;
  }

  function chunkSection(section, indexStart) {
    const paragraphs = section.text.split(/\n{2,}/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
    const chunks = [];
    let current = "";
    const push = () => {
      if (!current) return;
      chunks.push({
        id: indexStart + chunks.length,
        section: section.title,
        text: current
      });
      current = "";
    };
    for (const paragraph of paragraphs.length ? paragraphs : [section.text.replace(/\s+/g, " ").trim()]) {
      if (!current) current = paragraph;
      else if (current.length < 90 && (current + " " + paragraph).length <= 420) current += " " + paragraph;
      else {
        push();
        current = paragraph;
      }
      if (current.length > 700) {
        const sentences = splitSentences(current);
        current = "";
        let piece = "";
        for (const sentence of sentences) {
          if ((piece + " " + sentence).trim().length > 520 && piece) {
            current = piece;
            push();
            piece = sentence;
          } else piece = (piece + " " + sentence).trim();
        }
        current = piece;
      }
    }
    push();
    return chunks;
  }

  function buildIndex(text) {
    const source = normalize(text).trim();
    const sections = splitSections(source);
    const chunks = [];
    for (const section of sections) chunks.push(...chunkSection(section, chunks.length));
    const docs = chunks.map((chunk) => {
      const tokens = tokenize(chunk.section + " " + chunk.text);
      const tf = Object.create(null);
      for (const token of tokens) tf[token] = (tf[token] || 0) + 1;
      return { ...chunk, tokens, tf, length: tokens.length || 1 };
    });
    const df = Object.create(null);
    for (const doc of docs) {
      for (const token of Object.keys(doc.tf)) df[token] = (df[token] || 0) + 1;
    }
    const avgLen = docs.reduce((sum, doc) => sum + doc.length, 0) / (docs.length || 1);
    return { text: source, sections, chunks: docs, df, avgLen, count: docs.length };
  }

  function idf(index, token) {
    const n = index.count || 1;
    const df = index.df[token] || 0;
    return Math.log(1 + (n - df + 0.5) / (df + 0.5));
  }

  function scoreChunk(index, chunk, queryTokens) {
    const k1 = 1.4;
    const b = 0.75;
    let score = 0;
    const seen = new Set();
    for (const token of queryTokens) {
      if (seen.has(token)) continue;
      seen.add(token);
      const freq = chunk.tf[token] || 0;
      if (!freq) continue;
      const denom = freq + k1 * (1 - b + b * (chunk.length / (index.avgLen || 1)));
      score += idf(index, token) * ((freq * (k1 + 1)) / denom);
    }
    const hay = (chunk.section + " " + chunk.text).toLowerCase();
    const phrase = queryTokens.join(" ");
    if (phrase.length > 8 && hay.includes(queryTokens.slice(0, 3).join(" "))) score += 0.8;
    return score;
  }

  function phraseBoost(chunk, query) {
    const hay = (chunk.section + " " + chunk.text).toLowerCase();
    const words = normalize(query).toLowerCase().match(/[a-z0-9]+/g) || [];
    const content = words.filter((word) => !STOP.has(word) && word.length > 2);
    let boost = 0;
    for (let i = 0; i < content.length - 1; i += 1) {
      if (hay.includes(content[i] + " " + content[i + 1])) boost += 1.6;
    }
    const intent = detectIntent(query);
    if (intent === "define" && /\b(is|means|refers to)\b/.test(hay)) boost += 1.1;
    if (intent === "how") {
      for (const word of content) {
        if (hay.includes(word)) boost += 0.15;
      }
    }
    return boost;
  }

  function search(index, query, limit) {
    const queryTokens = tokenize(query);
    if (!index || !index.chunks.length) return [];
    if (!queryTokens.length) {
      return index.chunks.slice(0, limit || 5).map((chunk) => ({ ...chunk, score: 0 }));
    }
    const ranked = index.chunks
      .map((chunk) => {
        const base = scoreChunk(index, chunk, queryTokens);
        return { ...chunk, score: base > 0 ? base + phraseBoost(chunk, query) : 0 };
      })
      .filter((chunk) => chunk.score > 0)
      .sort((a, b) => b.score - a.score);
    const best = ranked[0] ? ranked[0].score : 0;
    return ranked
      .filter((chunk) => chunk.score >= Math.max(0.35, best * 0.28))
      .slice(0, limit || 6);
  }

  function detectIntent(question) {
    const q = normalize(question).toLowerCase().trim();
    if (/^(what is|what's|whats|define|meaning of|what does .+ mean)/.test(q)) return "define";
    if (/^(how do|how can|how to|how does|steps|what should i)/.test(q) || /\bhow do i\b/.test(q)) return "how";
    if (/^(why|what happens if|what if)/.test(q)) return "why";
    if (/^(when|what time|what hours|what day)/.test(q) || /\bhours\b/.test(q)) return "when";
    if (/^(where)\b/.test(q)) return "where";
    if (/^(can i|could i|may i|is it|are |do i|does |am i|will )/.test(q) || /\?$/.test(q) && /^(can|could|may|is|are|do|does|will)\b/.test(q)) return "yesno";
    if (/^(list|which|what are)\b/.test(q)) return "list";
    if (/\b(cost|fee|price|how much|how many|how long|how late)\b/.test(q)) return "fact";
    return "fact";
  }

  function overlapScore(sentence, queryTokens) {
    const tokens = new Set(tokenize(sentence));
    if (!queryTokens.length) return 0;
    let hit = 0;
    for (const token of queryTokens) if (tokens.has(token)) hit += 1;
    return hit / queryTokens.length;
  }

  function sentenceScore(sentence, queryTokens, intent, chunkScore) {
    let score = overlapScore(sentence, queryTokens) * 4 + Math.min(chunkScore, 4) * 0.15;
    const lower = sentence.toLowerCase();
    if (intent === "define" && /\b(is|means|refers to|called)\b/.test(lower)) score += 1.2;
    if (intent === "how" && /\b(to |need|bring|use|reserve|call|sign|renew|pay|arrive)\b/.test(lower)) score += 0.6;
    if (intent === "when" && /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|evening|hour|day|minute|open|closed|due)\b/.test(lower)) score += 1;
    if (intent === "fact" && /\d/.test(sentence)) score += 0.8;
    if (intent === "yesno" && /\b(not|no|cannot|can't|do not|don't|allowed|need|must|free)\b/.test(lower)) score += 0.4;
    if (sentence.length < 28) score -= 0.4;
    if (sentence.length > 240) score -= 0.5;
    return score;
  }

  function uniqueSentences(items) {
    const kept = [];
    for (const item of items) {
      const key = item.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (kept.some((other) => {
        const otherKey = other.text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        return otherKey === key || otherKey.includes(key) || key.includes(otherKey);
      })) continue;
      kept.push(item);
    }
    return kept;
  }

  function plainLead(intent, sentences, question) {
    const first = sentences[0];
    if (!first) return "I could not find that in this document.";
    const joined = sentences.map((item) => item.text).join(" ");
    if (intent === "yesno") {
      const blob = joined.toLowerCase();
      const negative = /\b(not allowed|not permitted|cannot|can't|do not|don't|never|closed|not refunded)\b/.test(blob);
      const cleaned = blob.replace(/\bnot allowed\b/g, " ").replace(/\bnot permitted\b/g, " ");
      const positive = /\b(allowed|permitted|free|may|welcome)\b/.test(cleaned);
      if (negative && !positive) return "No. " + joined;
      if (positive && !negative) return "Yes. " + joined;
    }
    if (intent === "how") return joined;
    if (intent === "when" || intent === "list") return joined;
    if (intent === "define") return first.text;
    return first.text;
  }

  function followUps(index, hits, question) {
    const titles = [];
    for (const hit of hits) {
      if (hit.section && !titles.includes(hit.section) && hit.section !== "Opening") titles.push(hit.section);
    }
    for (const section of index.sections) {
      if (titles.length >= 3) break;
      if (section.title !== "Opening" && !titles.includes(section.title)) titles.push(section.title);
    }
    return titles.slice(0, 3).map((title) => "What does the document say about " + title.toLowerCase() + "?");
  }

  function answer(index, question, options) {
    const q = normalize(question).trim();
    const simpler = !!(options && options.simpler);
    if (!q) {
      return { found: false, question: q, answer: "Ask a question about the document.", details: [], sources: [], followUps: [] };
    }
    const hits = search(index, q, 6);
    const best = hits[0];
    if (!best || best.score < 0.35) {
      const closest = search(index, q, 3);
      return {
        found: false,
        question: q,
        intent: detectIntent(q),
        answer: "I could not find a clear answer in this document. Try different words, or load a document that covers this.",
        details: closest.map((hit) => hit.section + ": " + splitSentences(hit.text)[0]).filter(Boolean),
        sources: closest.map(publicHit),
        followUps: followUps(index, closest, q)
      };
    }
    const intent = detectIntent(q);
    const queryTokens = tokenize(q);
    const related = hits.filter((hit) => hit.section === best.section && hit.score >= best.score * 0.72);
    const passage = (intent === "how" || intent === "when" || intent === "list")
      ? related.sort((a, b) => a.id - b.id).map((hit) => hit.text).join(" ")
      : best.text;
    const passageSentences = splitSentences(passage).map((text) => ({
      text,
      section: best.section,
      score: sentenceScore(text, queryTokens, intent, best.score)
    }));
    const ranked = passageSentences.slice().sort((a, b) => b.score - a.score);
    const usable = uniqueSentences(passageSentences);
    const focused = intent === "define" || intent === "fact" || intent === "yesno";
    const leadSentences = simpler
      ? ranked.slice(0, 2).sort((a, b) => a.text.length - b.text.length)
      : focused
        ? ranked.slice(0, 1)
        : usable;
    const lead = plainLead(intent, leadSentences, q);
    const details = usable
      .map((item) => item.text)
      .filter((text) => !lead.includes(text))
      .slice(0, simpler ? 2 : 4);
    return {
      found: true,
      question: q,
      intent,
      answer: lead,
      details,
      sources: hits.slice(0, 3).map(publicHit),
      followUps: followUps(index, hits, q)
    };
  }

  function publicHit(hit) {
    return { section: hit.section, text: hit.text, score: Number(hit.score.toFixed(3)) };
  }

  function highlight(text, query) {
    const tokens = tokenize(query);
    const source = String(text || "");
    if (!tokens.length) return [{ text: source, mark: false }];
    const pattern = new RegExp("\\b(" + tokens.map(escapeRegExp).join("|") + ")\\w*", "ig");
    const parts = [];
    let last = 0;
    source.replace(pattern, (match, _g, offset) => {
      if (offset > last) parts.push({ text: source.slice(last, offset), mark: false });
      parts.push({ text: match, mark: true });
      last = offset + match.length;
      return match;
    });
    if (last < source.length) parts.push({ text: source.slice(last), mark: false });
    return parts.length ? parts : [{ text: source, mark: false }];
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function titleFromText(text, fallback) {
    const heading = normalize(text).split("\n").map((line) => line.trim()).find((line) => line.startsWith("#") || (line && line.length < 80));
    if (!heading) return fallback || "Untitled document";
    return heading.replace(/^#+\s*/, "").slice(0, 80);
  }

  return {
    normalize,
    tokenize,
    splitSentences,
    splitSections,
    buildIndex,
    search,
    answer,
    highlight,
    titleFromText,
    detectIntent
  };
});

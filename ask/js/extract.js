(function (root) {
  function readAsArrayBuffer(file) {
    return file.arrayBuffer();
  }

  function readAsText(file) {
    return file.text();
  }

  function decodeXml(value) {
    return value
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)));
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === "function") {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    throw new Error("This browser cannot unpack that file.");
  }

  function findEndOfCentralDirectory(view) {
    for (let i = view.byteLength - 22; i >= 0; i -= 1) {
      if (view.getUint32(i, true) === 0x06054b50) return i;
    }
    return -1;
  }

  async function unzipText(buffer, wanted) {
    const view = new DataView(buffer);
    const bytes = new Uint8Array(buffer);
    const eocd = findEndOfCentralDirectory(view);
    if (eocd < 0) throw new Error("That Word file could not be read.");
    const entries = view.getUint16(eocd + 10, true);
    let offset = view.getUint32(eocd + 16, true);
    for (let i = 0; i < entries; i += 1) {
      if (view.getUint32(offset, true) !== 0x02014b50) break;
      const method = view.getUint16(offset + 10, true);
      const compressed = view.getUint32(offset + 20, true);
      const nameLen = view.getUint16(offset + 28, true);
      const extraLen = view.getUint16(offset + 30, true);
      const commentLen = view.getUint16(offset + 32, true);
      const localOffset = view.getUint32(offset + 42, true);
      const name = new TextDecoder().decode(bytes.slice(offset + 46, offset + 46 + nameLen));
      if (name === wanted) {
        const localNameLen = view.getUint16(localOffset + 26, true);
        const localExtra = view.getUint16(localOffset + 28, true);
        const dataStart = localOffset + 30 + localNameLen + localExtra;
        const data = bytes.slice(dataStart, dataStart + compressed);
        const raw = method === 0 ? data : method === 8 ? await inflateRaw(data) : null;
        if (!raw) throw new Error("That Word file uses a compression this app cannot read.");
        return new TextDecoder().decode(raw);
      }
      offset += 46 + nameLen + extraLen + commentLen;
    }
    throw new Error("That Word file is missing its document text.");
  }

  function docxXmlToText(xml) {
    return decodeXml(
      xml
        .replace(/<w:tab\b[^/]*\/>/g, "\t")
        .replace(/<w:br\b[^/]*\/>/g, "\n")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
    ).replace(/\n{3,}/g, "\n\n").trim();
  }

  async function extractPdf(buffer) {
    let pdfjs;
    try {
      pdfjs = await import(new URL("vendor/pdf.min.mjs", document.baseURI).href);
    } catch (error) {
      throw new Error("The PDF reader could not start. Reload the page and try that file again.");
    }
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("vendor/pdf.worker.min.mjs", document.baseURI).href;
    const pdf = await pdfjs.getDocument({ data: buffer }).promise;
    const pages = [];
    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      const line = content.items.map((item) => item.str).join(" ").replace(/\s+/g, " ").trim();
      if (line) pages.push(line);
    }
    const text = pages.join("\n\n").trim();
    if (!text) throw new Error("This PDF has no selectable text. If it is a scan, the words are stored as pictures.");
    return text;
  }

  function prettyJson(text) {
    try {
      return JSON.stringify(JSON.parse(text), null, 2);
    } catch (error) {
      return text;
    }
  }

  async function extractFile(file) {
    const name = file.name || "document";
    const lower = name.toLowerCase();
    if (lower.endsWith(".pdf") || file.type === "application/pdf") {
      return { title: name.replace(/\.pdf$/i, ""), text: await extractPdf(await readAsArrayBuffer(file)), sourceName: name };
    }
    if (lower.endsWith(".docx") || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
      const xml = await unzipText(await readAsArrayBuffer(file), "word/document.xml");
      return { title: name.replace(/\.docx$/i, ""), text: docxXmlToText(xml), sourceName: name };
    }
    if (lower.endsWith(".doc")) {
      throw new Error("Older .doc files are not supported. Save the file as .docx or PDF, then load it again.");
    }
    let text = await readAsText(file);
    if (lower.endsWith(".json")) text = prettyJson(text);
    return { title: name.replace(/\.[^.]+$/, ""), text: text, sourceName: name };
  }

  root.DocExtract = { extractFile, extractPdf, docxXmlToText };
})(typeof globalThis !== "undefined" ? globalThis : this);

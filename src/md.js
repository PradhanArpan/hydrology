// Markdown + KaTeX renderer with course extensions.
// Globals `marked` and `katex` are loaded from assets/vendor.
/* global marked, katex */

let n = 0;
const key = () => "XQPH" + n++ + "QX";
export const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function math(tex, display) {
  try { return katex.renderToString(tex, { displayMode: display, throwOnError: false, strict: "ignore" }); }
  catch (e) { return "<code>" + esc(tex) + "</code>"; }
}

export function inline(s) {
  const store = {};
  s = String(s).replace(/\$([^$\n]+?)\$/g, (m, t) => { const k = key(); store[k] = math(t, false); return k; });
  let h = marked.parseInline(s);
  for (const k in store) h = h.split(k).join(store[k]);
  return h;
}

function parseLegacyQuiz(txt) {
  const blocks = String(txt).trim().split(/\n\s*\n+/);
  const items = [];
  blocks.forEach((blk, bIdx) => {
    const lines = blk.split("\n").map(l => l.trim()).filter(Boolean);
    if (!lines.length) return;
    const qMatch = lines[0].match(/^\d+[.)]\s*(.+)$/);
    const qText = qMatch ? qMatch[1] : lines[0];
    const opts = [];
    let ans = 0;
    for (let i = 1; i < lines.length; i++) {
      const m = lines[i].match(/^([*-])\s*(.+)$/);
      if (m) {
        if (m[1] === "*") ans = opts.length;
        opts.push(m[2]);
      }
    }
    if (opts.length >= 2) {
      // Deterministic permutation so * first-listed answers are distributed across choices
      const shift = (bIdx * 3 + 1) % opts.length;
      const rotated = opts.map((_, k) => opts[(k - shift + opts.length) % opts.length]);
      const newAns = (ans + shift) % opts.length;
      items.push({ q: qText, options: rotated, answer: newAns, why: "Correct answer: " + opts[ans] });
    }
  });
  return items;
}

function quizHtml(json) {
  let items;
  try { items = JSON.parse(json); } catch (e) {
    items = parseLegacyQuiz(json);
    if (!items.length) return '<div class="callout warn">Quiz JSON error: ' + esc(e.message) + "</div>";
  }
  const id = "qz" + n++;
  let h = '<div class="quiz" id="' + id + '">';
  items.forEach((it, i) => {
    h += '<div class="qitem" data-ans="' + it.answer + '"><div class="qq">' + (i + 1) + ". " + inline(it.q) + "</div>";
    it.options.forEach((o, j) => { h += '<label><input type="radio" name="' + id + "_" + i + '" value="' + j + '"> <span>' + inline(o) + "</span></label>"; });
    h += '<div class="why" hidden>' + inline(it.why || "") + "</div></div>";
  });
  return h + '<p class="qscore" aria-live="polite"></p></div>';
}

function parseLegacyCheck(txt) {
  const lines = String(txt).trim().split("\n").map(l => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const eq = lines[0].match(/^([A-Za-z0-9_.\s]+?)\s*=\s*([-+]?[\d,]*\.?\d+)\s*(.*)$/);
  if (!eq) return [];
  const varName = eq[1].trim();
  const ans = parseFloat(eq[2].replace(/,/g, ""));
  let unit = (eq[3] || "").trim();
  let tol = 0.02;
  let hint = "";
  for (let i = 1; i < lines.length; i++) {
    const tm = lines[i].match(/^Tolerance\s*:\s*([-+]?[\d,]*\.?\d+)\s*(.*)$/i);
    if (tm) {
      const absTol = parseFloat(tm[1].replace(/,/g, ""));
      if (!unit && tm[2]) unit = tm[2].trim();
      if (isFinite(absTol)) tol = ans !== 0 ? Math.max(0.01, absTol / Math.abs(ans)) : absTol;
      continue;
    }
    const hm = lines[i].match(/^Hint\s*:\s*(.+)$/i);
    if (hm) { hint = hm[1].trim(); continue; }
  }
  return [{ q: "Enter $" + varName.replace(/_/g, "\\_") + "$", answer: ans, tol, unit, hint }];
}

function checkHtml(json) {
  let items;
  try { items = JSON.parse(json); } catch (e) {
    items = parseLegacyCheck(json);
    if (!items.length) return '<div class="callout warn">Check JSON error: ' + esc(e.message) + "</div>";
  }
  if (!Array.isArray(items)) items = [items];
  return items.map(it => '<div class="chk" data-a="' + it.answer + '" data-tol="' + (it.tol == null ? 0.02 : it.tol) + '">' +
    '<div class="cq">✎ ' + inline(it.q) + '</div><div class="row"><input type="text" inputmode="decimal" placeholder="your answer"> <span>' + esc(it.unit || "") + '</span> ' +
    '<button class="btn">Check</button>' + (it.hint ? ' <button class="btn ghost" data-k="hint">Hint</button>' : "") + (it.solution ? ' <button class="btn ghost" data-k="solx">Show working</button>' : "") + '</div>' +
    '<div class="fb" hidden></div>' + (it.hint ? '<div class="hint" hidden>' + inline(it.hint) + '</div>' : "") + (it.solution ? '<div class="solx" hidden>' + inline(it.solution) + '</div>' : "") + '</div>').join("");
}

function flashcardsHtml(json) {
  let cards;
  try { cards = JSON.parse(json); } catch (e) { return '<div class="callout warn">Flashcards JSON error: ' + esc(e.message) + "</div>"; }
  if (!Array.isArray(cards) || !cards.length) return "";
  const rendered = cards.map(c => ({
    tag: esc(c.tag || "Concept Check"),
    front: inline(c.front || ""),
    back: inline(c.back || "")
  }));
  const payload = JSON.stringify(rendered).replace(/</g, "\\u003c");
  return '<div class="fc-deck">' +
    '<div class="fc-head"><span class="fc-badge">✦ Formative Check · Flashcards</span><span class="fc-stats" aria-live="polite">Card 1 / ' + rendered.length + ' · Mastered 0 / ' + rendered.length + '</span></div>' +
    '<div class="fc-stage">' +
      '<div class="fc-card" tabindex="0" role="button" aria-pressed="false" title="Click or press Space to flip">' +
        '<div class="fc-side-lbl">' + rendered[0].tag + ' · Prompt (click to reveal)</div>' +
        '<div class="fc-text">' + rendered[0].front + '</div>' +
      '</div>' +
      '<div class="fc-actions">' +
        '<div class="fc-nav">' +
          '<button type="button" class="fc-btn" data-act="prev">◀ Prev</button>' +
          '<button type="button" class="fc-btn primary" data-act="flip">Flip Card</button>' +
          '<button type="button" class="fc-btn" data-act="next">Next ▶</button>' +
        '</div>' +
        '<div class="fc-rate">' +
          '<button type="button" class="fc-btn ok" data-act="master">✓ Got it</button>' +
        '</div>' +
      '</div>' +
    '</div>' +
    '<script type="application/json" class="fc-data">' + payload + '</script>' +
  '</div>';
}

function matchHtml(json) {
  let obj;
  try { obj = JSON.parse(json); } catch (e) { return '<div class="callout warn">Match JSON error: ' + esc(e.message) + "</div>"; }
  const title = esc((!Array.isArray(obj) && obj.title) ? obj.title : "Match Concepts Before Moving On");
  const raw = Array.isArray(obj) ? obj : (obj.pairs || []);
  if (!raw.length) return "";
  const pairs = raw.map((p, idx) => ({ id: idx, left: inline(p.left || ""), right: inline(p.right || "") }));
  const payload = JSON.stringify(pairs).replace(/</g, "\\u003c");
  return '<div class="match-box">' +
    '<div class="match-head"><span class="match-title">⇄ Formative Check · ' + title + '</span><button type="button" class="fc-btn" data-act="reset">Shuffle</button></div>' +
    '<div class="match-grid">' +
      '<div class="match-col" data-side="left"></div>' +
      '<div class="match-col" data-side="right"></div>' +
    '</div>' +
    '<div class="match-foot"><span class="match-score" aria-live="polite">Select a term on the left, then its match on the right.</span></div>' +
    '<script type="application/json" class="match-data">' + payload + '</script>' +
  '</div>';
}

export function renderMd(src) {
  src = String(src).replace(/\r\n?/g, "\n");
  const store = {};
  const put = html => { const k = key(); store[k] = html; return "\n\n" + k + "\n\n"; };
  src = src.replace(/```quiz\s*\n([\s\S]*?)\n```/g, (m, j) => put(quizHtml(j)));
  src = src.replace(/```check\s*\n([\s\S]*?)\n```/g, (m, j) => put(checkHtml(j)));
  src = src.replace(/```flashcards\s*\n([\s\S]*?)\n```/g, (m, j) => put(flashcardsHtml(j)));
  src = src.replace(/```match\s*\n([\s\S]*?)\n```/g, (m, j) => put(matchHtml(j)));
  src = src.replace(/```[\s\S]*?```/g, m => put(marked.parse(m)));
  src = src.replace(/^::widget\[([\w-]+)\]\s*$/gm, (m, w) => put('<div class="wg-mount" data-w="' + w + '"></div>'));
  src = src.replace(/^:::(\w+)[ \t]*(.*)\n([\s\S]*?)\n:::[ \t]*$/gm, (m, type, title, body) => {
    const inner = renderMd(body);
    if (type === "sol") return put('<details class="sol"><summary>' + inline(title || "Show solution") + "</summary>" + inner + "</details>");
    if (type === "gallery" || type === "photos") return put('<div class="gallery' + (type === "photos" ? " photos" : "") + '">' + inner.replace(/<\/?p>/g, "") + "</div>");
    return put('<div class="callout ' + type + '"><span class="ct">' + inline(title || type) + "</span>" + inner + "</div>");
  });
  src = src.replace(/\$\$([\s\S]+?)\$\$/g, (m, t) => put(math(t, true)).trim());
  src = src.replace(/(^|[^\\$])\$([^\s$](?:[^$\n]*?))\$(?!\d)/g, (m, pre, t) => { const k = key(); store[k] = math(t.trim(), false); return pre + k; });
  let html = marked.parse(src, { mangle: false, headerIds: false });
  for (let pass = 0; pass < 5; pass++) {
    let changed = false;
    for (const k in store) if (html.indexOf(k) >= 0) { html = html.split("<p>" + k + "</p>").join(store[k]).split(k).join(store[k]); changed = true; }
    if (!changed) break;
  }
  return html;
}

// DOM post-processing after the HTML is inserted.
export function enhance(root) {
  root.querySelectorAll("blockquote").forEach(bq => {
    const p = bq.querySelector("p"); if (!p) return;
    const m = p.innerHTML.match(/^\[!(\w+)\]\s*([^<\n]*)/); if (!m) return;
    const div = document.createElement("div");
    div.className = "callout " + m[1].toLowerCase() + (/^\s*key ideas\s*$/i.test(m[2] || "") ? " keyideas" : "");
    p.innerHTML = p.innerHTML.replace(m[0], "").replace(/^\s*<br>/, "");
    div.innerHTML = '<span class="ct">' + esc(m[2] || m[1]) + "</span>" + bq.innerHTML;
    bq.replaceWith(div);
  });
  // lone images -> figures with captions (alt text; " — " splits caption and source).
  // An image title that is a URL (e.g. a Wikimedia Commons file page) turns the source into a credit link.
  const credit = (img, src) => {
    const t = img.getAttribute("title") || "";
    if (/^https?:/.test(t)) return ' <a class="src" href="' + esc(t) + '" target="_blank" rel="noopener">' + esc(src || "Source") + " ↗</a>";
    return src ? ' <span class="src">' + esc(src) + "</span>" : "";
  };
  root.querySelectorAll("p > img:only-child").forEach(img => {
    const p = img.parentElement; if (p.textContent.trim()) return;
    const fig = document.createElement("figure");
    const [cap, src] = (img.alt || "").split(" — ");
    fig.appendChild(img.cloneNode());
    if (cap) { const fc = document.createElement("figcaption"); fc.innerHTML = esc(cap) + credit(img, src); fig.appendChild(fc); }
    p.replaceWith(fig);
  });
  root.querySelectorAll(".gallery > img").forEach(img => {
    const fig = document.createElement("figure"); fig.appendChild(img.cloneNode());
    const [cap, src] = (img.alt || "").split(" — ");
    const fc = document.createElement("figcaption"); fc.innerHTML = esc(cap || "") + credit(img, src); fig.appendChild(fc);
    img.replaceWith(fig);
  });
  // external photos: if one cannot load, show a link to it instead of a broken image
  root.querySelectorAll('img[src^="http"]').forEach(i => {
    i.referrerPolicy = "no-referrer";
    i.addEventListener("error", () => {
      const t = i.getAttribute("title") || i.getAttribute("src");
      const d = document.createElement("div"); d.className = "img-missing";
      d.innerHTML = 'Photo could not load here. <a href="' + esc(t) + '" target="_blank" rel="noopener">Open it on the source site ↗</a>';
      i.replaceWith(d);
    });
  });
  root.querySelectorAll("img").forEach(i => {
    i.loading = "lazy";
    i.addEventListener("click", () => {
      const o = document.createElement("div"); o.className = "lightbox";
      o.innerHTML = '<img src="' + i.getAttribute("src") + '" alt=""><p>' + esc((i.alt || "").replace(" — ", " · ")) + "</p>";
      o.addEventListener("click", () => o.remove()); document.body.appendChild(o);
    });
  });
  // wide tables scroll inside their own box, never the page
  root.querySelectorAll("table").forEach(t => {
    if (t.parentElement && t.parentElement.classList.contains("tbl-wrap")) return;
    const w = document.createElement("div"); w.className = "tbl-wrap";
    t.replaceWith(w); w.appendChild(t);
  });
  root.querySelectorAll("td").forEach(td => { if (/^\s*[-−+]?[\d,]*\.?\d+(\s*%)?\s*$/.test(td.textContent)) td.classList.add("num"); });
  root.querySelectorAll('a[href^="http"]').forEach(a => { a.target = "_blank"; a.rel = "noopener"; });
  root.querySelectorAll(".chk").forEach(c => {
    const inp = c.querySelector("input"), fb = c.querySelector(".fb"), a = +c.dataset.a, tol = +c.dataset.tol;
    const test = () => {
      const v = parseFloat(String(inp.value).replace(/,/g, "").replace("−", "-"));
      fb.hidden = false;
      if (!isFinite(v)) { fb.className = "fb no"; fb.textContent = "Enter a number."; return; }
      const ok = Math.abs(v - a) <= Math.max(Math.abs(a) * tol, 1e-9);
      fb.className = "fb " + (ok ? "ok" : "no");
      fb.textContent = ok ? "✓ Correct — " + a + " (within " + Math.round(tol * 100) + " %)." : (Math.abs(v - a) <= Math.abs(a) * 0.15 ? "Close, but not within " + Math.round(tol * 100) + " %. Check rounding and units." : "Not yet. Try again, or open the hint.");
    };
    c.querySelector(".btn:not(.ghost)").addEventListener("click", test);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") test(); });
    c.querySelectorAll("[data-k]").forEach(b => b.addEventListener("click", () => { const el = c.querySelector("." + b.dataset.k); el.hidden = !el.hidden; }));
  });
  root.querySelectorAll(".quiz").forEach(q => {
    const score = q.querySelector(".qscore"), items = q.querySelectorAll(".qitem");
    q.addEventListener("change", e => {
      const it = e.target.closest(".qitem"); if (!it || it.dataset.done) return;
      const ans = +it.dataset.ans;
      it.querySelectorAll("label").forEach((l, j) => {
        const inp = l.querySelector("input"); inp.disabled = true;
        if (j === ans) l.classList.add("right"); else if (inp.checked) l.classList.add("wrong");
      });
      it.dataset.done = "1"; it.dataset.ok = +e.target.value === ans ? "1" : "0";
      it.querySelector(".why").hidden = false;
      const done = q.querySelectorAll(".qitem[data-done]").length, ok = q.querySelectorAll('.qitem[data-ok="1"]').length;
      score.textContent = "Score " + ok + " / " + done + (done === items.length ? " · all answered" : "");
    });
  });

  // Formative Flashcards Deck
  root.querySelectorAll(".fc-deck").forEach(deck => {
    const dataEl = deck.querySelector(".fc-data");
    if (!dataEl) return;
    let cards;
    try { cards = JSON.parse(dataEl.textContent); } catch (e) { return; }
    let idx = 0, flipped = false;
    const mastered = new Set();
    const cardEl = deck.querySelector(".fc-card");
    const lblEl = deck.querySelector(".fc-side-lbl");
    const txtEl = deck.querySelector(".fc-text");
    const statsEl = deck.querySelector(".fc-stats");
    const prevBtn = deck.querySelector('[data-act="prev"]');
    const nextBtn = deck.querySelector('[data-act="next"]');
    const masterBtn = deck.querySelector('[data-act="master"]');

    const sync = () => {
      const c = cards[idx];
      cardEl.classList.toggle("flipped", flipped);
      cardEl.setAttribute("aria-pressed", String(flipped));
      lblEl.innerHTML = c.tag + (flipped ? " · Answer / Key Takeaway (click to flip back)" : " · Prompt (click to reveal)");
      txtEl.innerHTML = flipped ? c.back : c.front;
      statsEl.textContent = "Card " + (idx + 1) + " / " + cards.length + " · Mastered " + mastered.size + " / " + cards.length;
      prevBtn.disabled = idx === 0;
      nextBtn.disabled = idx === cards.length - 1;
      const isDone = mastered.has(idx);
      masterBtn.classList.toggle("active", isDone);
      masterBtn.textContent = isDone ? "✓ Mastered" : "✓ Got it";
    };
    const flip = () => { flipped = !flipped; sync(); };
    cardEl.addEventListener("click", flip);
    cardEl.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); } });
    deck.querySelector('[data-act="flip"]').addEventListener("click", flip);
    prevBtn.addEventListener("click", () => { if (idx > 0) { idx--; flipped = false; sync(); } });
    nextBtn.addEventListener("click", () => { if (idx < cards.length - 1) { idx++; flipped = false; sync(); } });
    masterBtn.addEventListener("click", () => {
      if (mastered.has(idx)) mastered.delete(idx); else mastered.add(idx);
      if (mastered.has(idx) && idx < cards.length - 1) { idx++; flipped = false; }
      sync();
    });
    sync();
  });

  // Formative Concept Matching
  root.querySelectorAll(".match-box").forEach(box => {
    const dataEl = box.querySelector(".match-data");
    if (!dataEl) return;
    let pairs;
    try { pairs = JSON.parse(dataEl.textContent); } catch (e) { return; }
    const leftCol = box.querySelector('[data-side="left"]');
    const rightCol = box.querySelector('[data-side="right"]');
    const scoreEl = box.querySelector(".match-score");
    let selL = null, selR = null, tries = 0;
    const matched = new Set();

    const shuffle = arr => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    const renderBoard = () => {
      matched.clear(); selL = null; selR = null; tries = 0;
      leftCol.innerHTML = ""; rightCol.innerHTML = "";
      pairs.forEach(p => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "match-item"; b.dataset.id = String(p.id);
        b.innerHTML = p.left;
        leftCol.appendChild(b);
      });
      shuffle(pairs).forEach(p => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "match-item"; b.dataset.id = String(p.id);
        b.innerHTML = p.right;
        rightCol.appendChild(b);
      });
      scoreEl.textContent = "Matched 0 / " + pairs.length + " · Click a pair to check.";
    };

    const checkPair = () => {
      if (!selL || !selR) return;
      tries++;
      const lId = selL.dataset.id, rId = selR.dataset.id;
      if (lId === rId) {
        matched.add(lId);
        selL.classList.remove("sel"); selR.classList.remove("sel");
        selL.classList.add("matched"); selR.classList.add("matched");
        selL.disabled = true; selR.disabled = true;
        selL = null; selR = null;
        scoreEl.textContent = matched.size === pairs.length
          ? "✓ All " + pairs.length + " pairs matched in " + tries + " tries!"
          : "Matched " + matched.size + " / " + pairs.length + " pairs";
      } else {
        const a = selL, b = selR;
        a.classList.remove("sel"); b.classList.remove("sel");
        a.classList.add("bad"); b.classList.add("bad");
        selL = null; selR = null;
        setTimeout(() => { a.classList.remove("bad"); b.classList.remove("bad"); }, 450);
        scoreEl.textContent = "Not a match — try again (" + matched.size + " / " + pairs.length + " matched)";
      }
    };

    leftCol.addEventListener("click", e => {
      const btn = e.target.closest(".match-item");
      if (!btn || btn.disabled) return;
      leftCol.querySelectorAll(".match-item").forEach(x => x.classList.remove("sel"));
      btn.classList.add("sel"); selL = btn;
      checkPair();
    });
    rightCol.addEventListener("click", e => {
      const btn = e.target.closest(".match-item");
      if (!btn || btn.disabled) return;
      rightCol.querySelectorAll(".match-item").forEach(x => x.classList.remove("sel"));
      btn.classList.add("sel"); selR = btn;
      checkPair();
    });
    box.querySelector('[data-act="reset"]').addEventListener("click", renderBoard);
    renderBoard();
  });
}

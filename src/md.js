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
  const letters = ["A", "B", "C", "D", "E", "F"];
  let h = '<div class="quiz fb-fa" id="' + id + '" data-total="' + items.length + '">' +
    '<div class="fa-head">' +
      '<span class="fa-badge">✦ Formative Check · Quick Quiz</span>' +
      '<div class="fa-head-right">' +
        '<span class="qscore" aria-live="polite">0 / ' + items.length + ' answered</span>' +
        '<button type="button" class="fa-btn" data-act="retry" hidden>↻ Retry</button>' +
      '</div>' +
    '</div>' +
    '<div class="fa-meter" aria-hidden="true"><i style="width:0%"></i></div>' +
    '<div class="qz-body">';
  items.forEach((it, i) => {
    h += '<div class="qitem" data-ans="' + it.answer + '">' +
      '<div class="qq"><span class="qnum">' + (i + 1) + '</span><span>' + inline(it.q) + '</span></div>' +
      '<div class="qopts">';
    it.options.forEach((o, j) => {
      const ltr = letters[j] || String(j + 1);
      h += '<label class="qopt"><input type="radio" name="' + id + "_" + i + '" value="' + j + '">' +
        '<span class="qopt-key">' + ltr + '</span>' +
        '<span class="qopt-txt">' + inline(o) + '</span>' +
        '<span class="qopt-mark" aria-hidden="true"></span></label>';
    });
    h += '</div>' +
      '<div class="why" hidden><span class="why-tag"></span><div class="why-body">' + inline(it.why || "") + '</div></div>' +
    '</div>';
  });
  return h + '</div><div class="qz-summary" hidden aria-live="polite"></div></div>';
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
  return items.map(it => {
    const tol = it.tol == null ? 0.02 : it.tol;
    const tolPct = Math.round(tol * 100);
    return '<div class="chk fb-fa" data-a="' + it.answer + '" data-tol="' + tol + '">' +
      '<div class="fa-head">' +
        '<span class="fa-badge">✎ Formative Check · Numerical</span>' +
        '<div class="fa-head-right">' +
          '<span class="chk-pill">Tolerance ±' + tolPct + '%</span>' +
          '<span class="chk-state" aria-live="polite"></span>' +
        '</div>' +
      '</div>' +
      '<div class="chk-body">' +
        '<div class="cq">' + inline(it.q) + '</div>' +
        '<div class="row">' +
          '<div class="chk-inpwrap"><input type="text" inputmode="decimal" placeholder="Enter value">' + (it.unit ? '<span class="chk-unit">' + esc(it.unit) + '</span>' : '') + '</div>' +
          '<button type="button" class="btn chk-go">Check</button>' +
          (it.hint ? ' <button type="button" class="fa-toggle" data-k="hint" aria-expanded="false"><span class="fa-chev">▸</span> Hint</button>' : "") +
          (it.solution ? ' <button type="button" class="fa-toggle" data-k="solx" aria-expanded="false"><span class="fa-chev">▸</span> Working</button>' : "") +
        '</div>' +
        '<div class="fb" hidden aria-live="polite"></div>' +
        (it.hint ? '<div class="hint fa-callout" hidden>' + inline(it.hint) + '</div>' : "") +
        (it.solution ? '<div class="solx fa-callout" hidden>' + inline(it.solution) + '</div>' : "") +
      '</div>' +
    '</div>';
  }).join("");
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
  return '<div class="fc-deck fb-fa">' +
    '<div class="fa-head fc-head">' +
      '<span class="fa-badge fc-badge">✦ Active Recall · Flashcards</span>' +
      '<div class="fa-head-right">' +
        '<span class="fc-stats" aria-live="polite">Card 1 / ' + rendered.length + ' · Mastered 0 / ' + rendered.length + '</span>' +
        '<button type="button" class="fa-btn" data-act="missed" hidden>Review missed</button>' +
        '<button type="button" class="fa-btn" data-act="shuffle" title="Shuffle deck">Shuffle</button>' +
      '</div>' +
    '</div>' +
    '<div class="fa-meter" aria-hidden="true"><i style="width:0%"></i></div>' +
    '<div class="fc-stage">' +
      '<div class="fc-dots" role="tablist" aria-label="Cards"></div>' +
      '<div class="fc-scene">' +
        '<div class="fc-card" tabindex="0" role="button" aria-pressed="false" title="Click or press Space to flip">' +
          '<div class="fc-card-inner">' +
            '<div class="fc-face fc-face--front">' +
              '<div class="fc-side-lbl"><span class="fc-tag"></span><span>Prompt · Click or Space to flip</span></div>' +
              '<div class="fc-text fc-front-txt">' + rendered[0].front + '</div>' +
            '</div>' +
            '<div class="fc-face fc-face--back">' +
              '<div class="fc-side-lbl"><span class="fc-tag"></span><span>Key Takeaway · Click to flip back</span></div>' +
              '<div class="fc-text fc-back-txt">' + rendered[0].back + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div class="fc-actions">' +
        '<div class="fc-nav">' +
          '<button type="button" class="fc-btn" data-act="prev">◀ Prev</button>' +
          '<button type="button" class="fc-btn primary" data-act="flip">↻ Flip</button>' +
          '<button type="button" class="fc-btn" data-act="next">Next ▶</button>' +
        '</div>' +
        '<div class="fc-rate">' +
          '<button type="button" class="fc-btn again" data-act="again">↻ Still learning</button>' +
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
  const title = inline((!Array.isArray(obj) && obj.title) ? obj.title : "Match Concepts Before Moving On");
  const raw = Array.isArray(obj) ? obj : (obj.pairs || []);
  if (!raw.length) return "";
  const pairs = raw.map((p, idx) => ({ id: idx, left: inline(p.left || ""), right: inline(p.right || "") }));
  const payload = JSON.stringify(pairs).replace(/</g, "\\u003c");
  return '<div class="match-box fb-fa">' +
    '<div class="fa-head match-head">' +
      '<span class="fa-badge match-title">⇄ Concept Match · ' + title + '</span>' +
      '<div class="fa-head-right">' +
        '<span class="match-streak" hidden></span>' +
        '<button type="button" class="fa-btn" data-act="reset">↻ Shuffle</button>' +
      '</div>' +
    '</div>' +
    '<div class="fa-meter" aria-hidden="true"><i style="width:0%"></i></div>' +
    '<div class="match-grid">' +
      '<div class="match-col" data-side="left" aria-label="Terms"></div>' +
      '<div class="match-col" data-side="right" aria-label="Definitions"></div>' +
    '</div>' +
    '<div class="match-foot"><span class="match-score" aria-live="polite">Select a term on the left, then its match on the right.</span></div>' +
    '<script type="application/json" class="match-data">' + payload + '</script>' +
  '</div>';
}

function orderHtml(json) {
  let obj;
  try { obj = JSON.parse(json); } catch (e) { return '<div class="callout warn">Sequence JSON error: ' + esc(e.message) + "</div>"; }
  const title = inline((!Array.isArray(obj) && obj.title) ? obj.title : "Arrange Steps in Order");
  const raw = Array.isArray(obj) ? obj : (obj.steps || obj.items || []);
  if (!raw.length) return "";
  const steps = raw.map((s, idx) => ({ id: idx, text: inline(typeof s === "string" ? s : (s.text || s.step || "")) }));
  const payload = JSON.stringify(steps).replace(/</g, "\\u003c");
  return '<div class="order-box fb-fa">' +
    '<div class="fa-head">' +
      '<span class="fa-badge">⇅ Sequence Challenge · ' + title + '</span>' +
      '<div class="fa-head-right">' +
        '<span class="order-status" aria-live="polite">Put all ' + steps.length + ' steps in order</span>' +
        '<button type="button" class="fa-btn" data-act="shuffle">↻ Shuffle</button>' +
      '</div>' +
    '</div>' +
    '<div class="fa-meter" aria-hidden="true"><i style="width:0%"></i></div>' +
    '<div class="order-list"></div>' +
    '<div class="order-foot">' +
      '<button type="button" class="btn" data-act="check">Check Order</button>' +
      '<span class="order-tip">Tip: Click two items to swap them, or use ↑ / ↓</span>' +
    '</div>' +
    '<script type="application/json" class="order-data">' + payload + '</script>' +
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
  src = src.replace(/```order\s*\n([\s\S]*?)\n```/g, (m, j) => put(orderHtml(j)));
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
      const kill = () => { o.remove(); window.removeEventListener("keydown", onEsc); };
      const onEsc = e => { if (e.key === "Escape") kill(); };
      o.addEventListener("click", kill);
      window.addEventListener("keydown", onEsc);
      document.body.appendChild(o);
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

  // Formative Numerical Check (.chk)
  root.querySelectorAll(".chk").forEach(c => {
    const inp = c.querySelector("input"), fb = c.querySelector(".fb"), stateEl = c.querySelector(".chk-state");
    const a = +c.dataset.a, tol = +c.dataset.tol;
    const triggerShake = () => {
      inp.classList.remove("is-bad");
      void inp.offsetWidth;
      inp.classList.add("is-bad");
    };
    const test = () => {
      const v = parseFloat(String(inp.value).replace(/,/g, "").replace("−", "-"));
      fb.hidden = false;
      if (!isFinite(v)) {
        fb.className = "fb no";
        fb.textContent = "Enter a valid number first.";
        if (stateEl) { stateEl.className = "chk-state"; stateEl.textContent = ""; }
        triggerShake();
        return;
      }
      const ok = Math.abs(v - a) <= Math.max(Math.abs(a) * tol, 1e-9);
      c.classList.toggle("is-solved", ok);
      inp.classList.toggle("is-ok", ok);
      if (!ok) triggerShake(); else inp.classList.remove("is-bad");
      fb.className = "fb " + (ok ? "ok" : "no");
      if (stateEl) {
        stateEl.className = "chk-state " + (ok ? "ok" : "try");
        stateEl.textContent = ok ? "✓ Solved" : "Try again";
      }
      fb.textContent = ok
        ? "✓ Spot on — " + a + " (within ±" + Math.round(tol * 100) + "% tolerance)."
        : (Math.abs(v - a) <= Math.max(Math.abs(a) * 0.15, 1e-6)
          ? "Close, but outside ±" + Math.round(tol * 100) + "%. Check rounding and units."
          : "Not quite yet. Recheck your formula, or open the Hint toggle.");
    };
    const goBtn = c.querySelector(".chk-go") || c.querySelector(".btn:not(.ghost)");
    if (goBtn) goBtn.addEventListener("click", test);
    inp.addEventListener("keydown", e => { if (e.key === "Enter") test(); });
    c.querySelectorAll("[data-k]").forEach(b => b.addEventListener("click", () => {
      const el = c.querySelector("." + b.dataset.k);
      if (!el) return;
      el.hidden = !el.hidden;
      const open = !el.hidden;
      b.classList.toggle("is-open", open);
      b.setAttribute("aria-expanded", String(open));
    }));
  });

  // Formative Quick Quiz (.quiz)
  root.querySelectorAll(".quiz").forEach(q => {
    const score = q.querySelector(".qscore");
    const items = q.querySelectorAll(".qitem");
    const meter = q.querySelector(".fa-meter > i");
    const retryBtn = q.querySelector('[data-act="retry"]');
    const summaryEl = q.querySelector(".qz-summary");

    const syncSummary = () => {
      const done = q.querySelectorAll(".qitem[data-done]").length;
      const ok = q.querySelectorAll('.qitem[data-ok="1"]').length;
      if (meter) meter.style.width = (items.length ? (done / items.length) * 100 : 0) + "%";
      if (retryBtn) retryBtn.hidden = done === 0;
      score.textContent = done === 0
        ? "0 / " + items.length + " answered"
        : "Score " + ok + " / " + done + (done === items.length ? " · Complete" : " answered");
      if (summaryEl) {
        if (done === items.length && items.length > 0) {
          const pct = Math.round((ok / items.length) * 100);
          summaryEl.hidden = false;
          summaryEl.className = "qz-summary " + (pct === 100 ? "perfect" : pct >= 60 ? "good" : "review");
          summaryEl.innerHTML = pct === 100
            ? "<b>✦ 100% Mastered!</b> All " + items.length + " concept checks answered correctly."
            : "<b>" + ok + " / " + items.length + " (" + pct + "%)</b> — Review any highlighted explanations above, or hit <b>Retry</b>.";
        } else {
          summaryEl.hidden = true;
        }
      }
    };

    q.addEventListener("change", e => {
      const it = e.target.closest(".qitem");
      if (!it || it.dataset.done) return;
      const ans = +it.dataset.ans;
      const chosen = +e.target.value;
      const isOk = chosen === ans;
      it.querySelectorAll("label").forEach((l, j) => {
        const inp = l.querySelector("input");
        const mark = l.querySelector(".qopt-mark");
        inp.disabled = true;
        if (j === ans) {
          l.classList.add("right");
          if (mark) mark.textContent = "✓";
        } else if (inp.checked) {
          l.classList.add("wrong");
          if (mark) mark.textContent = "✕";
        }
      });
      it.dataset.done = "1";
      it.dataset.ok = isOk ? "1" : "0";
      it.classList.add(isOk ? "is-right" : "is-wrong");
      const why = it.querySelector(".why");
      if (why) {
        const tag = why.querySelector(".why-tag");
        if (tag) tag.textContent = isOk ? "✓ Correct" : "✕ Review";
        why.hidden = false;
      }
      syncSummary();
    });

    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        items.forEach(it => {
          delete it.dataset.done;
          delete it.dataset.ok;
          it.classList.remove("is-right", "is-wrong");
          it.querySelectorAll("label").forEach(l => {
            l.classList.remove("right", "wrong");
            const inp = l.querySelector("input");
            if (inp) { inp.disabled = false; inp.checked = false; }
            const mark = l.querySelector(".qopt-mark");
            if (mark) mark.textContent = "";
          });
          const why = it.querySelector(".why");
          if (why) why.hidden = true;
        });
        syncSummary();
      });
    }
    syncSummary();
  });

  // Formative Flashcards Deck (.fc-deck) — 3D flip + confidence rating + missed-only filter
  root.querySelectorAll(".fc-deck").forEach(deck => {
    const dataEl = deck.querySelector(".fc-data");
    if (!dataEl) return;
    let baseCards;
    try { baseCards = JSON.parse(dataEl.textContent); } catch (e) { return; }
    let order = baseCards.map((_, i) => i);
    let pos = 0, flipped = false, missedOnly = false;
    const mastered = new Set();
    const againSet = new Set();

    const cardEl = deck.querySelector(".fc-card");
    const frontTxt = deck.querySelector(".fc-front-txt");
    const backTxt = deck.querySelector(".fc-back-txt");
    const tags = deck.querySelectorAll(".fc-tag");
    const statsEl = deck.querySelector(".fc-stats");
    const meter = deck.querySelector(".fa-meter > i");
    const dotsEl = deck.querySelector(".fc-dots");
    const prevBtn = deck.querySelector('[data-act="prev"]');
    const nextBtn = deck.querySelector('[data-act="next"]');
    const masterBtn = deck.querySelector('[data-act="master"]');
    const againBtn = deck.querySelector('[data-act="again"]');
    const missedBtn = deck.querySelector('[data-act="missed"]');
    const shuffleBtn = deck.querySelector('[data-act="shuffle"]');

    const activeIndices = () => missedOnly ? order.filter(i => !mastered.has(i)) : order;

    const sync = () => {
      const list = activeIndices();
      if (!list.length) {
        missedOnly = false;
        order = baseCards.map((_, i) => i);
        pos = 0;
      }
      const view = activeIndices();
      if (pos >= view.length) pos = Math.max(0, view.length - 1);
      const realIdx = view[pos];
      const c = baseCards[realIdx];

      cardEl.classList.toggle("flipped", flipped);
      cardEl.setAttribute("aria-pressed", String(flipped));
      tags.forEach(t => { t.textContent = c.tag; });
      if (frontTxt) frontTxt.innerHTML = c.front;
      if (backTxt) backTxt.innerHTML = c.back;

      statsEl.textContent = "Card " + (pos + 1) + " / " + view.length + " · Mastered " + mastered.size + " / " + baseCards.length;
      if (meter) meter.style.width = (baseCards.length ? (mastered.size / baseCards.length) * 100 : 0) + "%";

      prevBtn.disabled = pos === 0;
      nextBtn.disabled = pos >= view.length - 1;
      const isDone = mastered.has(realIdx);
      const isAgain = againSet.has(realIdx);
      masterBtn.classList.toggle("active", isDone);
      masterBtn.textContent = isDone ? "✓ Mastered" : "✓ Got it";
      if (againBtn) againBtn.classList.toggle("active", isAgain);

      if (missedBtn) {
        const unmastered = baseCards.length - mastered.size;
        missedBtn.hidden = !(unmastered > 0 && mastered.size > 0);
        missedBtn.classList.toggle("active", missedOnly);
        missedBtn.textContent = missedOnly ? "Show all (" + baseCards.length + ")" : "Practice remaining (" + unmastered + ")";
      }

      if (dotsEl) {
        dotsEl.innerHTML = "";
        view.forEach((ci, k) => {
          const d = document.createElement("button");
          d.type = "button";
          d.className = "fc-dot" + (k === pos ? " is-cur" : "") + (mastered.has(ci) ? " is-done" : againSet.has(ci) ? " is-again" : "");
          d.setAttribute("aria-label", "Card " + (k + 1));
          d.title = "Jump to card " + (k + 1);
          d.addEventListener("click", () => { pos = k; flipped = false; sync(); });
          dotsEl.appendChild(d);
        });
      }
    };

    const advance = () => {
      const view = activeIndices();
      if (pos < view.length - 1) pos++;
      flipped = false;
      sync();
    };
    const flip = () => { flipped = !flipped; sync(); };

    cardEl.addEventListener("click", flip);
    cardEl.addEventListener("keydown", e => {
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(); }
      else if (e.key === "ArrowLeft" && pos > 0) { e.preventDefault(); pos--; flipped = false; sync(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); advance(); }
    });
    deck.querySelector('[data-act="flip"]').addEventListener("click", flip);
    prevBtn.addEventListener("click", () => { if (pos > 0) { pos--; flipped = false; sync(); } });
    nextBtn.addEventListener("click", advance);

    masterBtn.addEventListener("click", () => {
      const realIdx = activeIndices()[pos];
      if (mastered.has(realIdx)) mastered.delete(realIdx);
      else {
        mastered.add(realIdx);
        againSet.delete(realIdx);
        const view = activeIndices();
        if (pos < view.length - 1 && !missedOnly) pos++;
      }
      flipped = false;
      sync();
    });
    if (againBtn) {
      againBtn.addEventListener("click", () => {
        const realIdx = activeIndices()[pos];
        mastered.delete(realIdx);
        againSet.add(realIdx);
        advance();
      });
    }
    if (missedBtn) {
      missedBtn.addEventListener("click", () => {
        missedOnly = !missedOnly;
        pos = 0;
        flipped = false;
        sync();
      });
    }
    if (shuffleBtn) {
      shuffleBtn.addEventListener("click", () => {
        for (let i = order.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [order[i], order[j]] = [order[j], order[i]];
        }
        pos = 0;
        flipped = false;
        sync();
      });
    }
    sync();
  });

  // Formative Concept Matching (.match-box) — Numbered pair badges + streak + progress meter
  const PAIR_COLORS = ["#1d5b79", "#2e6b45", "#a9741f", "#6d4c93", "#9a3b1a", "#0e7490"];
  root.querySelectorAll(".match-box").forEach(box => {
    const dataEl = box.querySelector(".match-data");
    if (!dataEl) return;
    let pairs;
    try { pairs = JSON.parse(dataEl.textContent); } catch (e) { return; }
    const leftCol = box.querySelector('[data-side="left"]');
    const rightCol = box.querySelector('[data-side="right"]');
    const scoreEl = box.querySelector(".match-score");
    const meter = box.querySelector(".fa-meter > i");
    const streakEl = box.querySelector(".match-streak");
    let selL = null, selR = null, tries = 0, streak = 0, pairOrder = 0;
    const matched = new Set();

    const shuffle = arr => {
      const a = arr.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };

    const syncMeter = () => {
      if (meter) meter.style.width = (pairs.length ? (matched.size / pairs.length) * 100 : 0) + "%";
      if (streakEl) {
        streakEl.hidden = streak < 2;
        if (streak >= 2) streakEl.textContent = "🔥 " + streak + " streak";
      }
    };

    const renderBoard = () => {
      matched.clear(); selL = null; selR = null; tries = 0; streak = 0; pairOrder = 0;
      leftCol.innerHTML = ""; rightCol.innerHTML = "";
      pairs.forEach(p => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "match-item"; b.dataset.id = String(p.id);
        b.innerHTML = '<span class="match-tag" aria-hidden="true"></span><span class="match-txt">' + p.left + '</span>';
        leftCol.appendChild(b);
      });
      shuffle(pairs).forEach(p => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "match-item"; b.dataset.id = String(p.id);
        b.innerHTML = '<span class="match-tag" aria-hidden="true"></span><span class="match-txt">' + p.right + '</span>';
        rightCol.appendChild(b);
      });
      syncMeter();
      scoreEl.textContent = "Matched 0 / " + pairs.length + " · Click a pair to link concepts.";
    };

    const checkPair = () => {
      if (!selL || !selR) return;
      tries++;
      const lId = selL.dataset.id, rId = selR.dataset.id;
      if (lId === rId) {
        matched.add(lId);
        streak++;
        pairOrder++;
        const col = PAIR_COLORS[(pairOrder - 1) % PAIR_COLORS.length];
        [selL, selR].forEach(el => {
          el.classList.remove("sel");
          el.classList.add("matched");
          el.disabled = true;
          el.style.setProperty("--pair-col", col);
          const tag = el.querySelector(".match-tag");
          if (tag) tag.textContent = String(pairOrder);
        });
        selL = null; selR = null;
        syncMeter();
        scoreEl.textContent = matched.size === pairs.length
          ? "✓ All " + pairs.length + " pairs linked in " + tries + " tries!"
          : "Matched " + matched.size + " / " + pairs.length + " pairs";
      } else {
        streak = 0;
        const a = selL, b = selR;
        a.classList.remove("sel"); b.classList.remove("sel");
        a.classList.add("bad"); b.classList.add("bad");
        selL = null; selR = null;
        setTimeout(() => { a.classList.remove("bad"); b.classList.remove("bad"); }, 450);
        syncMeter();
        scoreEl.textContent = "Not a match — try again (" + matched.size + " / " + pairs.length + " matched)";
      }
    };

    const pickSide = (col, isLeft) => {
      col.addEventListener("click", e => {
        const btn = e.target.closest(".match-item");
        if (!btn || btn.disabled) return;
        const cur = isLeft ? selL : selR;
        if (cur === btn) {
          btn.classList.remove("sel");
          if (isLeft) selL = null; else selR = null;
          return;
        }
        col.querySelectorAll(".match-item").forEach(x => x.classList.remove("sel"));
        btn.classList.add("sel");
        if (isLeft) selL = btn; else selR = btn;
        checkPair();
      });
    };

    pickSide(leftCol, true);
    pickSide(rightCol, false);
    box.querySelector('[data-act="reset"]').addEventListener("click", renderBoard);
    renderBoard();
  });

  // Formative Sequence Ordering (.order-box)
  root.querySelectorAll(".order-box").forEach(box => {
    const dataEl = box.querySelector(".order-data");
    if (!dataEl) return;
    let steps;
    try { steps = JSON.parse(dataEl.textContent); } catch (e) { return; }
    const listEl = box.querySelector(".order-list");
    const statusEl = box.querySelector(".order-status");
    const meter = box.querySelector(".fa-meter > i");
    let items = [];
    let picked = null;
    let checked = false;

    const shuffleNonTrivial = arr => {
      const a = arr.slice();
      for (let t = 0; t < 4; t++) {
        for (let i = a.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [a[i], a[j]] = [a[j], a[i]];
        }
        if (a.some((x, idx) => x.id !== idx) || a.length < 2) break;
      }
      return a;
    };

    const draw = () => {
      listEl.innerHTML = "";
      let correctCount = 0;
      items.forEach((st, idx) => {
        const isRight = checked && st.id === idx;
        if (isRight) correctCount++;
        const row = document.createElement("div");
        row.className = "order-row" + (picked === idx ? " is-picked" : "") + (checked ? (isRight ? " is-right" : " is-wrong") : "");
        row.innerHTML =
          '<button type="button" class="order-main" aria-label="Step position ' + (idx + 1) + '">' +
            '<span class="order-num">' + (idx + 1) + '</span>' +
            '<span class="order-txt">' + st.text + '</span>' +
          '</button>' +
          '<div class="order-ctl">' +
            '<button type="button" class="order-mv" data-mv="-1" aria-label="Move up"' + (idx === 0 ? " disabled" : "") + '>↑</button>' +
            '<button type="button" class="order-mv" data-mv="1" aria-label="Move down"' + (idx === items.length - 1 ? " disabled" : "") + '>↓</button>' +
          '</div>';
        row.querySelector(".order-main").addEventListener("click", () => {
          checked = false;
          if (picked === null) { picked = idx; draw(); }
          else if (picked === idx) { picked = null; draw(); }
          else { [items[picked], items[idx]] = [items[idx], items[picked]]; picked = null; draw(); }
        });
        row.querySelectorAll(".order-mv").forEach(b => {
          b.addEventListener("click", () => {
            checked = false;
            picked = null;
            const d = +b.dataset.mv;
            const ni = idx + d;
            if (ni >= 0 && ni < items.length) {
              [items[idx], items[ni]] = [items[ni], items[idx]];
              draw();
            }
          });
        });
        listEl.appendChild(row);
      });
      if (meter) meter.style.width = (checked && items.length ? (correctCount / items.length) * 100 : 0) + "%";
      if (checked) {
        statusEl.textContent = correctCount === items.length
          ? "✓ Exact sequence (" + items.length + " / " + items.length + ")!"
          : correctCount + " / " + items.length + " in right place";
      } else {
        statusEl.textContent = "Arrange all " + items.length + " steps in order";
      }
    };

    const reset = () => {
      items = shuffleNonTrivial(steps);
      picked = null;
      checked = false;
      draw();
    };
    box.querySelector('[data-act="check"]').addEventListener("click", () => { checked = true; picked = null; draw(); });
    box.querySelector('[data-act="shuffle"]').addEventListener("click", reset);
    reset();
  });
}

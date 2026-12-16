/* ==========================================================================
   Mendel Paper Reader — Pure Static Client-Side Application
   Features: TOC Scrollspy, Contextual Vocab Highlighting & Popover,
   Beginner Guides, Collapsible Chinese Summaries, Persistent Vocab Notebook
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "mendel_paper_reader_vocab_v1";
  const PREFS_KEY = "mendel_paper_reader_prefs_v1";

  const sections = window.PAPER_SECTIONS || [];
  const meta = window.PAPER_META || {};
  const vocabList = window.VOCAB_DATA || [];

  // Build fast lookup maps:
  // formLookup: lowercase word -> vocab entry
  // idLookup: vocab id -> vocab entry
  const formLookup = new Map();
  const idLookup = new Map();
  const allForms = [];

  for (const entry of vocabList) {
    idLookup.set(entry.id, entry);
    for (const f of entry.forms) {
      const fl = f.toLowerCase();
      if (!formLookup.has(fl)) {
        formLookup.set(fl, entry);
        allForms.push(fl);
      }
    }
  }

  // Sort longer forms first so hyphenated compounds (e.g. self-fertilisation) match before shorter substrings
  allForms.sort((a, b) => b.length - a.length);
  const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const vocabRegex = new RegExp(
    "(?<![A-Za-z-])(" + allForms.map(escapeRegExp).join("|") + ")(?![A-Za-z-])",
    "gi"
  );

  // State
  let savedVocab = loadSavedVocab(); // Array of { id, surfaceWord, paraId, sectionId, sectionTitleZh, savedAt, mastered }
  let prefs = loadPrefs(); // { fontSize: 17, highlightsOn: true }
  let activeFilter = "all";
  let searchQuery = "";
  let allZhExpanded = false;
  let activeTermEl = null;
  let activePopoverVocabId = null;

  // DOM refs
  const tocNav = document.getElementById("tocNav");
  const tocStats = document.getElementById("tocStats");
  const heroTitleEn = document.getElementById("heroTitleEn");
  const heroTitleZh = document.getElementById("heroTitleZh");
  const heroMeta = document.getElementById("heroMeta");
  const paperContent = document.getElementById("paperContent");
  const progressBar = document.getElementById("progressBar");

  const vocabListEl = document.getElementById("vocabList");
  const vocabCountEl = document.getElementById("vocabCount");
  const mobileVocabCountEl = document.getElementById("mobileVocabCount");
  const vocabSearchEl = document.getElementById("vocabSearch");

  const popover = document.getElementById("vocabPopover");
  const popWord = document.getElementById("popWord");
  const popLemma = document.getElementById("popLemma");
  const popIpa = document.getElementById("popIpa");
  const popPos = document.getElementById("popPos");
  const popTag = document.getElementById("popTag");
  const popMeaning = document.getElementById("popMeaning");
  const popContext = document.getElementById("popContext");
  const popStatus = document.getElementById("popStatus");
  const popMasterBtn = document.getElementById("popMasterBtn");
  const popClose = document.getElementById("popClose");

  const toastEl = document.getElementById("toast");

  const tocSidebar = document.getElementById("tocSidebar");
  const vocabSidebar = document.getElementById("vocabSidebar");
  const drawerBackdrop = document.getElementById("drawerBackdrop");

  // ==================== Persistence ====================
  function loadSavedVocab() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persistSavedVocab() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedVocab));
    } catch {
      // Ignore quota/storage errors in private browsing
    }
  }

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(PREFS_KEY);
      if (!raw) return { fontSize: 17, highlightsOn: true };
      const parsed = JSON.parse(raw);
      return {
        fontSize: Math.min(22, Math.max(14, Number(parsed.fontSize) || 17)),
        highlightsOn: parsed.highlightsOn !== false,
      };
    } catch {
      return { fontSize: 17, highlightsOn: true };
    }
  }

  function persistPrefs() {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore
    }
  }

  // ==================== Helpers ====================
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  function isCollected(vocabId) {
    return savedVocab.some((item) => item.id === vocabId);
  }

  function getSavedItem(vocabId) {
    return savedVocab.find((item) => item.id === vocabId);
  }

  // Highlight vocabulary words within a paragraph string
  function highlightParagraphHtml(text, paraId, sectionId) {
    const collectedSet = new Set(savedVocab.map((v) => v.id));
    let result = "";
    let lastIndex = 0;
    vocabRegex.lastIndex = 0;

    let match;
    while ((match = vocabRegex.exec(text)) !== null) {
      const word = match[0];
      const lower = word.toLowerCase();
      const entry = formLookup.get(lower);

      // Respect paragraph-scoped overrides (e.g., standard/wings/style/lens/race/mean)
      if (!entry || (entry.onlyInParas && !entry.onlyInParas.includes(paraId))) {
        continue;
      }

      result += escapeHtml(text.slice(lastIndex, match.index));
      const collectedClass = collectedSet.has(entry.id) ? " is-collected" : "";
      result += `<span class="vocab-term${collectedClass}" tabindex="0" role="button" data-vocab-id="${entry.id}" data-para-id="${paraId}" data-section-id="${sectionId}" data-surface="${escapeHtml(word)}">${escapeHtml(word)}</span>`;
      lastIndex = match.index + word.length;
    }

    result += escapeHtml(text.slice(lastIndex));
    return result;
  }

  // ==================== Render Hero & TOC ====================
  function renderHero() {
    heroTitleEn.textContent = meta.titleEn || "Experiments on Plant Hybrids";
    heroTitleZh.textContent = meta.titleZh || "《植物杂交实验》";
    heroMeta.innerHTML = [
      `<span>✍️ 原著：${escapeHtml(meta.originalAuthor || "")}</span>`,
      `<span>🌐 英译：${escapeHtml(meta.translators || "")}</span>`,
      `<span>📚 出处：${escapeHtml(meta.journal || "")}</span>`,
    ].join("");
  }

  function renderToc() {
    tocNav.innerHTML = sections
      .map(
        (sec, idx) => `
      <a class="toc-item${idx === 0 ? " active" : ""}" href="#${sec.id}" data-sec-id="${sec.id}">
        <span class="toc-num">${escapeHtml(sec.num)}</span>
        <div class="toc-labels">
          <div class="toc-zh">${escapeHtml(sec.titleZh)}</div>
          <div class="toc-en">${escapeHtml(sec.titleEn)}</div>
        </div>
      </a>`
      )
      .join("");

    updateTocStats();
  }

  function updateTocStats() {
    const masteredCount = savedVocab.filter((v) => v.mastered).length;
    tocStats.innerHTML = `
      <span>共 ${sections.length} 节 · ${vocabList.length} 词汇</span>
      <span>已掌握 ${masteredCount}/${savedVocab.length}</span>
    `;
  }

  // ==================== Render Full Paper ====================
  function renderPaper() {
    const htmlParts = [];

    for (const sec of sections) {
      const blocksHtml = sec.blocks
        .map((blk) => {
          if (blk.type === "p") {
            const enrichedText = highlightParagraphHtml(blk.text, blk.id, sec.id);
            const footnoteHtml = blk.footnote
              ? `<div class="footnote-box"><span class="footnote-badge">原著脚注 ${blk.footnote.num}</span>${escapeHtml(blk.footnote.text)}</div>`
              : "";
            return `
              <div class="para-block" id="${blk.id}">
                <p class="para-en">${enrichedText}</p>
                ${footnoteHtml}
                <div class="zh-toggle-row">
                  <button class="zh-toggle-btn" type="button" aria-expanded="false" data-target="zh-${blk.id}">
                    📖 看中文大意
                  </button>
                </div>
                <div class="zh-summary" id="zh-${blk.id}">${escapeHtml(blk.zh || "")}</div>
              </div>`;
          }

          if (blk.type === "table") {
            const headHtml = blk.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("");
            const rowsHtml = blk.rows
              .map(
                (row) =>
                  `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`
              )
              .join("");
            return `
              <div class="table-card" id="${blk.id}">
                <div class="table-caption">📊 ${escapeHtml(blk.caption)}</div>
                <div class="table-scroll">
                  <table class="paper-table">
                    <thead><tr>${headHtml}</tr></thead>
                    <tbody>${rowsHtml}</tbody>
                  </table>
                </div>
              </div>`;
          }

          if (blk.type === "formula") {
            return `<div class="formula-card" id="${blk.id}">${escapeHtml(blk.text)}</div>`;
          }

          return "";
        })
        .join("");

      htmlParts.push(`
        <article class="paper-section" id="${sec.id}">
          <header class="section-header">
            <span class="section-num-pill">Section ${escapeHtml(sec.num)}</span>
            <h2 class="section-title-en">${escapeHtml(sec.titleEn)}</h2>
            <p class="section-title-zh">${escapeHtml(sec.titleZh)}</p>
          </header>
          <div class="guide-box">${escapeHtml(sec.guideZh || "")}</div>
          <div class="section-body">${blocksHtml}</div>
        </article>
      `);
    }

    paperContent.innerHTML = htmlParts.join("");
  }

  // ==================== Popover Positioning & Logic ====================
  function openVocabPopover(termEl) {
    const vocabId = termEl.dataset.vocabId;
    const paraId = termEl.dataset.paraId;
    const sectionId = termEl.dataset.sectionId;
    const surfaceWord = termEl.dataset.surface || termEl.textContent;
    const entry = idLookup.get(vocabId);
    if (!entry) return;

    if (activeTermEl) activeTermEl.classList.remove("is-active");
    activeTermEl = termEl;
    activeTermEl.classList.add("is-active");
    activePopoverVocabId = vocabId;

    // Auto-record into Vocabulary Notebook
    const sec = sections.find((s) => s.id === sectionId);
    const sectionTitleZh = sec ? `${sec.num} ${sec.titleZh}` : "";
    const existed = isCollected(vocabId);

    if (!existed) {
      savedVocab.unshift({
        id: vocabId,
        surfaceWord,
        paraId,
        sectionId,
        sectionTitleZh,
        savedAt: Date.now(),
        mastered: false,
      });
      persistSavedVocab();
      markTermCollectedInDom(vocabId, true);
      renderVocabNotebook();
      updateTocStats();
      popStatus.textContent = "✓ 已自动收录至生词本";
    } else {
      const existing = getSavedItem(vocabId);
      popStatus.textContent = existing.mastered ? "🌟 已标记为掌握" : "✓ 已在生词本中";
    }

    const saved = getSavedItem(vocabId);
    popMasterBtn.textContent = saved && saved.mastered ? "取消已掌握" : "标为已掌握";

    // Fill popover content
    popWord.textContent = surfaceWord;
    popLemma.textContent =
      surfaceWord.toLowerCase() !== entry.word.toLowerCase() ? `原型：${entry.word}` : "";
    popIpa.textContent = entry.ipa;
    popPos.textContent = entry.pos;
    popTag.textContent = entry.tag;
    popMeaning.textContent = entry.meaning;
    popContext.textContent = entry.context;

    // Show off-screen first to measure exact dimensions
    popover.classList.add("open");
    popover.setAttribute("aria-hidden", "false");

    positionPopover(termEl);
  }

  function positionPopover(targetEl) {
    const rect = targetEl.getBoundingClientRect();
    const popW = popover.offsetWidth || 340;
    const popH = popover.offsetHeight || 240;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 10;

    // Prefer right/below or above without clipping viewport or overlapping sidebars on desktop
    const minLeft = vw > 1180 ? (tocSidebar.getBoundingClientRect().right + 12) : 12;
    const maxLeft = vw > 1180 ? (vocabSidebar.getBoundingClientRect().left - popW - 12) : (vw - popW - 12);
    let left = rect.left + rect.width / 2 - popW / 2;
    left = Math.max(minLeft, Math.min(Math.max(minLeft, maxLeft), left));

    let top = rect.bottom + gap;
    if (top + popH > vh - 12) {
      // Try above
      const aboveTop = rect.top - popH - gap;
      if (aboveTop >= 68) {
        top = aboveTop;
      } else {
        top = Math.max(68, vh - popH - 12);
      }
    }

    popover.style.left = `${Math.round(left)}px`;
    popover.style.top = `${Math.round(top)}px`;
  }

  function closeVocabPopover() {
    popover.classList.remove("open");
    popover.setAttribute("aria-hidden", "true");
    if (activeTermEl) {
      activeTermEl.classList.remove("is-active");
      activeTermEl = null;
    }
    activePopoverVocabId = null;
  }

  function markTermCollectedInDom(vocabId, collected) {
    document
      .querySelectorAll(`.vocab-term[data-vocab-id="${vocabId}"]`)
      .forEach((el) => el.classList.toggle("is-collected", collected));
  }

  // ==================== Vocabulary Notebook ====================
  function renderVocabNotebook() {
    vocabCountEl.textContent = String(savedVocab.length);
    mobileVocabCountEl.textContent = String(savedVocab.length);

    const q = searchQuery.trim().toLowerCase();
    const filtered = savedVocab.filter((item) => {
      if (activeFilter === "learning" && item.mastered) return false;
      if (activeFilter === "mastered" && !item.mastered) return false;
      if (!q) return true;
      const entry = idLookup.get(item.id);
      if (!entry) return false;
      return (
        entry.word.toLowerCase().includes(q) ||
        item.surfaceWord.toLowerCase().includes(q) ||
        entry.meaning.toLowerCase().includes(q) ||
        entry.context.toLowerCase().includes(q)
      );
    });

    if (savedVocab.length === 0) {
      vocabListEl.innerHTML = `
        <div class="vocab-empty">
          <div class="vocab-empty-icon">✨</div>
          <div>点击正文里<span class="sample-hl">淡黄色高亮</span>的生词，音标和语境中文释义就会自动收录到这里！</div>
        </div>`;
      return;
    }

    if (filtered.length === 0) {
      vocabListEl.innerHTML = `
        <div class="vocab-empty">
          <div>没有匹配当前筛选条件的生词。</div>
        </div>`;
      return;
    }

    vocabListEl.innerHTML = filtered
      .map((item) => {
        const entry = idLookup.get(item.id);
        if (!entry) return "";
        return `
          <div class="vocab-card${item.mastered ? " mastered" : ""}" data-vocab-id="${item.id}">
            <div class="vc-top">
              <div>
                <span class="vc-word">${escapeHtml(entry.word)}</span>
                <span class="vc-ipa">${escapeHtml(entry.ipa)}</span>
              </div>
              <span class="vc-tag">${escapeHtml(entry.tag)}</span>
            </div>
            <div class="vc-meaning">${escapeHtml(entry.meaning)}</div>
            <div class="vc-context">${escapeHtml(entry.context)}</div>
            <div class="vc-footer">
              <button class="vc-jump" type="button" data-para-id="${item.paraId}" title="跳回原文出现位置">
                ↗ ${escapeHtml(item.sectionTitleZh || "定位原文")}
              </button>
              <div class="vc-btns">
                <button class="vc-mini-btn${item.mastered ? " is-done" : ""}" type="button" data-action="toggle-master" data-id="${item.id}">
                  ${item.mastered ? "✓ 已掌握" : "掌握"}
                </button>
                <button class="vc-mini-btn" type="button" data-action="remove" data-id="${item.id}" title="从生词本移除">
                  ✕
                </button>
              </div>
            </div>
          </div>`;
      })
      .join("");
  }

  function toggleMaster(vocabId) {
    const item = getSavedItem(vocabId);
    if (!item) return;
    item.mastered = !item.mastered;
    persistSavedVocab();
    renderVocabNotebook();
    updateTocStats();
    if (activePopoverVocabId === vocabId) {
      popStatus.textContent = item.mastered ? "🌟 已标记为掌握" : "✓ 已在生词本中";
      popMasterBtn.textContent = item.mastered ? "取消已掌握" : "标为已掌握";
    }
  }

  function removeSavedVocab(vocabId) {
    savedVocab = savedVocab.filter((v) => v.id !== vocabId);
    persistSavedVocab();
    markTermCollectedInDom(vocabId, false);
    renderVocabNotebook();
    updateTocStats();
    if (activePopoverVocabId === vocabId) {
      closeVocabPopover();
    }
    showToast("已从生词本移除");
  }

  function exportVocabMarkdown() {
    if (savedVocab.length === 0) {
      showToast("生词本还是空的，先去正文点几个生词吧！");
      return;
    }

    const lines = [
      "# 孟德尔《植物杂交实验》个人生词本",
      "",
      `导出时间：${new Date().toLocaleString("zh-CN")} · 共收录 ${savedVocab.length} 词`,
      "",
      "| 单词 | 音标 | 类别 | 核心释义 | 论文语境解读 | 状态 |",
      "| --- | --- | --- | --- | --- | --- |",
    ];

    for (const item of savedVocab) {
      const entry = idLookup.get(item.id);
      if (!entry) continue;
      const esc = (s) => String(s).replace(/\|/g, "\\|");
      lines.push(
        `| **${esc(entry.word)}** | ${esc(entry.ipa)} | ${esc(entry.tag)} | ${esc(entry.meaning)} | ${esc(entry.context)} | ${item.mastered ? "已掌握" : "学习中"} |`
      );
    }

    const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mendel-paper-vocabulary.md";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("已导出 Markdown 生词本笔记！");
  }

  // ==================== Preferences & UI Controls ====================
  function applyPrefs() {
    document.documentElement.style.setProperty("--reader-font-size", `${prefs.fontSize}px`);
    document.body.classList.toggle("highlights-off", !prefs.highlightsOn);
    const hlBtn = document.getElementById("btnToggleHighlight");
    hlBtn.classList.toggle("active", prefs.highlightsOn);
  }

  function closeMobileDrawers() {
    tocSidebar.classList.remove("drawer-open");
    vocabSidebar.classList.remove("drawer-open");
    drawerBackdrop.classList.remove("open");
  }

  // ==================== Scrollspy & Progress ====================
  function initScrollTracking() {
    const secEls = sections
      .map((s) => document.getElementById(s.id))
      .filter(Boolean);

    function updateProgressAndActive() {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      progressBar.style.width = `${pct.toFixed(1)}%`;

      // Determine active section
      let currentId = sections[0]?.id;
      const threshold = 130;
      for (const el of secEls) {
        if (el.getBoundingClientRect().top <= threshold) {
          currentId = el.id;
        } else {
          break;
        }
      }

      document.querySelectorAll(".toc-item").forEach((link) => {
        link.classList.toggle("active", link.dataset.secId === currentId);
      });
    }

    let ticking = false;
    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          requestAnimationFrame(() => {
            updateProgressAndActive();
            if (activeTermEl && popover.classList.contains("open")) {
              positionPopover(activeTermEl);
            }
            ticking = false;
          });
          ticking = true;
        }
      },
      { passive: true }
    );

    window.addEventListener("resize", () => {
      if (activeTermEl && popover.classList.contains("open")) {
        positionPopover(activeTermEl);
      }
    });

    updateProgressAndActive();
  }

  // ==================== Event Bindings ====================
  function bindEvents() {
    // Delegate clicks inside paper content (vocab terms + Chinese summary toggles)
    paperContent.addEventListener("click", (e) => {
      const termEl = e.target.closest(".vocab-term");
      if (termEl) {
        e.stopPropagation();
        openVocabPopover(termEl);
        return;
      }

      const zhBtn = e.target.closest(".zh-toggle-btn");
      if (zhBtn) {
        const targetId = zhBtn.dataset.target;
        const box = document.getElementById(targetId);
        if (!box) return;
        const isOpen = box.classList.toggle("open");
        zhBtn.setAttribute("aria-expanded", String(isOpen));
        zhBtn.textContent = isOpen ? "🔼 收起中文大意" : "📖 看中文大意";
      }
    });

    // Keyboard accessibility for vocab terms
    paperContent.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        const termEl = e.target.closest(".vocab-term");
        if (termEl) {
          e.preventDefault();
          openVocabPopover(termEl);
        }
      }
    });

    // Popover close & master button
    popClose.addEventListener("click", closeVocabPopover);
    popMasterBtn.addEventListener("click", () => {
      if (activePopoverVocabId) toggleMaster(activePopoverVocabId);
    });

    document.addEventListener("click", (e) => {
      if (
        popover.classList.contains("open") &&
        !popover.contains(e.target) &&
        !e.target.closest(".vocab-term")
      ) {
        closeVocabPopover();
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeVocabPopover();
        closeMobileDrawers();
      }
    });

    // Font size controls
    document.getElementById("btnFontDec").addEventListener("click", () => {
      prefs.fontSize = Math.max(14, prefs.fontSize - 1);
      applyPrefs();
      persistPrefs();
    });

    document.getElementById("btnFontReset").addEventListener("click", () => {
      prefs.fontSize = 17;
      applyPrefs();
      persistPrefs();
    });

    document.getElementById("btnFontInc").addEventListener("click", () => {
      prefs.fontSize = Math.min(22, prefs.fontSize + 1);
      applyPrefs();
      persistPrefs();
    });

    // Highlight toggle
    document.getElementById("btnToggleHighlight").addEventListener("click", () => {
      prefs.highlightsOn = !prefs.highlightsOn;
      applyPrefs();
      persistPrefs();
      showToast(prefs.highlightsOn ? "已开启生词淡黄色高亮" : "已隐藏高亮（点击生词仍可查词）");
    });

    // Expand / Collapse all Chinese summaries
    const btnAllZh = document.getElementById("btnToggleAllZh");
    btnAllZh.addEventListener("click", () => {
      allZhExpanded = !allZhExpanded;
      document.querySelectorAll(".zh-summary").forEach((el) => {
        el.classList.toggle("open", allZhExpanded);
      });
      document.querySelectorAll(".zh-toggle-btn").forEach((btn) => {
        btn.setAttribute("aria-expanded", String(allZhExpanded));
        btn.textContent = allZhExpanded ? "🔼 收起中文大意" : "📖 看中文大意";
      });
      btnAllZh.classList.toggle("active", allZhExpanded);
      btnAllZh.textContent = allZhExpanded ? "🔼 收起全部大意" : "📖 展开全部大意";
    });

    // TOC click closes mobile drawer
    tocNav.addEventListener("click", (e) => {
      if (e.target.closest(".toc-item")) {
        closeMobileDrawers();
      }
    });

    // Vocab notebook search, tabs, and item actions
    vocabSearchEl.addEventListener("input", (e) => {
      searchQuery = e.target.value;
      renderVocabNotebook();
    });

    document.querySelectorAll(".vtab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".vtab").forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        activeFilter = tab.dataset.filter;
        renderVocabNotebook();
      });
    });

    vocabListEl.addEventListener("click", (e) => {
      const jumpBtn = e.target.closest(".vc-jump");
      if (jumpBtn) {
        const paraId = jumpBtn.dataset.paraId;
        const target = document.getElementById(paraId);
        if (target) {
          closeMobileDrawers();
          target.scrollIntoView({ behavior: "smooth", block: "center" });
          target.classList.remove("flash-focus");
          void target.offsetWidth;
          target.classList.add("flash-focus");
        }
        return;
      }

      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;
      if (action === "toggle-master") toggleMaster(id);
      if (action === "remove") removeSavedVocab(id);
    });

    document.getElementById("btnExportVocab").addEventListener("click", exportVocabMarkdown);

    document.getElementById("btnClearVocab").addEventListener("click", () => {
      if (savedVocab.length === 0) return;
      if (!window.confirm("确定要清空生词本里的所有记录吗？")) return;
      for (const item of savedVocab) {
        markTermCollectedInDom(item.id, false);
      }
      savedVocab = [];
      persistSavedVocab();
      renderVocabNotebook();
      updateTocStats();
      closeVocabPopover();
      showToast("已清空生词本");
    });

    // Mobile drawer toggles
    document.getElementById("btnToggleToc").addEventListener("click", () => {
      closeMobileDrawers();
      tocSidebar.classList.add("drawer-open");
      drawerBackdrop.classList.add("open");
    });

    document.getElementById("btnToggleVocab").addEventListener("click", () => {
      closeMobileDrawers();
      vocabSidebar.classList.add("drawer-open");
      drawerBackdrop.classList.add("open");
    });

    document.getElementById("btnCloseToc").addEventListener("click", closeMobileDrawers);
    document.getElementById("btnCloseVocab").addEventListener("click", closeMobileDrawers);
    drawerBackdrop.addEventListener("click", closeMobileDrawers);
  }

  // ==================== Boot ====================
  applyPrefs();
  renderHero();
  renderToc();
  renderPaper();
  renderVocabNotebook();
  bindEvents();
  initScrollTracking();
})();

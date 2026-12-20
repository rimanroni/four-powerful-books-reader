/* ==========================================================================
   4 Most Powerful Books — Bilingual Local Reader Engine
   Works 100% locally via file:// protocol with localStorage persistence
   ========================================================================== */

(function () {
  "use strict";

  const STORAGE_KEY = "four_powerful_books_reader_v1";

  const defaultState = {
    theme: "paper",
    lang: "both",
    font: "md",
    readChapters: {},     // { "book1:intro": true }
    bookmarks: {},        // { "book1:intro": true }
    checklistDone: {},    // { "book1:intro:0": true }
    notes: {},            // { "book1:intro": "..." }
    lastLocation: { view: "home" },
    openBooks: { book1: true, book2: false, book3: false, book4: false, synthesis: false },
    navFilter: "all"
  };

  let state = loadState();
  let currentView = { view: "home" }; // { view: 'home' | 'book' | 'chapter' | 'glossary', bookId?, chapterId? }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaultState));
      const parsed = JSON.parse(raw);
      return Object.assign(JSON.parse(JSON.stringify(defaultState)), parsed);
    } catch (e) {
      return JSON.parse(JSON.stringify(defaultState));
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Ignore storage quota errors in restricted browsing modes
    }
  }

  function getAllBooks() {
    const books = Array.isArray(window.BOOKS_CATALOG) ? [...window.BOOKS_CATALOG] : [];
    if (window.MASTER_SYNTHESIS && window.MASTER_SYNTHESIS.book) {
      books.push(window.MASTER_SYNTHESIS.book);
    }
    return books;
  }

  function getFlatChapters() {
    const list = [];
    for (const book of getAllBooks()) {
      for (const ch of book.chapters || []) {
        list.push({ book, chapter: ch, key: `${book.id}:${ch.id}` });
      }
    }
    return list;
  }

  function escapeHtml(str) {
    if (str == null) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove("show"), 2400);
  }

  /* ---- Preference Application ---- */
  function applyPreferences() {
    document.documentElement.setAttribute("data-theme", state.theme);
    document.documentElement.setAttribute("data-lang", state.lang);
    document.documentElement.setAttribute("data-font", state.font);

    document.querySelectorAll("[data-set-theme]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.setTheme === state.theme);
    });
    document.querySelectorAll("[data-set-lang]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.setLang === state.lang);
    });
    document.querySelectorAll("[data-set-font]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.setFont === state.font);
    });
    document.querySelectorAll("[data-nav-filter]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.navFilter === state.navFilter);
    });
  }

  /* ---- Progress Stats ---- */
  function computeProgress() {
    const all = getFlatChapters();
    const total = all.length;
    const completed = all.filter((item) => state.readChapters[item.key]).length;
    const pct = total ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pct };
  }

  function computeBookProgress(book) {
    const total = (book.chapters || []).length;
    const completed = (book.chapters || []).filter((ch) => state.readChapters[`${book.id}:${ch.id}`]).length;
    const pct = total ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pct };
  }

  function updateProgressUI() {
    const { total, completed, pct } = computeProgress();
    const pctEl = document.getElementById("overallProgressPct");
    const fillEl = document.getElementById("overallProgressFill");
    const metaEl = document.getElementById("overallProgressMeta");
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (fillEl) fillEl.style.width = `${pct}%`;
    if (metaEl) metaEl.textContent = `${completed} / ${total} chapters completed`;
  }

  /* ---- Sidebar Rendering ---- */
  function renderSidebar() {
    const nav = document.getElementById("sidebarNav");
    if (!nav) return;

    const books = getAllBooks();
    let html = "";

    for (const book of books) {
      const chapters = (book.chapters || []).filter((ch) => {
        const key = `${book.id}:${ch.id}`;
        if (state.navFilter === "bookmarked") return !!state.bookmarks[key];
        if (state.navFilter === "unread") return !state.readChapters[key];
        return true;
      });

      if (state.navFilter !== "all" && chapters.length === 0) continue;

      const isOpen = !!state.openBooks[book.id] || state.navFilter !== "all";
      const bp = computeBookProgress(book);

      html += `
        <div class="nav-book-group ${isOpen ? "open" : ""}" data-book-group="${escapeHtml(book.id)}">
          <button class="nav-book-toggle" data-toggle-book="${escapeHtml(book.id)}">
            <span class="nav-book-dot" style="background:${escapeHtml(book.accentColor)}"></span>
            <span class="nav-book-info">
              <div class="nav-book-name">${escapeHtml(book.shortTitleEn || book.titleEn)}</div>
              <div class="nav-book-bn">${escapeHtml(book.shortTitleBn || book.titleBn)} · ${bp.completed}/${bp.total}</div>
            </span>
            <span class="nav-book-caret">▸</span>
          </button>
          <div class="nav-chapter-list">
      `;

      for (const ch of chapters) {
        const key = `${book.id}:${ch.id}`;
        const isRead = !!state.readChapters[key];
        const isStarred = !!state.bookmarks[key];
        const isActive =
          currentView.view === "chapter" &&
          currentView.bookId === book.id &&
          currentView.chapterId === ch.id;

        html += `
          <button class="nav-ch-btn ${isActive ? "active" : ""} ${isRead ? "read" : ""}"
                  data-open-chapter="${escapeHtml(book.id)}::${escapeHtml(ch.id)}">
            <span class="nav-ch-status">${isRead ? "✓" : "•"}</span>
            <span class="nav-ch-titles">
              <div class="nav-ch-en">${escapeHtml(ch.code)}: ${escapeHtml(ch.titleEn)}</div>
              <div class="nav-ch-bn">${escapeHtml(ch.titleBn)}</div>
            </span>
            ${isStarred ? '<span class="nav-ch-star" title="Bookmarked">★</span>' : ""}
          </button>
        `;
      }

      html += `</div></div>`;
    }

    // Glossary shortcut at bottom of nav
    if (window.MASTER_SYNTHESIS && Array.isArray(window.MASTER_SYNTHESIS.glossary)) {
      const isGlossary = currentView.view === "glossary";
      html += `
        <div class="nav-book-group">
          <button class="nav-ch-btn ${isGlossary ? "active" : ""}" data-open-glossary="true" style="padding-left:10px;margin-top:8px;">
            <span class="nav-ch-status">◈</span>
            <span class="nav-ch-titles">
              <div class="nav-ch-en">Master Bilingual Glossary</div>
              <div class="nav-ch-bn">মনস্তাত্ত্বিক পরিভাষা কোষ (${window.MASTER_SYNTHESIS.glossary.length})</div>
            </span>
          </button>
        </div>
      `;
    }

    if (!html) {
      html = `<div class="search-empty">No chapters match this filter yet.</div>`;
    }

    nav.innerHTML = html;
    updateProgressUI();
  }

  /* ---- View Renderers ---- */
  function navigate(target, skipScrollTop) {
    currentView = target;
    state.lastLocation = target;
    if (target.bookId) {
      state.openBooks[target.bookId] = true;
    }
    saveState();

    const root = document.getElementById("viewRoot");
    if (!root) return;

    root.classList.toggle("reading-mode", target.view === "chapter");

    if (target.view === "home") {
      renderHome(root);
    } else if (target.view === "book") {
      renderBookOverview(root, target.bookId);
    } else if (target.view === "chapter") {
      renderChapter(root, target.bookId, target.chapterId);
    } else if (target.view === "glossary") {
      renderGlossary(root);
    }

    renderSidebar();
    closeMobileSidebar();

    if (!skipScrollTop) {
      const scroller = document.getElementById("readerScroll");
      if (scroller) scroller.scrollTop = 0;
      const bar = document.getElementById("scrollProgressBar");
      if (bar) bar.style.width = "0%";
    }
  }

  function renderHome(root) {
    const coreBooks = Array.isArray(window.BOOKS_CATALOG) ? window.BOOKS_CATALOG : [];
    const totalChapters = getFlatChapters().length;
    const prog = computeProgress();

    const canResume =
      state.lastLocation &&
      state.lastLocation.view === "chapter" &&
      findChapter(state.lastLocation.bookId, state.lastLocation.chapterId);

    const firstBook = coreBooks[0];
    const startTarget = firstBook && firstBook.chapters[0]
      ? `${firstBook.id}::${firstBook.chapters[0].id}`
      : "";

    let html = `
      <section class="hero-banner">
        <div class="hero-eyebrow">Complete Local Study Edition · ${totalChapters} Chapters · English &amp; বাংলা</div>
        <h1 class="hero-title-en">4 Most Powerful Books — Complete Bilingual Master Guide</h1>
        <h2 class="hero-title-bn">সবচেয়ে শক্তিশালী ৪টি বই — ইংরেজি ও বাংলায় অধ্যায়ভিত্তিক পূর্ণাঙ্গ পাঠ্যসহায়িকা</h2>

        <div class="hero-desc-grid">
          <p class="hero-desc col-en">
            Read all four foundational psychology, persuasion, human nature, and mental freedom books side-by-side in <strong>English and Bengali</strong>. Every single chapter, law, historical case study, forensic profile, persuasion framework, and philosophical dialogue is broken down in deep, structured detail with action checklists, bookmarks, search, and offline personal notes.
          </p>
          <p class="hero-desc col-bn bn-body">
            মানব মনস্তত্ত্ব, প্রভাব বিস্তার, মানুষের প্রকৃতি এবং মানসিক স্বাধীনতার এই চারটি বিখ্যাত বই এখন একসাথে <strong>ইংরেজি ও বাংলায়</strong> পাশাপাশি পড়ুন। প্রতিটি অধ্যায়, সূত্র (Law), ঐতিহাসিক ও বাস্তব কেস স্টাডি, যোগাযোগের কৌশল এবং দার্শনিক সংলাপ বিস্তারিতভাবে সাজানো হয়েছে—যাতে কোনো মূল ধারণা বাদ না পড়ে। সম্পূর্ণ অফলাইনে স্থানীয় ব্রাউজারে পড়ার জন্য তৈরি।
          </p>
        </div>

        <div class="hero-actions">
          ${
            canResume
              ? `<button class="primary-btn" data-open-chapter="${escapeHtml(state.lastLocation.bookId)}::${escapeHtml(state.lastLocation.chapterId)}">▶ Continue Reading / পড়া চালিয়ে যান</button>`
              : `<button class="primary-btn" data-open-chapter="${escapeHtml(startTarget)}">▶ Start Book 1 / পড়া শুরু করুন</button>`
          }
          <button class="secondary-btn" data-open-book="synthesis">✦ 4-Book Master Synthesis</button>
          <button class="secondary-btn" data-open-glossary="true">◈ Bilingual Glossary</button>
          <span style="margin-left:auto;font-size:0.82rem;color:var(--text-muted);font-weight:600;">
            Overall: ${prog.completed}/${prog.total} chapters (${prog.pct}%)
          </span>
        </div>

        <div class="copyright-note">
          <strong>Editorial &amp; Copyright Note / কপিরাইট ও পাঠ্য নোট:</strong>
          Because these four published books are protected by copyright, this local HTML reader does not reproduce the publishers' verbatim word-for-word text. Instead, it provides an exhaustive, original <strong>A-to-Z chapter-by-chapter study guide, concept breakdown, case analysis, and practical handbook</strong> in English and Bengali so you can master every core idea and apply it in real life. Consider supporting the authors by purchasing the official full editions.
        </div>
      </section>

      <section class="books-grid">
    `;

    for (const book of coreBooks) {
      const bp = computeBookProgress(book);
      const firstCh = book.chapters[0];
      html += `
        <article class="book-card">
          <div class="book-card-accent" style="background:${escapeHtml(book.accentColor)}"></div>
          <div class="book-card-top">
            <span class="book-pill">Book ${book.number} · ${escapeHtml(book.pillarEn)}</span>
            <span class="book-ch-count">${book.chapters.length} Chapters</span>
          </div>
          <h3 class="book-card-title-en">${escapeHtml(book.titleEn)}</h3>
          <div class="book-card-title-bn">${escapeHtml(book.titleBn)}</div>
          <div class="book-card-author">By ${escapeHtml(book.author)} (${escapeHtml(book.year)})</div>

          <p class="book-card-desc col-en">${escapeHtml(book.overviewEn)}</p>
          <p class="book-card-desc col-bn bn-body">${escapeHtml(book.overviewBn)}</p>

          <div class="book-card-footer">
            <div>
              <div class="book-card-progress-row">
                <span>Progress / অগ্রগতি</span>
                <span>${bp.completed}/${bp.total} (${bp.pct}%)</span>
              </div>
              <div class="progress-track" style="margin-top:5px;">
                <div class="progress-fill" style="width:${bp.pct}%;background:${escapeHtml(book.accentColor)}"></div>
              </div>
            </div>
            <div class="book-card-btns">
              <button class="primary-btn" style="flex:1;justify-content:center;"
                      data-open-chapter="${escapeHtml(book.id)}::${escapeHtml(firstCh.id)}">
                Read Now / পড়ুন
              </button>
              <button class="secondary-btn" data-open-book="${escapeHtml(book.id)}">
                All Chapters (${book.chapters.length})
              </button>
            </div>
          </div>
        </article>
      `;
    }

    html += `</section>`;

    if (window.MASTER_SYNTHESIS && window.MASTER_SYNTHESIS.book) {
      const syn = window.MASTER_SYNTHESIS.book;
      html += `
        <section class="synthesis-card">
          <div>
            <div class="book-pill" style="display:inline-block;margin-bottom:8px;">Bonus Integration Module · সমন্বিত পাঠ্যক্রম</div>
            <h3 class="book-card-title-en" style="margin-bottom:4px;">${escapeHtml(syn.titleEn)}</h3>
            <div class="book-card-title-bn" style="margin-bottom:8px;">${escapeHtml(syn.titleBn)}</div>
            <p class="book-card-desc" style="margin:0;max-width:740px;">
              ${escapeHtml(syn.overviewEn)} <span class="bn-text">${escapeHtml(syn.overviewBn)}</span>
            </p>
          </div>
          <div style="display:flex;gap:10px;flex-shrink:0;">
            <button class="primary-btn" data-open-book="${escapeHtml(syn.id)}">Open Playbook</button>
            <button class="secondary-btn" data-open-glossary="true">Glossary</button>
          </div>
        </section>
      `;
    }

    root.innerHTML = html;
  }

  function renderBookOverview(root, bookId) {
    const book = getAllBooks().find((b) => b.id === bookId);
    if (!book) return renderHome(root);
    const bp = computeBookProgress(book);

    let html = `
      <section class="chapter-header">
        <div class="chapter-header-accent" style="background:${escapeHtml(book.accentColor)}"></div>
        <div class="chapter-breadcrumb">
          <div class="crumb-left">
            <button class="crumb-link" data-go-home="true">← Library Home</button>
            <span>/</span>
            <span>Book ${book.number}</span>
          </div>
          <span>${bp.completed} / ${bp.total} completed (${bp.pct}%)</span>
        </div>

        <div class="chapter-titles-grid">
          <div class="col-en">
            <span class="chapter-code-badge">${escapeHtml(book.pillarEn)} · ${escapeHtml(book.author)}</span>
            <h1 class="chapter-h1-en">${escapeHtml(book.titleEn)}</h1>
            <p class="chapter-tag-en">${escapeHtml(book.subtitleEn || "")}</p>
            <p style="margin-top:12px;color:var(--text-secondary);">${escapeHtml(book.overviewEn)}</p>
          </div>
          <div class="col-bn">
            <span class="chapter-code-badge bn-text">${escapeHtml(book.pillarBn)} · ${escapeHtml(book.author)}</span>
            <h1 class="chapter-h1-bn">${escapeHtml(book.titleBn)}</h1>
            <p class="chapter-tag-bn">${escapeHtml(book.subtitleBn || "")}</p>
            <p style="margin-top:12px;color:var(--text-secondary);">${escapeHtml(book.overviewBn)}</p>
          </div>
        </div>
      </section>

      <div class="toc-list">
    `;

    for (const ch of book.chapters) {
      const key = `${book.id}:${ch.id}`;
      const isRead = !!state.readChapters[key];
      const isStarred = !!state.bookmarks[key];

      html += `
        <button class="toc-item" data-open-chapter="${escapeHtml(book.id)}::${escapeHtml(ch.id)}">
          <div class="toc-left">
            <span class="toc-code">${escapeHtml(ch.code)}</span>
            <div>
              <div class="toc-title-en">${escapeHtml(ch.titleEn)}</div>
              <div class="toc-title-bn">${escapeHtml(ch.titleBn)}</div>
              <div class="toc-tag">${escapeHtml(ch.taglineEn || "")}</div>
            </div>
          </div>
          <div class="toc-meta">
            ${isStarred ? '<span style="color:#eab308;font-size:1rem;">★</span>' : ""}
            ${isRead ? '<span style="color:var(--success);font-weight:700;">✓ Read</span>' : `<span>~${ch.readTimeMin || 6} min</span>`}
            <span>→</span>
          </div>
        </button>
      `;
    }

    html += `</div>`;
    root.innerHTML = html;
  }

  function findChapter(bookId, chapterId) {
    const book = getAllBooks().find((b) => b.id === bookId);
    if (!book) return null;
    const chapter = (book.chapters || []).find((c) => c.id === chapterId);
    if (!chapter) return null;
    return { book, chapter };
  }

  function renderChapter(root, bookId, chapterId) {
    const found = findChapter(bookId, chapterId);
    if (!found) return renderHome(root);

    const { book, chapter } = found;
    const key = `${book.id}:${chapter.id}`;
    const isRead = !!state.readChapters[key];
    const isStarred = !!state.bookmarks[key];
    const savedNote = state.notes[key] || "";

    const flat = getFlatChapters();
    const idx = flat.findIndex((x) => x.key === key);
    const prev = idx > 0 ? flat[idx - 1] : null;
    const next = idx >= 0 && idx < flat.length - 1 ? flat[idx + 1] : null;

    let html = `
      <article class="chapter-article">
        <header class="chapter-header">
          <div class="chapter-header-accent" style="background:${escapeHtml(book.accentColor)}"></div>
          <div class="chapter-breadcrumb">
            <div class="crumb-left">
              <button class="crumb-link" data-go-home="true">Library</button>
              <span>/</span>
              <button class="crumb-link" data-open-book="${escapeHtml(book.id)}">${escapeHtml(book.shortTitleEn || book.titleEn)}</button>
              <span>/</span>
              <span>${escapeHtml(chapter.code)}</span>
            </div>

            <div class="chapter-toolbar">
              <button class="action-pill ${isRead ? "done" : ""}" id="toggleReadBtn" data-chapter-key="${escapeHtml(key)}">
                ${isRead ? "✓ Completed / পড়া হয়েছে" : "○ Mark as Read"}
              </button>
              <button class="action-pill ${isStarred ? "bookmarked" : ""}" id="toggleBookmarkBtn" data-chapter-key="${escapeHtml(key)}">
                ${isStarred ? "★ Saved" : "☆ Save"}
              </button>
              <button class="action-pill" id="printChapterBtn" title="Print this chapter">⎙ Print</button>
            </div>
          </div>

          <span class="chapter-code-badge">${escapeHtml(chapter.code)} · ~${chapter.readTimeMin || 7} min read</span>

          <div class="chapter-titles-grid">
            <div class="col-en">
              <h1 class="chapter-h1-en">${escapeHtml(chapter.titleEn)}</h1>
              <p class="chapter-tag-en">${escapeHtml(chapter.taglineEn || "")}</p>
            </div>
            <div class="col-bn">
              <h1 class="chapter-h1-bn">${escapeHtml(chapter.titleBn)}</h1>
              <p class="chapter-tag-bn">${escapeHtml(chapter.taglineBn || "")}</p>
            </div>
          </div>

          ${
            chapter.coreThesis
              ? `
            <div class="thesis-box">
              <div class="thesis-label">Core Thesis / মূল বক্তব্য</div>
              <div class="bi-grid">
                <div class="col-en">${escapeHtml(chapter.coreThesis.en)}</div>
                <div class="col-bn">${escapeHtml(chapter.coreThesis.bn)}</div>
              </div>
            </div>
          `
              : ""
          }
        </header>

        <div class="lang-strip">
          <span>English Deep-Dive</span>
          <span class="bn-text">বাংলা বিস্তারিত ব্যাখ্যা</span>
        </div>
    `;

    // Render Sections
    for (const sec of chapter.sections || []) {
      html += `
        <section class="section-card">
          <div class="section-heading-row bi-grid">
            <h2 class="sec-h2-en col-en">${escapeHtml(sec.headingEn)}</h2>
            <h2 class="sec-h2-bn col-bn">${escapeHtml(sec.headingBn)}</h2>
          </div>
      `;

      for (const p of sec.paragraphs || []) {
        html += `
          <div class="para-pair bi-grid">
            <p class="col-en">${escapeHtml(p.en)}</p>
            <p class="col-bn">${escapeHtml(p.bn)}</p>
          </div>
        `;
      }

      if (sec.bullets && sec.bullets.length) {
        html += `<div class="bullet-list">`;
        for (const b of sec.bullets) {
          html += `
            <div class="bullet-row bi-grid">
              <div class="col-en">
                ${b.labelEn ? `<span class="bullet-label">${escapeHtml(b.labelEn)}</span>` : ""}
                <span>${escapeHtml(b.en)}</span>
              </div>
              <div class="col-bn">
                ${b.labelBn ? `<span class="bullet-label">${escapeHtml(b.labelBn)}</span>` : ""}
                <span>${escapeHtml(b.bn)}</span>
              </div>
            </div>
          `;
        }
        html += `</div>`;
      }

      if (sec.callout) {
        const c = sec.callout;
        const type = c.type || "insight";
        const iconMap = { insight: "◆", warning: "▲", case: "❖", dialogue: "❝" };
        const ic = iconMap[type] || "◆";
        html += `
          <div class="callout-box ${escapeHtml(type)}">
            <div class="bi-grid">
              <div class="col-en">
                <div class="callout-title">${ic} ${escapeHtml(c.titleEn)}</div>
                <div>${escapeHtml(c.en)}</div>
              </div>
              <div class="col-bn">
                <div class="callout-title">${ic} ${escapeHtml(c.titleBn)}</div>
                <div>${escapeHtml(c.bn)}</div>
              </div>
            </div>
          </div>
        `;
      }

      html += `</section>`;
    }

    // Key Takeaways
    if (chapter.keyTakeaways && chapter.keyTakeaways.length) {
      html += `
        <section class="takeaways-card">
          <span class="summary-badge">Key Takeaways · মূল শিক্ষণীয় বিষয়সমূহ</span>
      `;
      chapter.keyTakeaways.forEach((item, i) => {
        html += `
          <div class="numbered-item">
            <span class="num-circle">${i + 1}</span>
            <div class="bi-grid" style="flex:1;">
              <div class="col-en">${escapeHtml(item.en)}</div>
              <div class="col-bn">${escapeHtml(item.bn)}</div>
            </div>
          </div>
        `;
      });
      html += `</section>`;
    }

    // Actionable Application Checklist
    if (chapter.actionChecklist && chapter.actionChecklist.length) {
      html += `
        <section class="takeaways-card">
          <span class="summary-badge">Real-Life Application Checklist · বাস্তব প্রয়োগের তালিকা</span>
      `;
      chapter.actionChecklist.forEach((item, i) => {
        const chkKey = `${key}:${i}`;
        const checked = !!state.checklistDone[chkKey];
        html += `
          <label class="check-row ${checked ? "checked" : ""}">
            <input type="checkbox" data-checklist-key="${escapeHtml(chkKey)}" ${checked ? "checked" : ""} />
            <div class="bi-grid" style="flex:1;">
              <div class="col-en">${escapeHtml(item.en)}</div>
              <div class="col-bn">${escapeHtml(item.bn)}</div>
            </div>
          </label>
        `;
      });
      html += `</section>`;
    }

    // Reflection + Personal Notes
    html += `
      <section class="notes-card">
        <div class="notes-header">
          <div class="notes-title">✎ Personal Study Notes / আপনার ব্যক্তিগত নোট</div>
          <div class="notes-status" id="notesStatus">Saved locally</div>
        </div>
        ${
          chapter.reflectionPrompt
            ? `
          <div class="bi-grid" style="margin-bottom:12px;font-size:0.86rem;color:var(--text-secondary);">
            <div class="col-en"><strong>Reflection Prompt:</strong> ${escapeHtml(chapter.reflectionPrompt.en)}</div>
            <div class="col-bn"><strong>আত্ম-পর্যালোচনা প্রশ্ন:</strong> ${escapeHtml(chapter.reflectionPrompt.bn)}</div>
          </div>
        `
            : ""
        }
        <textarea
          class="notes-textarea"
          id="chapterNotesInput"
          data-notes-key="${escapeHtml(key)}"
          placeholder="Write your thoughts, realizations, or real-life examples here... (বাংলা বা ইংরেজিতে লিখুন, এটি আপনার ব্রাউজারে অটো-সেভ হবে)"
        >${escapeHtml(savedNote)}</textarea>
      </section>
    `;

    // Bottom Pager
    html += `
      <nav class="chapter-pager" aria-label="Chapter Navigation">
        <button class="pager-btn prev" ${prev ? `data-open-chapter="${escapeHtml(prev.book.id)}::${escapeHtml(prev.chapter.id)}"` : "disabled"}>
          <div class="pager-dir">← Previous Chapter</div>
          <div class="pager-title">${prev ? escapeHtml(prev.chapter.code + ": " + prev.chapter.titleEn) : "Start of Library"}</div>
          <div class="pager-bn">${prev ? escapeHtml(prev.chapter.titleBn) : ""}</div>
        </button>

        <button class="primary-btn" style="align-self:center;justify-content:center;" id="finishAndNextBtn"
                data-chapter-key="${escapeHtml(key)}"
                ${next ? `data-next-chapter="${escapeHtml(next.book.id)}::${escapeHtml(next.chapter.id)}"` : ""}>
          ${next ? "✓ Complete & Next →" : "✓ Complete Chapter"}
        </button>

        <button class="pager-btn next" ${next ? `data-open-chapter="${escapeHtml(next.book.id)}::${escapeHtml(next.chapter.id)}"` : "disabled"}>
          <div class="pager-dir">Next Chapter →</div>
          <div class="pager-title">${next ? escapeHtml(next.chapter.code + ": " + next.chapter.titleEn) : "End of Library"}</div>
          <div class="pager-bn">${next ? escapeHtml(next.chapter.titleBn) : ""}</div>
        </button>
      </nav>
      </article>
    `;

    root.innerHTML = html;
  }

  function renderGlossary(root) {
    const terms = (window.MASTER_SYNTHESIS && window.MASTER_SYNTHESIS.glossary) || [];

    let html = `
      <section class="chapter-header">
        <div class="chapter-header-accent" style="background:var(--accent)"></div>
        <div class="chapter-breadcrumb">
          <div class="crumb-left">
            <button class="crumb-link" data-go-home="true">← Library Home</button>
            <span>/</span>
            <span>Master Glossary</span>
          </div>
          <span>${terms.length} Key Psychological Concepts</span>
        </div>
        <div class="chapter-titles-grid">
          <div class="col-en">
            <h1 class="chapter-h1-en">Master Bilingual Psychological Glossary</h1>
            <p class="chapter-tag-en">Every key clinical, rhetorical, behavioral, and Adlerian term across all four books.</p>
          </div>
          <div class="col-bn">
            <h1 class="chapter-h1-bn">সম্মিলিত মনস্তাত্ত্বিক পরিভাষা কোষ</h1>
            <p class="chapter-tag-bn">চারটি বইয়ের গুরুত্বপূর্ণ মনস্তাত্ত্বিক, ফরেনসিক, প্রভাব ও অ্যাডলারীয় ধারণার সহজ বাংলা ও ইংরেজি ব্যাখ্যা।</p>
          </div>
        </div>
      </section>

      <div class="glossary-controls">
        <input type="search" id="glossaryFilterInput" class="glossary-search" placeholder="Filter terms in English or বাংলা..." />
      </div>

      <div class="glossary-grid" id="glossaryGrid">
        ${renderGlossaryCards(terms)}
      </div>
    `;

    root.innerHTML = html;

    const filterInput = document.getElementById("glossaryFilterInput");
    if (filterInput) {
      filterInput.addEventListener("input", () => {
        const q = filterInput.value.trim().toLowerCase();
        const filtered = !q
          ? terms
          : terms.filter(
              (t) =>
                t.termEn.toLowerCase().includes(q) ||
                t.termBn.toLowerCase().includes(q) ||
                (t.pronunciationBn && t.pronunciationBn.toLowerCase().includes(q)) ||
                t.defEn.toLowerCase().includes(q) ||
                t.defBn.toLowerCase().includes(q) ||
                t.book.toLowerCase().includes(q)
            );
        const grid = document.getElementById("glossaryGrid");
        if (grid) {
          grid.innerHTML = filtered.length
            ? renderGlossaryCards(filtered)
            : `<div class="search-empty" style="grid-column:1/-1;">No matching terms found.</div>`;
        }
      });
    }
  }

  function renderGlossaryCards(terms) {
    return terms
      .map(
        (t) => `
      <div class="glossary-item">
        <div class="glossary-term-en">${escapeHtml(t.termEn)}</div>
        ${
          t.pronunciationBn
            ? `<div class="glossary-pron-bn"><strong>উচ্চারণ:</strong> ${escapeHtml(t.pronunciationBn)}</div>`
            : ""
        }
        <div class="glossary-term-bn"><strong>অর্থ:</strong> ${escapeHtml(t.termBn)}</div>
        <span class="glossary-book-tag">${escapeHtml(t.book)}</span>
        <p class="glossary-def-en col-en">${escapeHtml(t.defEn)}</p>
        <p class="glossary-def-bn col-bn">${escapeHtml(t.defBn)}</p>
      </div>
    `
      )
      .join("");
  }

  /* ---- Full-Text Search ---- */
  function extractChapterSearchText(ch) {
    const parts = [ch.code, ch.titleEn, ch.titleBn, ch.taglineEn, ch.taglineBn];
    if (ch.coreThesis) parts.push(ch.coreThesis.en, ch.coreThesis.bn);
    for (const s of ch.sections || []) {
      parts.push(s.headingEn, s.headingBn);
      for (const p of s.paragraphs || []) parts.push(p.en, p.bn);
      for (const b of s.bullets || []) parts.push(b.labelEn, b.labelBn, b.en, b.bn);
      if (s.callout) parts.push(s.callout.titleEn, s.callout.titleBn, s.callout.en, s.callout.bn);
    }
    for (const t of ch.keyTakeaways || []) parts.push(t.en, t.bn);
    return parts.filter(Boolean).join(" ");
  }

  function performSearch(query) {
    const dropdown = document.getElementById("searchResults");
    const clearBtn = document.getElementById("clearSearchBtn");
    if (!dropdown) return;

    const q = query.trim();
    if (clearBtn) clearBtn.hidden = !q;
    if (q.length < 2) {
      dropdown.hidden = true;
      dropdown.innerHTML = "";
      return;
    }

    const qLow = q.toLowerCase();
    const matches = [];

    for (const item of getFlatChapters()) {
      const text = extractChapterSearchText(item.chapter);
      const idx = text.toLowerCase().indexOf(qLow);
      if (idx !== -1) {
        const start = Math.max(0, idx - 55);
        const end = Math.min(text.length, idx + q.length + 95);
        const snippet = (start > 0 ? "…" : "") + text.slice(start, end) + (end < text.length ? "…" : "");
        matches.push({ book: item.book, chapter: item.chapter, snippet });
      }
      if (matches.length >= 16) break;
    }

    if (!matches.length) {
      dropdown.innerHTML = `<div class="search-empty">No results for "${escapeHtml(q)}"</div>`;
    } else {
      dropdown.innerHTML = matches
        .map(
          (m) => `
        <button class="search-item" data-search-pick="${escapeHtml(m.book.id)}::${escapeHtml(m.chapter.id)}">
          <div class="search-item-book">${escapeHtml(m.book.shortTitleEn || m.book.titleEn)} · ${escapeHtml(m.chapter.code)}</div>
          <div class="search-item-title">${escapeHtml(m.chapter.titleEn)} — <span class="bn-text">${escapeHtml(m.chapter.titleBn)}</span></div>
          <div class="search-item-snippet">${escapeHtml(m.snippet)}</div>
        </button>
      `
        )
        .join("");
    }
    dropdown.hidden = false;
  }

  /* ---- Mobile Sidebar Helpers ---- */
  function closeMobileSidebar() {
    document.getElementById("appShell")?.classList.remove("mobile-sidebar-open");
  }

  function toggleSidebar() {
    const shell = document.getElementById("appShell");
    if (!shell) return;
    if (window.innerWidth <= 980) {
      shell.classList.toggle("mobile-sidebar-open");
    } else {
      shell.classList.toggle("sidebar-collapsed");
    }
  }

  /* ---- Export / Import Backup ---- */
  function exportBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      readChapters: state.readChapters,
      bookmarks: state.bookmarks,
      checklistDone: state.checklistDone,
      notes: state.notes
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "4-books-study-backup.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("Backup downloaded (4-books-study-backup.json)");
  }

  function importBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "{}"));
        if (parsed.readChapters) state.readChapters = parsed.readChapters;
        if (parsed.bookmarks) state.bookmarks = parsed.bookmarks;
        if (parsed.checklistDone) state.checklistDone = parsed.checklistDone;
        if (parsed.notes) state.notes = parsed.notes;
        saveState();
        navigate(currentView, true);
        showToast("Study progress & notes restored!");
      } catch (err) {
        showToast("Invalid backup JSON file.");
      }
    };
    reader.readAsText(file);
  }

  /* ---- Event Binding ---- */
  function bindEvents() {
    document.getElementById("sidebarToggleBtn")?.addEventListener("click", toggleSidebar);
    document.getElementById("sidebarCloseBtn")?.addEventListener("click", closeMobileSidebar);
    document.getElementById("sidebarBackdrop")?.addEventListener("click", closeMobileSidebar);
    document.getElementById("homeBtn")?.addEventListener("click", () => navigate({ view: "home" }));

    const mobileSearchBtn = document.getElementById("mobileSearchToggleBtn");
    mobileSearchBtn?.addEventListener("click", () => {
      const shell = document.getElementById("appShell");
      if (!shell) return;
      const opened = shell.classList.toggle("mobile-search-open");
      mobileSearchBtn.setAttribute("aria-expanded", String(opened));
      if (opened) {
        setTimeout(() => document.getElementById("searchInput")?.focus(), 40);
      }
    });

    document.getElementById("exportNotesBtn")?.addEventListener("click", exportBackup);
    document.getElementById("importNotesBtn")?.addEventListener("click", () => {
      document.getElementById("importFileInput")?.click();
    });
    document.getElementById("importFileInput")?.addEventListener("change", (e) => {
      importBackup(e.target.files?.[0]);
      e.target.value = "";
    });

    // Search
    const searchInput = document.getElementById("searchInput");
    const clearSearchBtn = document.getElementById("clearSearchBtn");
    const searchDropdown = document.getElementById("searchResults");

    searchInput?.addEventListener("input", () => performSearch(searchInput.value));
    searchInput?.addEventListener("focus", () => {
      if (searchInput.value.trim().length >= 2) performSearch(searchInput.value);
    });
    clearSearchBtn?.addEventListener("click", () => {
      searchInput.value = "";
      performSearch("");
      searchInput.focus();
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".search-wrap") && searchDropdown) {
        searchDropdown.hidden = true;
      }

      // Preference controls
      const langBtn = e.target.closest("[data-set-lang]");
      if (langBtn) {
        state.lang = langBtn.dataset.setLang;
        saveState();
        applyPreferences();
        return;
      }
      const themeBtn = e.target.closest("[data-set-theme]");
      if (themeBtn) {
        state.theme = themeBtn.dataset.setTheme;
        saveState();
        applyPreferences();
        return;
      }
      const fontBtn = e.target.closest("[data-set-font]");
      if (fontBtn) {
        state.font = fontBtn.dataset.setFont;
        saveState();
        applyPreferences();
        return;
      }
      const filterBtn = e.target.closest("[data-nav-filter]");
      if (filterBtn) {
        state.navFilter = filterBtn.dataset.navFilter;
        saveState();
        applyPreferences();
        renderSidebar();
        return;
      }

      // Sidebar book accordion
      const bookToggle = e.target.closest("[data-toggle-book]");
      if (bookToggle) {
        const bid = bookToggle.dataset.toggleBook;
        state.openBooks[bid] = !state.openBooks[bid];
        saveState();
        bookToggle.closest(".nav-book-group")?.classList.toggle("open", state.openBooks[bid]);
        return;
      }

      // Navigation actions
      const openCh = e.target.closest("[data-open-chapter], [data-search-pick]");
      if (openCh) {
        const raw = openCh.dataset.openChapter || openCh.dataset.searchPick;
        const [bookId, chapterId] = raw.split("::");
        if (searchDropdown) searchDropdown.hidden = true;
        document.getElementById("appShell")?.classList.remove("mobile-search-open");
        document.getElementById("mobileSearchToggleBtn")?.setAttribute("aria-expanded", "false");
        navigate({ view: "chapter", bookId, chapterId });
        return;
      }

      const openBook = e.target.closest("[data-open-book]");
      if (openBook) {
        navigate({ view: "book", bookId: openBook.dataset.openBook });
        return;
      }

      if (e.target.closest("[data-open-glossary]")) {
        navigate({ view: "glossary" });
        return;
      }

      if (e.target.closest("[data-go-home]")) {
        navigate({ view: "home" });
        return;
      }

      // Chapter Actions
      const readBtn = e.target.closest("#toggleReadBtn");
      if (readBtn) {
        const key = readBtn.dataset.chapterKey;
        state.readChapters[key] = !state.readChapters[key];
        saveState();
        navigate(currentView, true);
        showToast(state.readChapters[key] ? "Marked as completed ✓" : "Marked as unread");
        return;
      }

      const bmBtn = e.target.closest("#toggleBookmarkBtn");
      if (bmBtn) {
        const key = bmBtn.dataset.chapterKey;
        state.bookmarks[key] = !state.bookmarks[key];
        saveState();
        navigate(currentView, true);
        showToast(state.bookmarks[key] ? "Chapter bookmarked ★" : "Bookmark removed");
        return;
      }

      if (e.target.closest("#printChapterBtn")) {
        window.print();
        return;
      }

      const finNext = e.target.closest("#finishAndNextBtn");
      if (finNext) {
        const key = finNext.dataset.chapterKey;
        state.readChapters[key] = true;
        saveState();
        const nextRaw = finNext.dataset.nextChapter;
        if (nextRaw) {
          const [bookId, chapterId] = nextRaw.split("::");
          navigate({ view: "chapter", bookId, chapterId });
          showToast("Chapter completed! Moving to next →");
        } else {
          navigate(currentView, true);
          showToast("Congratulations! You completed the final chapter! 🎉");
        }
        return;
      }
    });

    // Checklist checkboxes & Personal Notes auto-save
    document.addEventListener("change", (e) => {
      const chk = e.target.closest("[data-checklist-key]");
      if (chk) {
        const k = chk.dataset.checklistKey;
        state.checklistDone[k] = chk.checked;
        chk.closest(".check-row")?.classList.toggle("checked", chk.checked);
        saveState();
      }
    });

    document.addEventListener("input", (e) => {
      const ta = e.target.closest("#chapterNotesInput");
      if (ta) {
        const k = ta.dataset.notesKey;
        state.notes[k] = ta.value;
        saveState();
        const status = document.getElementById("notesStatus");
        if (status) {
          status.textContent = "Saved ✓";
          clearTimeout(bindEvents._nt);
          bindEvents._nt = setTimeout(() => {
            if (status) status.textContent = "Saved locally";
          }, 1200);
        }
      }
    });

    // Scroll reading hairline
    const scroller = document.getElementById("readerScroll");
    const bar = document.getElementById("scrollProgressBar");
    scroller?.addEventListener("scroll", () => {
      if (!bar) return;
      const max = scroller.scrollHeight - scroller.clientHeight;
      const pct = max > 0 ? Math.min(100, Math.max(0, (scroller.scrollTop / max) * 100)) : 0;
      bar.style.width = `${pct}%`;
    });

    // Keyboard shortcuts
    document.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") {
        if (e.key === "Escape") {
          e.target.blur();
          if (searchDropdown) searchDropdown.hidden = true;
        }
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        searchInput?.focus();
      } else if (e.key === "ArrowRight" && currentView.view === "chapter") {
        const flat = getFlatChapters();
        const idx = flat.findIndex((x) => x.key === `${currentView.bookId}:${currentView.chapterId}`);
        if (idx >= 0 && idx < flat.length - 1) {
          const n = flat[idx + 1];
          navigate({ view: "chapter", bookId: n.book.id, chapterId: n.chapter.id });
        }
      } else if (e.key === "ArrowLeft" && currentView.view === "chapter") {
        const flat = getFlatChapters();
        const idx = flat.findIndex((x) => x.key === `${currentView.bookId}:${currentView.chapterId}`);
        if (idx > 0) {
          const p = flat[idx - 1];
          navigate({ view: "chapter", bookId: p.book.id, chapterId: p.chapter.id });
        }
      }
    });
  }

  /* ---- Init ---- */
  function init() {
    applyPreferences();
    bindEvents();
    navigate({ view: "home" });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

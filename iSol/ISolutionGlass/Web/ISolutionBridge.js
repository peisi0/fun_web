(() => {
  if (window.__ISolGlassInitialized) return;
  window.__ISolGlassInitialized = true;

  const STATE = {
    nativeChrome: true,
    smartDark: false,
    lastPayloadJson: "",
    probedFilters: false,
    cachedSubjects: [],
    cachedGrades: [],
    currentSubjectFilter: "",
    currentGradeFilter: ""
  };

  const MAIN_CSS = `
    html, body {
      -webkit-tap-highlight-color: transparent;
      overscroll-behavior: none;
    }

    html.isol-glass-native-chrome .ebook-toolbar {
      opacity: 0 !important;
      pointer-events: none !important;
      visibility: hidden !important;
      transform: translateY(160%) !important;
    }

    html.isol-glass-native-chrome .ebk-drawing-toolbar {
      opacity: 0 !important;
      pointer-events: none !important;
      visibility: hidden !important;
      transform: translateX(140%) !important;
    }

    /* Fix static viewport locking in iSolution reader so iPad & orientation changes fill 100% */
    .content-view.ebook-frame,
    .content-view.ebook-frame .ebook-main-frame {
      width: 100% !important;
      height: 100% !important;
      max-width: 100% !important;
      max-height: 100% !important;
      left: 0 !important;
      top: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
    }

    .ebook-toc,
    #AbacusWindowDialog,
    .modal,
    .modal-backdrop {
      z-index: 99990 !important;
    }

    .ebook-toc {
      border-radius: 22px !important;
      box-shadow: 0 22px 54px rgba(0, 0, 0, 0.24) !important;
      backdrop-filter: blur(22px) !important;
      -webkit-backdrop-filter: blur(22px) !important;
    }
  `;

  const IFRAME_CSS = `
    body, button, input, select, textarea {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang TC", "Helvetica Neue", sans-serif !important;
    }

    .by-page-viewport {
      display: flex !important;
      justify-content: center !important;
      align-items: flex-start !important;
      width: 100% !important;
      min-height: 100% !important;
      box-sizing: border-box !important;
      -webkit-overflow-scrolling: touch !important;
    }

    #BY_htmlContent {
      will-change: transform !important;
      transform-origin: top center !important;
    }

    /* Smart Dark Mode inside reader iframe */
    html.isol-glass-smart-dark body,
    html.isol-glass-smart-dark .by-page-viewport {
      background: #0F1114 !important;
    }

    html.isol-glass-smart-dark #BY_htmlContent {
      filter: invert(0.92) hue-rotate(180deg) contrast(0.96) !important;
    }

    html.isol-glass-smart-dark .nl-link,
    html.isol-glass-smart-dark video {
      filter: invert(1) hue-rotate(180deg) !important;
    }
  `;

  function safeDoc(iframe) {
    try {
      return iframe && iframe.contentDocument ? iframe.contentDocument : null;
    } catch (_) {
      return null;
    }
  }

  function isVisible(el) {
    if (!el || !el.ownerDocument) return false;
    const win = el.ownerDocument.defaultView || window;
    const style = win.getComputedStyle(el);
    if (!style || style.display === "none" || style.visibility === "hidden") return false;
    return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
  }

  function cleanText(el) {
    if (!el) return "";
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function extractBackgroundURL(el, doc) {
    if (!el) return "";
    let raw = el.style && el.style.backgroundImage ? el.style.backgroundImage : "";
    if (!raw || raw === "none") {
      try {
        const win = (doc && doc.defaultView) || window;
        raw = win.getComputedStyle(el).backgroundImage || "";
      } catch (_) {}
    }
    if (!raw || raw === "none") return "";
    const match = raw.match(/url\((?:["'])?([^"')]+)(?:["'])?\)/i);
    if (!match || !match[1]) return "";
    try {
      const base = (doc && doc.baseURI) || window.location.href;
      return new URL(match[1], base).href;
    } catch (_) {
      return match[1];
    }
  }

  function injectStyle(doc, id, css) {
    if (!doc || !doc.head) return;
    let styleEl = doc.getElementById(id);
    if (!styleEl) {
      styleEl = doc.createElement("style");
      styleEl.id = id;
      styleEl.textContent = css;
      doc.head.appendChild(styleEl);
    }
    if (doc.documentElement) {
      doc.documentElement.classList.toggle("isol-glass-native-chrome", STATE.nativeChrome);
      doc.documentElement.classList.toggle("isol-glass-smart-dark", STATE.smartDark);
    }
  }

  function attachReaderTapListener(doc) {
    if (!doc || doc.__isolTapAttached) return;
    doc.__isolTapAttached = true;

    doc.addEventListener("click", (event) => {
      if (detectScreen() !== "reader") return;
      if (detectActiveDrawingTool() !== "pointer") return;

      const target = event.target;
      if (target && target.closest) {
        const interactive = target.closest(
          ".nl-link, a, button, input, select, textarea, video, audio, [onclick], .jplayer, .drawing-canvas [data-selectable]"
        );
        if (interactive) return;
      }

      if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.isolBridge) {
        window.webkit.messageHandlers.isolBridge.postMessage({ type: "centerTap" });
      }
    }, false);
  }

  function ensureStylesEverywhere() {
    injectStyle(document, "isol-glass-main-style", MAIN_CSS);
    const iframes = document.querySelectorAll("iframe");
    for (const iframe of iframes) {
      const doc = safeDoc(iframe);
      if (doc) {
        injectStyle(doc, "isol-glass-iframe-style", IFRAME_CSS);
        if (iframe.classList.contains("ebook-main-frame")) {
          attachReaderTapListener(doc);
        }
        const nested = doc.querySelectorAll("iframe");
        for (const n of nested) {
          const nd = safeDoc(n);
          if (nd) injectStyle(nd, "isol-glass-iframe-style", IFRAME_CSS);
        }
      }
    }
  }

  function getActiveContentView() {
    return (
      document.querySelector('.content-view[data-visible="true"]') ||
      document.querySelector(".content-view.ebook-frame") ||
      document.querySelector(".content-view.module-frame") ||
      document.querySelector(".content-view.main-frame")
    );
  }

  function getMainFrameDoc() {
    const view = document.querySelector(".content-view.main-frame");
    return view ? safeDoc(view.querySelector("iframe")) : null;
  }

  function getModuleFrameDoc() {
    const view = document.querySelector(".content-view.module-frame");
    return view ? safeDoc(view.querySelector("iframe")) : null;
  }

  function getReaderFrameDoc() {
    const view = document.querySelector(".content-view.ebook-frame");
    if (!view) return null;
    const iframe = view.querySelector("iframe.ebook-main-frame") || view.querySelector("iframe");
    return safeDoc(iframe);
  }

  function detectActiveDialog() {
    const iframes = document.querySelectorAll('iframe[src*="dialog.html"], iframe[src*="dialog"]');
    for (const iframe of iframes) {
      const doc = safeDoc(iframe);
      if (!doc) continue;
      const dialogs = doc.querySelectorAll(".dialog, #AlertDialog");
      for (const dlg of dialogs) {
        const style = doc.defaultView ? doc.defaultView.getComputedStyle(dlg) : null;
        if (style && style.visibility === "visible" && style.display !== "none") {
          const msgEl = doc.getElementById("AlertContent") || dlg.querySelector(".content, p");
          return {
            hasActiveDialog: true,
            dialogMessage: cleanText(msgEl)
          };
        }
      }
    }
    return { hasActiveDialog: false, dialogMessage: "" };
  }

  function detectScreen() {
    const activeView = getActiveContentView();
    if (!activeView) return "loading";

    if (activeView.classList.contains("ebook-frame")) {
      return "reader";
    }

    if (activeView.classList.contains("module-frame")) {
      const doc = getModuleFrameDoc();
      if (!doc) return "loading";
      if (isVisible(doc.getElementById("EBook_UnitView"))) return "units";
      if (isVisible(doc.getElementById("EBook_ModuleView"))) return "chapters";
      return "chapters";
    }

    if (activeView.classList.contains("main-frame")) {
      const doc = getMainFrameDoc();
      if (!doc) return "loading";
      if (isVisible(doc.getElementById("Dashboard"))) return "bookshelf";
      if (isVisible(doc.getElementById("Dashboard-LoginView"))) return "login";
      return "loading";
    }

    return "loading";
  }

  function readComboboxItems(doc) {
    const menu = doc.getElementById("Dashboard-comboboxMenu");
    if (!menu) return [];
    const items = Array.from(menu.querySelectorAll(".Dashboard-comboboxMenuItem"));
    return items.map((item) => ({
      id: item.getAttribute("data-filter") || "",
      label: cleanText(item)
    }));
  }

  function probeFiltersIfNeeded(doc) {
    if (STATE.probedFilters || !doc) return;
    const subjBtn = doc.getElementById("Dashboard-subject");
    const gradeBtn = doc.getElementById("Dashboard-level");
    if (!subjBtn || !gradeBtn) return;
    STATE.probedFilters = true;

    try {
      subjBtn.click();
      const subjItems = readComboboxItems(doc);
      if (subjItems.length > 0) STATE.cachedSubjects = subjItems;
      subjBtn.click();

      gradeBtn.click();
      const gradeItems = readComboboxItems(doc);
      if (gradeItems.length > 0) STATE.cachedGrades = gradeItems;
      gradeBtn.click();
    } catch (_) {
      // Non-fatal; fallback to direct click triggers
    }
  }

  function parseFriendlyTitleFromBook(cell, coverURL, bookUid) {
    const desc = cleanText(cell.querySelector(".entitlementDesc"));
    if (desc) return desc;

    const uid = bookUid || cell.getAttribute("data-bookuid") || "";
    const idParts = (cell.id || "").split("-");
    const lastPart = idParts.length > 1 ? idParts[idParts.length - 1] : "";
    const subjectLabel = cleanText(cell.ownerDocument.getElementById("Dashboard-subject"));
    if (coverURL && coverURL.includes("_P")) {
      const m = coverURL.match(/\/([A-Za-z0-9]+)_P0*(\d+)/);
      if (m) {
        return subjectLabel ? `${subjectLabel} · Book ${m[2]}` : `Book ${m[2]}`;
      }
    }
    if (uid && !uid.includes("{")) return uid;
    return lastPart ? `Book ${lastPart}` : "Oxford e-Book";
  }

  function collectLoginState() {
    const doc = getMainFrameDoc();
    if (!doc) return { savedUsername: "" };
    const userInput = doc.getElementById("DashboardLogin-loginUsername");
    return {
      savedUsername: userInput ? (userInput.value || "") : ""
    };
  }

  function collectBookshelfState() {
    const doc = getMainFrameDoc();
    if (!doc) {
      return {
        currentSubject: "",
        currentGrade: "",
        currentSubjectFilter: STATE.currentSubjectFilter,
        currentGradeFilter: STATE.currentGradeFilter,
        isListView: false,
        subjects: STATE.cachedSubjects,
        grades: STATE.cachedGrades,
        books: []
      };
    }

    if (isVisible(doc.getElementById("Dashboard"))) {
      probeFiltersIfNeeded(doc);
    }

    const listEl = doc.getElementById("Dashboard-listview");
    const cells = Array.from(doc.querySelectorAll("#Dashboard-wall > .dashboardCell"));
    const books = cells.map((cell) => {
      const bgEl = cell.querySelector(".cell-background") || cell;
      const coverURL = extractBackgroundURL(bgEl, doc);
      const bookUid = cell.getAttribute("data-bookuid") || "";
      const classes = Array.from(cell.classList);
      return {
        id: cell.id || bookUid || coverURL,
        bookUid: bookUid,
        coverURL: coverURL,
        title: parseFriendlyTitleFromBook(cell, coverURL, bookUid),
        subjectClasses: classes.filter((c) => c.startsWith("subjectUID_")),
        gradeClasses: classes.filter((c) => c.startsWith("gradeUID_"))
      };
    });

    const curSubject = cleanText(doc.getElementById("Dashboard-subject"));
    const curGrade = cleanText(doc.getElementById("Dashboard-level"));

    const matchedSubj = STATE.cachedSubjects.find((s) => s.label === curSubject);
    if (matchedSubj) STATE.currentSubjectFilter = matchedSubj.id;
    const matchedGrade = STATE.cachedGrades.find((g) => g.label === curGrade);
    if (matchedGrade) STATE.currentGradeFilter = matchedGrade.id;

    return {
      currentSubject: curSubject,
      currentGrade: curGrade,
      currentSubjectFilter: STATE.currentSubjectFilter,
      currentGradeFilter: STATE.currentGradeFilter,
      isListView: listEl ? listEl.getAttribute("data-status") === "grid" : false,
      subjects: STATE.cachedSubjects,
      grades: STATE.cachedGrades,
      books: books
    };
  }

  function collectModuleState() {
    const doc = getModuleFrameDoc();
    if (!doc) {
      return {
        subjectTitle: "",
        bookTitle: "",
        unitTitle: "",
        bannerURL: "",
        activeTab: "content",
        hasGotoPage: false,
        chapters: [],
        sections: []
      };
    }

    const subjectTitle = cleanText(doc.querySelector("#EBook_ModuleView-subject .subjectName")) ||
      cleanText(doc.getElementById("EBook_ModuleView-subject"));
    const bookTitle = cleanText(
      doc.querySelector("#EBook_ModuleView-contentBlock > li.moduleRow .moduleDesc, #EBook_ModuleView .moduleDesc")
    );

    const chapters = Array.from(doc.querySelectorAll("#EBook_ModuleView-contentBlock > li.unitRow")).map((row) => ({
      id: row.id || "",
      title: cleanText(row.querySelector(".unitDesc")) || cleanText(row),
      isDiagnostic: row.hasAttribute("data-diagnostic")
    })).filter((c) => c.id && c.title);

    const selectedTab = doc.querySelector("#EBook_UnitView-tabContainer li.EBook_UnitView-tab-selected");
    const activeTab = selectedTab ? (selectedTab.getAttribute("target") || "content") : "content";
    const bannerURL = extractBackgroundURL(doc.getElementById("EBook_UnitView-bannerDiv"), doc);

    const sections = Array.from(doc.querySelectorAll("#EBook_UnitView-contentBlock > li.sectionRow")).map((row) => {
      const pageNode = row.querySelector(".orderContainer page");
      const pageNo = cleanText(row.querySelector(".pageNo")) || (pageNode ? pageNode.getAttribute("folio") || "" : "");
      return {
        id: row.id || "",
        title: cleanText(row.querySelector(".sectionDesc")) || cleanText(row),
        pageNo: pageNo
      };
    }).filter((s) => s.id && s.title);

    const unitHeading = doc.querySelector("#EBook_UnitView .unitTitle, #EBook_UnitView-bannerDiv .unitTitle");

    return {
      subjectTitle: subjectTitle,
      bookTitle: bookTitle,
      unitTitle: cleanText(unitHeading),
      bannerURL: bannerURL,
      activeTab: activeTab,
      hasGotoPage: Boolean(doc.getElementById("EBook_UnitView-gotoTextfield")),
      chapters: chapters,
      sections: sections
    };
  }

  function detectActiveDrawingTool() {
    const toolbar = document.querySelector(".ebk-drawing-toolbar");
    if (!toolbar) return "pointer";
    const candidates = ["pointer", "highlighter", "drawpen", "line", "dottedline", "text"];
    for (const tool of candidates) {
      const btn = toolbar.querySelector("." + tool);
      if (
        btn &&
        (btn.classList.contains("active") ||
          btn.classList.contains("selected") ||
          btn.getAttribute("data-active") === "true" ||
          (btn.getAttribute("src") || "").includes("_on"))
      ) {
        return tool;
      }
    }
    return "pointer";
  }

  function collectReaderState() {
    const readerDoc = getReaderFrameDoc();
    const toolbar = document.querySelector(".ebook-toolbar");
    const drawToolbar = document.querySelector(".ebk-drawing-toolbar");

    let pageLabel = "";
    let isSpread = false;
    if (readerDoc) {
      const content = readerDoc.getElementById("BY_htmlContent");
      if (content) {
        isSpread = content.getAttribute("data-display-mode") === "spread";
      }
      const pages = Array.from(readerDoc.querySelectorAll(".by-html-page[data-pageat]"));
      const visibleFolios = pages
        .filter((p) => isVisible(p))
        .map((p) => p.getAttribute("data-pageat"))
        .filter(Boolean);
      if (visibleFolios.length > 0) {
        pageLabel = visibleFolios.join("–");
      } else if (pages.length > 0) {
        pageLabel = pages[0].getAttribute("data-pageat") || "";
      }
    }

    const langBtn = toolbar ? toolbar.querySelector(".language_btn") : null;
    const prevBtn = toolbar ? toolbar.querySelector(".previous") : null;
    const nextBtn = toolbar ? toolbar.querySelector(".next") : null;
    const undoBtn = drawToolbar ? drawToolbar.querySelector(".undo") : null;
    const redoBtn = drawToolbar ? drawToolbar.querySelector(".redo") : null;

    return {
      pageLabel: pageLabel,
      zoomLabel: cleanText(toolbar ? toolbar.querySelector(".zoom-level") : null) || "100%",
      isSpread: isSpread,
      languageButtonTitle: cleanText(langBtn) || (langBtn ? langBtn.getAttribute("title") || "" : ""),
      hasLanguageButton: isVisible(langBtn),
      activeTool: detectActiveDrawingTool(),
      canUndo: undoBtn ? !undoBtn.classList.contains("disabled") : false,
      canRedo: redoBtn ? !redoBtn.classList.contains("disabled") : false,
      hasPrev: prevBtn ? !prevBtn.classList.contains("disabled") : true,
      hasNext: nextBtn ? !nextBtn.classList.contains("disabled") : true
    };
  }

  function pushState() {
    ensureStylesEverywhere();
    const screen = detectScreen();
    const dialog = detectActiveDialog();

    const payload = {
      screen: screen,
      hasActiveDialog: dialog.hasActiveDialog,
      dialogMessage: dialog.dialogMessage,
      login: screen === "login" ? collectLoginState() : { savedUsername: "" },
      bookshelf: screen === "bookshelf" ? collectBookshelfState() : {
        currentSubject: "",
        currentGrade: "",
        currentSubjectFilter: STATE.currentSubjectFilter,
        currentGradeFilter: STATE.currentGradeFilter,
        isListView: false,
        subjects: STATE.cachedSubjects,
        grades: STATE.cachedGrades,
        books: []
      },
      module: (screen === "chapters" || screen === "units") ? collectModuleState() : {
        subjectTitle: "",
        bookTitle: "",
        unitTitle: "",
        bannerURL: "",
        activeTab: "content",
        hasGotoPage: false,
        chapters: [],
        sections: []
      },
      reader: screen === "reader" ? collectReaderState() : {
        pageLabel: "",
        zoomLabel: "100%",
        isSpread: false,
        languageButtonTitle: "",
        hasLanguageButton: false,
        activeTool: "pointer",
        canUndo: false,
        canRedo: false,
        hasPrev: true,
        hasNext: true
      }
    };

    const json = JSON.stringify(payload);
    if (json === STATE.lastPayloadJson) return;
    STATE.lastPayloadJson = json;

    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.isolBridge) {
      window.webkit.messageHandlers.isolBridge.postMessage({ type: "state", state: payload });
    }
  }

  function clickElement(el) {
    if (!el) return false;
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true }));
    el.click();
    setTimeout(pushState, 160);
    return true;
  }

  const READER_SELECTOR_MAP = {
    prev: ".ebook-toolbar .previous",
    next: ".ebook-toolbar .next",
    home: ".ebook-toolbar .home",
    toc: ".ebook-toolbar .toc_btn",
    zoomIn: ".ebook-toolbar .zoom-in-button",
    zoomOut: ".ebook-toolbar .zoom-out-button",
    fitWidth: ".ebook-toolbar .zoom_btn",
    toggleSpread: ".ebook-toolbar .spreadpage_btn",
    toggleLanguage: ".ebook-toolbar .language_btn",
    viewOptions: ".ebook-toolbar .view",
    notepad: ".ebook-toolbar .insert_btn",
    otherTools: ".ebook-toolbar .othertools_btn",
    mdm: ".ebook-toolbar .mdm_btn",
    pointer: ".ebk-drawing-toolbar .pointer",
    highlighter: ".ebk-drawing-toolbar .highlighter",
    drawpen: ".ebk-drawing-toolbar .drawpen",
    line: ".ebk-drawing-toolbar .line",
    dottedline: ".ebk-drawing-toolbar .dottedline",
    text: ".ebk-drawing-toolbar .text",
    undo: ".ebk-drawing-toolbar .undo",
    redo: ".ebk-drawing-toolbar .redo",
    delete: ".ebk-drawing-toolbar .delete",
    deleteall: ".ebk-drawing-toolbar .deleteall"
  };

  window.__ISolGlass = {
    setNativeChrome(enabled) {
      STATE.nativeChrome = Boolean(enabled);
      ensureStylesEverywhere();
      setTimeout(pushState, 80);
    },

    setSmartDark(enabled) {
      STATE.smartDark = Boolean(enabled);
      ensureStylesEverywhere();
    },

    submitLogin(username, password) {
      const doc = getMainFrameDoc();
      if (!doc) return false;
      const userEl = doc.getElementById("DashboardLogin-loginUsername");
      const passEl = doc.getElementById("DashboardLogin-loginPassword");
      const btnEl = doc.getElementById("DashboardLogin-loginButton");
      if (!userEl || !passEl || !btnEl) return false;
      userEl.value = String(username || "");
      userEl.dispatchEvent(new Event("input", { bubbles: true }));
      userEl.dispatchEvent(new Event("change", { bubbles: true }));
      passEl.value = String(password || "");
      passEl.dispatchEvent(new Event("input", { bubbles: true }));
      passEl.dispatchEvent(new Event("change", { bubbles: true }));
      return clickElement(btnEl);
    },

    clickLoginForgotPassword() {
      const doc = getMainFrameDoc();
      if (!doc) return false;
      return clickElement(doc.getElementById("DashboardLogin-forgotPwd"));
    },

    selectFilter(kind, filterId) {
      const doc = getMainFrameDoc();
      if (!doc) return false;
      const trigger = doc.getElementById(kind === "grade" ? "Dashboard-level" : "Dashboard-subject");
      if (!trigger) return false;
      trigger.click();
      const menu = doc.getElementById("Dashboard-comboboxMenu");
      if (!menu) return false;
      const items = Array.from(menu.querySelectorAll(".Dashboard-comboboxMenuItem"));
      const target = items.find((i) => (i.getAttribute("data-filter") || "") === String(filterId || ""));
      if (!target) {
        trigger.click();
        return false;
      }
      if (kind === "grade") {
        STATE.currentGradeFilter = String(filterId || "");
      } else {
        STATE.currentSubjectFilter = String(filterId || "");
      }
      target.click();
      setTimeout(() => {
        STATE.lastPayloadJson = "";
        pushState();
      }, 220);
      return true;
    },

    openBook(cellId) {
      const doc = getMainFrameDoc();
      if (!doc) return false;
      const cells = Array.from(doc.querySelectorAll("#Dashboard-wall > .dashboardCell"));
      const target = cells.find((c) => c.id === cellId || c.getAttribute("data-bookuid") === cellId);
      return clickElement(target);
    },

    openChapter(unitId) {
      const doc = getModuleFrameDoc();
      if (!doc) return false;
      const rows = Array.from(doc.querySelectorAll("#EBook_ModuleView-contentBlock > li.unitRow"));
      const target = rows.find((r) => r.id === unitId);
      return clickElement(target);
    },

    openSection(sectionId) {
      const doc = getModuleFrameDoc();
      if (!doc) return false;
      const rows = Array.from(doc.querySelectorAll("#EBook_UnitView-contentBlock > li.sectionRow"));
      const target = rows.find((r) => r.id === sectionId);
      return clickElement(target);
    },

    selectUnitTab(tabTarget) {
      const doc = getModuleFrameDoc();
      if (!doc) return false;
      const tab = doc.querySelector(`#EBook_UnitView-tabContainer li[target="${tabTarget}"]`);
      return clickElement(tab);
    },

    clickDashboard(selector) {
      const doc = getMainFrameDoc();
      if (!doc) return false;
      return clickElement(doc.querySelector(selector));
    },

    clickModule(action) {
      const doc = getModuleFrameDoc();
      if (!doc) return false;
      if (action === "back") {
        if (isVisible(doc.getElementById("EBook_UnitView"))) {
          return clickElement(
            doc.querySelector("#EBook_UnitView-back, #EBook_ModuleView-back")
          );
        }
        return clickElement(doc.getElementById("EBook_ModuleView-back"));
      }
      if (action === "home") {
        if (isVisible(doc.getElementById("EBook_UnitView"))) {
          return clickElement(
            doc.querySelector("#EBook_UnitView-dashboard, #EBook_ModuleView-dashboard")
          );
        }
        return clickElement(doc.getElementById("EBook_ModuleView-dashboard"));
      }
      return false;
    },

    gotoPage(pageStr) {
      const doc = getModuleFrameDoc();
      if (!doc) return false;
      const input = doc.getElementById("EBook_UnitView-gotoTextfield");
      const btn = doc.getElementById("EBook_UnitView-gotoButton");
      if (!input || !btn) return false;
      input.value = String(pageStr || "").trim();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return clickElement(btn);
    },

    readerAction(action) {
      const sel = READER_SELECTOR_MAP[action];
      if (!sel) return false;
      const ok = clickElement(document.querySelector(sel));
      setTimeout(pushState, 280);
      return ok;
    },

    setSpreadMode(wantSpread) {
      if (detectScreen() !== "reader") return false;
      const readerState = collectReaderState();
      if (readerState.isSpread !== Boolean(wantSpread)) {
        const btn = document.querySelector(".ebook-toolbar .spreadpage_btn");
        if (btn) {
          clickElement(btn);
          setTimeout(() => this.fitReaderViewport(), 260);
          return true;
        }
      } else {
        this.fitReaderViewport();
      }
      return false;
    },

    fitReaderViewport() {
      if (detectScreen() !== "reader") return;
      const view = document.querySelector(".content-view.ebook-frame");
      const iframe = view ? view.querySelector("iframe.ebook-main-frame") : null;
      if (iframe) {
        iframe.style.width = "100%";
        iframe.style.height = "100%";
        if (iframe.contentWindow) {
          try {
            iframe.contentWindow.dispatchEvent(new Event("resize"));
          } catch (_) {}
        }
      }
      const fitBtn = document.querySelector(".ebook-toolbar .zoom_btn");
      if (fitBtn) fitBtn.click();
      setTimeout(pushState, 240);
    },

    syncNow() {
      STATE.lastPayloadJson = "";
      pushState();
    }
  };

  const observer = new MutationObserver(() => {
    pushState();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-visible", "class", "style", "src"]
  });

  window.addEventListener("load", () => {
    ensureStylesEverywhere();
    pushState();
  });

  setInterval(pushState, 500);
  ensureStylesEverywhere();
  pushState();
})();

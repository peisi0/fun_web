(() => {
  if (window.__ISolGlassInitialized) return;
  window.__ISolGlassInitialized = true;

  const STATE = {
    nativeChrome: true,
    smartDark: false,
    searchQuery: "",
    lastPayloadJson: ""
  };

  const MAIN_CSS = `
    html, body {
      -webkit-tap-highlight-color: transparent;
      overscroll-behavior: none;
    }

    /* Hide legacy web reader toolbars while preserving DOM measurability & clickability */
    html.isol-glass-native-chrome .ebook-toolbar {
      opacity: 0 !important;
      pointer-events: none !important;
      visibility: hidden !important;
      transform: translateY(160%) !important;
      transition: transform 0.25s ease, opacity 0.2s ease !important;
    }

    html.isol-glass-native-chrome .ebk-drawing-toolbar {
      opacity: 0 !important;
      pointer-events: none !important;
      visibility: hidden !important;
      transform: translateX(140%) !important;
      transition: transform 0.25s ease, opacity 0.2s ease !important;
    }

    /* Expand reader frame edge-to-edge when bottom web toolbar is replaced by Liquid Glass */
    html.isol-glass-native-chrome .content-view.ebook-frame,
    html.isol-glass-native-chrome .content-view.ebook-frame .ebook-main-frame {
      height: 100% !important;
      max-height: 100% !important;
      bottom: 0 !important;
    }

    /* Keep web popups, TOC overlays, and Abacus dialogs floating cleanly above glass chrome */
    .ebook-toc,
    #AbacusWindowDialog,
    .modal,
    .modal-backdrop {
      z-index: 99990 !important;
    }

    .ebook-toc {
      border-radius: 20px !important;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.24) !important;
      backdrop-filter: blur(18px) !important;
      -webkit-backdrop-filter: blur(18px) !important;
    }
  `;

  const IFRAME_CSS = `
    body, button, input, select, textarea {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang TC", "Helvetica Neue", sans-serif !important;
    }

    /* Login View Polish */
    #Dashboard-LoginView {
      background: linear-gradient(155deg, #0D223E 0%, #154E53 52%, #2F9B66 100%) !important;
    }

    #DashboardLogin-header {
      background: rgba(8, 18, 34, 0.45) !important;
      backdrop-filter: blur(18px) !important;
      -webkit-backdrop-filter: blur(18px) !important;
      border-bottom: 1px solid rgba(255, 255, 255, 0.14) !important;
    }

    #DashboardLogin-loginUsername,
    #DashboardLogin-loginPassword {
      background: rgba(255, 255, 255, 0.18) !important;
      border: 1px solid rgba(255, 255, 255, 0.34) !important;
      color: #FFFFFF !important;
      backdrop-filter: blur(14px) !important;
      -webkit-backdrop-filter: blur(14px) !important;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.14) !important;
    }

    #DashboardLogin-loginUsername::placeholder,
    #DashboardLogin-loginPassword::placeholder {
      color: rgba(255, 255, 255, 0.78) !important;
    }

    #DashboardLogin-loginButton.loginButton {
      background: rgba(255, 255, 255, 0.22) !important;
      border: 1.5px solid rgba(255, 255, 255, 0.75) !important;
      backdrop-filter: blur(12px) !important;
      -webkit-backdrop-filter: blur(12px) !important;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18) !important;
      transition: transform 0.16s ease !important;
    }

    #DashboardLogin-loginButton.loginButton:active {
      transform: scale(0.93) !important;
    }

    #DashboardLogin-forgotPwd {
      color: rgba(255, 255, 255, 0.90) !important;
    }

    /* Bookshelf View Polish */
    #Dashboard {
      background: linear-gradient(180deg, #EEF3F7 0%, #F7F9FC 100%) !important;
    }

    html.isol-glass-native-chrome #Dashboard-header {
      opacity: 0.01 !important;
      pointer-events: none !important;
      height: 76px !important;
    }

    html.isol-glass-native-chrome #Dashboard-wall {
      padding-top: 12px !important;
    }

    .dashboardCell {
      border-radius: 18px !important;
      overflow: hidden !important;
      box-shadow: 0 10px 26px rgba(15, 32, 54, 0.12) !important;
      transition: transform 0.2s ease, box-shadow 0.2s ease !important;
    }

    .dashboardCell:active {
      transform: scale(0.96) !important;
    }

    .dashboardCell.isol-search-hidden {
      display: none !important;
    }

    #Dashboard-comboboxMenu {
      border-radius: 18px !important;
      background: rgba(255, 255, 255, 0.88) !important;
      backdrop-filter: blur(22px) !important;
      -webkit-backdrop-filter: blur(22px) !important;
      box-shadow: 0 16px 40px rgba(15, 28, 46, 0.20) !important;
      border: 1px solid rgba(255, 255, 255, 0.65) !important;
      z-index: 99995 !important;
    }

    /* Chapters & Units Views Polish */
    #EBook_ModuleView,
    #EBook_UnitView {
      background: #F4F7FA !important;
    }

    html.isol-glass-native-chrome #EBook_ModuleView-header,
    html.isol-glass-native-chrome #EBook_UnitView-header {
      opacity: 0.01 !important;
      pointer-events: none !important;
      height: 74px !important;
    }

    li.unitRow,
    li.sectionRow {
      border-radius: 14px !important;
      margin: 6px 12px !important;
      background: rgba(255, 255, 255, 0.88) !important;
      box-shadow: 0 3px 12px rgba(15, 32, 54, 0.06) !important;
      border: 1px solid rgba(15, 32, 54, 0.05) !important;
    }

    /* Reader Iframe Smart Dark & Clean Canvas */
    html.isol-glass-smart-dark body,
    html.isol-glass-smart-dark .by-page-viewport {
      background: #101214 !important;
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
    if (!el) return false;
    const style = el.ownerDocument.defaultView
      ? el.ownerDocument.defaultView.getComputedStyle(el)
      : window.getComputedStyle(el);
    if (!style || style.display === "none" || style.visibility === "hidden") return false;
    return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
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

  function ensureStylesEverywhere() {
    injectStyle(document, "isol-glass-main-style", MAIN_CSS);
    const iframes = document.querySelectorAll("iframe");
    for (const iframe of iframes) {
      const doc = safeDoc(iframe);
      if (doc) {
        injectStyle(doc, "isol-glass-iframe-style", IFRAME_CSS);
        const nestedIframes = doc.querySelectorAll("iframe");
        for (const nested of nestedIframes) {
          const nestedDoc = safeDoc(nested);
          if (nestedDoc) {
            injectStyle(nestedDoc, "isol-glass-iframe-style", IFRAME_CSS);
          }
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

  function detectScreen() {
    const activeView = getActiveContentView();
    if (!activeView) return "loading";

    if (activeView.classList.contains("ebook-frame")) {
      return "reader";
    }

    if (activeView.classList.contains("module-frame")) {
      const doc = getModuleFrameDoc();
      if (!doc) return "loading";
      const unitView = doc.getElementById("EBook_UnitView");
      if (isVisible(unitView)) return "units";
      const moduleView = doc.getElementById("EBook_ModuleView");
      if (isVisible(moduleView)) return "chapters";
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

  function cleanText(el) {
    if (!el) return "";
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  function collectBookshelfState() {
    const doc = getMainFrameDoc();
    if (!doc) {
      return {
        currentSubject: "",
        currentGrade: "",
        isListView: false,
        bookCount: 0
      };
    }

    const listEl = doc.getElementById("Dashboard-listview");
    const cells = doc.querySelectorAll(".dashboardCell");
    return {
      currentSubject: cleanText(doc.getElementById("Dashboard-subject")),
      currentGrade: cleanText(doc.getElementById("Dashboard-level")),
      isListView: listEl ? listEl.getAttribute("data-status") === "grid" : false,
      bookCount: cells.length
    };
  }

  function collectModuleState() {
    const doc = getModuleFrameDoc();
    if (!doc) {
      return {
        subjectTitle: "",
        bookTitle: "",
        unitTitle: "",
        hasGotoPage: false
      };
    }
    const unitView = doc.getElementById("EBook_UnitView");
    const unitHeading = unitView
      ? unitView.querySelector(".unitTitle, .bookTitle, h1, h2, .headerTitle")
      : null;
    const modHeading = doc.querySelector("#EBook_ModuleView .bookTitle, #EBook_ModuleView h1, #EBook_ModuleView h2");
    return {
      subjectTitle: cleanText(doc.getElementById("EBook_ModuleView-subject")),
      bookTitle: cleanText(modHeading),
      unitTitle: cleanText(unitHeading),
      hasGotoPage: Boolean(doc.getElementById("EBook_UnitView-gotoTextfield"))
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

  function applySearchFilter() {
    const doc = getMainFrameDoc();
    if (!doc) return;
    const q = (STATE.searchQuery || "").trim().toLowerCase();
    const cells = doc.querySelectorAll(".dashboardCell");
    for (const cell of cells) {
      if (!q) {
        cell.classList.remove("isol-search-hidden");
        continue;
      }
      const textParts = [
        cell.textContent || "",
        ...Array.from(cell.querySelectorAll("img")).map((img) => img.alt || img.title || "")
      ];
      const combined = textParts.join(" ").toLowerCase();
      cell.classList.toggle("isol-search-hidden", !combined.includes(q));
    }
  }

  function pushState() {
    ensureStylesEverywhere();
    applySearchFilter();

    const payload = {
      screen: detectScreen(),
      bookshelf: collectBookshelfState(),
      module: collectModuleState(),
      reader: collectReaderState()
    };

    const json = JSON.stringify(payload);
    if (json === STATE.lastPayloadJson) return;
    STATE.lastPayloadJson = json;

    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.isolBridge) {
      window.webkit.messageHandlers.isolBridge.postMessage(payload);
    }
  }

  function clickElement(el) {
    if (!el) return false;
    el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true }));
    el.click();
    setTimeout(pushState, 140);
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

    filterBooks(query) {
      STATE.searchQuery = String(query || "");
      applySearchFilter();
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
        const unitView = doc.getElementById("EBook_UnitView");
        if (isVisible(unitView)) {
          return clickElement(
            doc.querySelector("#EBook_UnitView-back, #EBook_UnitView .backBtn, #EBook_ModuleView-back")
          );
        }
        return clickElement(doc.getElementById("EBook_ModuleView-back"));
      }
      if (action === "home") {
        return clickElement(
          doc.querySelector("#EBook_UnitView-dashboard, #EBook_ModuleView-dashboard")
        );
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
      setTimeout(pushState, 320);
      return ok;
    },

    refitReader() {
      const screen = detectScreen();
      if (screen !== "reader") return;
      const view = document.querySelector(".content-view.ebook-frame");
      const iframe = view ? view.querySelector("iframe.ebook-main-frame") : null;
      if (iframe && iframe.contentWindow) {
        try {
          iframe.contentWindow.dispatchEvent(new Event("resize"));
        } catch (_) {}
      }
      const fitBtn = document.querySelector(".ebook-toolbar .zoom_btn");
      if (fitBtn) {
        fitBtn.click();
      }
      setTimeout(pushState, 220);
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

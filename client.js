window.__ModuleLoader__.load({
  id: "dsh-docx-superdoc-preview",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;

    const React = require("react");
    const { useCallback, useEffect, useRef, useState } = React;
    const h = React.createElement;

    const NS = "docxSuperdocPreview";
    const VIEW_ID = "docx-superdoc-preview";
    const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    /**
     * Relative URLs are used: the 2.10 build is served by the Host and its
     * requests stay on whatever origin the page itself uses. (2.40 needed the
     * absolute `__DSH_TRANSPORT__.streamBaseUrl`; keep that for later work.)
     */
    function apiBase() {
      return "";
    }
    function assetBase() { return apiBase() + "/docx-superdoc/assets"; }
    function engineBase() { return apiBase() + "/docx-superdoc/engine"; }

    const zh = {
      title: "Word（可编辑）",
      loading: "正在打开文档…",
      save: "保存",
      saving: "保存中…",
      saved: "已保存",
      unsaved: "有未保存修改",
      failed: "保存失败",
      retry: "重试",
      error: "无法打开该文档",
      editorFailed: "编辑器启动失败",
      fitWidth: "适应宽度",
      actualSize: "100%",
    };
    const en = {
      title: "Word (editable)",
      loading: "Opening document…",
      save: "Save",
      saving: "Saving…",
      saved: "Saved",
      unsaved: "Unsaved changes",
      failed: "Save failed",
      retry: "Retry",
      error: "Could not open this document",
      editorFailed: "The editor failed to start",
      fitWidth: "Fit width",
      actualSize: "100%",
    };

    function systemPrefersChinese() {
      return String(navigator.language || "zh").toLowerCase().startsWith("zh");
    }

    function fallbackT(key) {
      const dict = systemPrefersChinese() ? zh : en;
      return dict[key] || key;
    }

    /** Parse a dsh-resource file address into a session id + workspace-relative path. */
    function parseAddress(address) {
      try {
        const url = new URL(address);
        const segs = url.pathname.split("/").filter((s) => s !== "").map((s) => decodeURIComponent(s));
        if (segs[0] === "session" && segs.length >= 3 && segs[1] !== "") {
          return { sessionId: segs[1], path: segs.slice(2).join("/") };
        }
        return null;
      } catch (error) {
        return null;
      }
    }

    function readUrl(sessionId, path) {
      return apiBase() + "/docx-superdoc/file?" + new URLSearchParams({ sessionId: sessionId, path: path }).toString();
    }

    function saveUrl(sessionId, path) {
      return apiBase() + "/docx-superdoc/save?" + new URLSearchParams({ sessionId: sessionId, path: path }).toString();
    }

    let infoPromise;
    function fetchInfo() {
      if (infoPromise === undefined) {
        infoPromise = fetch(apiBase() + "/docx-superdoc/info")
          .then(async (response) => {
            const info = await response.json();
            if (!response.ok || info.ok !== true || typeof info.v !== "string") {
              throw new Error("SuperDoc host route unavailable");
            }
            return info;
          })
          .catch((error) => {
            infoPromise = undefined;
            throw error;
          });
      }
      return infoPromise;
    }

    let stylesheetDone = false;
    /**
     * Inject the editor stylesheet as a <style> element instead of a <link>:
     * under the desktop shell's `dsh-app://` document a cross-scheme <link>
     * is dropped without an error, which left the toolbar icons unstyled and
     * huge. Fetching the same-origin text and inlining it always applies.
     */
    function ensureStylesheet(version) {
      if (stylesheetDone) return;
      stylesheetDone = true;
      const url = assetBase() + "/superdoc.min.css?v=" + encodeURIComponent(version);
      fetch(url, { cache: "force-cache" })
        .then((response) => (response.ok ? response.text() : ""))
        .then((css) => {
          if (typeof css !== "string" || css === "") return;
          const style = document.createElement("style");
          style.dataset.dshDocxSuperdoc = "true";
          style.textContent = css;
          document.head.appendChild(style);
        })
        .catch(() => {});
    }

    let layoutDone = false;
    const LAYOUT_CSS = [
      ".dsh-docx-superdoc { container-type: inline-size; }",
      ".dsh-docx-superdoc .superdoc--contained { justify-content: center; }",
      ".dsh-docx-superdoc .superdoc--contained .superdoc__layers,",
      ".dsh-docx-superdoc .superdoc--contained .superdoc__document,",
      ".dsh-docx-superdoc .superdoc--contained .superdoc__sub-document { min-width: 0; max-width: 100%; }",
      ".dsh-docx-superdoc .superdoc--contained .superdoc__sub-document { padding: 24px 0 64px; }",
      ".dsh-docx-superdoc .superdoc__tools { right: calc(-1 * min(25px, (100cqw - 100%) / 2)) !important; }",
      ".sd-toolbar-icon__icon svg { fill: currentColor; pointer-events: none; display: block; height: 100%; }",
      // Inline OMML: the engine paints each equation as an inline-block with
      // `vertical-align: middle` plus a layout-derived min-height, which makes
      // formulas sit below the text baseline while the surrounding unit text
      // keeps the text baseline (the "formula low, unit high" symptom) and
      // lets tall sub/superscript boxes stretch the line. Restore baseline
      // alignment and stop the box from reserving extra height. Also clear
      // the inherited paragraph first-line indent: a paragraph with
      // `w:ind w:firstLine="420"` made every inline-block equation inherit
      // 28 px text-indent *inside its own box*, producing a large gap before
      // each symbol and pushing the glyphs into the following text.
      ".dsh-docx-superdoc .sd-math { vertical-align: baseline !important; min-height: 0 !important; min-width: 0 !important; width: auto !important; max-width: none !important; margin: 0 !important; padding: 0 !important; line-height: 1.15; text-indent: 0 !important; }",
      ".dsh-docx-superdoc .sd-math math { margin: 0 !important; padding: 0 !important; }",
      // Justified paragraphs containing inline OMML: the engine computes a
      // negative word-spacing to squeeze the line into its measured width.
      // With only one ordinary space on the line that space can become
      // extremely negative (e.g. -71px), pulling the following text back on
      // top of the equation. Neutralise that negative spacing; then apply a
      // small, fixed horizontal condensation so the now-uncompressed line
      // still ends inside the page instead of being clipped at the margin.
      ".dsh-docx-superdoc .superdoc-line[style*='word-spacing: -']:has(.sd-math) { word-spacing: 0 !important; transform: scaleX(0.94); transform-origin: left top; }",
      // Add a visible localized label after the host document preview's round
      // reload icon, scoped to the viewers registered by this plugin. The
      // icon/button and its click behaviour still belong to the host; only its
      // width and the visible trailing text are adjusted.
      `[data-document-preview="${VIEW_ID}"] [data-textpreview-tool="reload"] { width: auto !important; padding: 6px 7px !important; gap: 3px; }`,
      `[data-document-preview="${VIEW_ID}"] [data-textpreview-tool="reload"]::after { content: "${systemPrefersChinese() ? "重载" : "Reload"}"; font-size: 12px; line-height: 1; white-space: nowrap; }`,
    ].join("\n");

    function ensureLayoutCss() {
      if (layoutDone) return;
      if (document.querySelector("style[data-dsh-docx-superdoc-layout]") !== null) {
        layoutDone = true;
        return;
      }
      const style = document.createElement("style");
      style.dataset.dshDocxSuperdocLayout = "true";
      style.textContent = LAYOUT_CSS;
      document.head.appendChild(style);
      layoutDone = true;
    }

    let scriptPromise;
    /** Version of the SuperDoc global currently on the page (undefined until we load one). */
    let loadedVersion;
    /** Version currently being loaded through `scriptPromise`. */
    let loadingVersion;
    function superdocClass() {
      const ns = globalThis.SuperDoc;
      if (typeof ns === "function") return ns;
      if (ns !== null && typeof ns === "object") {
        const inner = ns.SuperDoc || ns.default;
        if (typeof inner === "function") return inner;
      }
      return undefined;
    }
    /**
     * The module can be hot-replaced while its injected SuperDoc <script>
     * (and global) stays alive. Remember which build the live script carries
     * in the DOM so a hot-replaced module reuses it instead of injecting a
     * second copy (duplicate Yjs/Konva breaks initialization).
     */
    function existingLoadedVersion() {
      const scripts = document.querySelectorAll("script[data-dsh-docx-superdoc-version]");
      if (scripts.length > 0) {
        const value = scripts[scripts.length - 1].getAttribute("data-dsh-docx-superdoc-version");
        if (value) return value;
      }
      const legacyScripts = document.querySelectorAll('script[src*="/docx-superdoc/assets/superdoc.min.js"]');
      if (legacyScripts.length > 0) {
        const last = legacyScripts[legacyScripts.length - 1];
        try {
          const value = new URL(last.src, location.href).searchParams.get("v");
          if (value) return value;
        } catch (error) {}
      }
      return undefined;
    }

    function loadSuperDoc(version) {
      if (typeof globalThis.SUPERDOC_ENGINE_CDN_BASE_URL !== "string") {
        globalThis.SUPERDOC_ENGINE_CDN_BASE_URL = engineBase();
      }
      ensureLayoutCss();
      const existing = superdocClass();
      if (existing !== undefined) {
        const known = loadedVersion !== undefined ? loadedVersion : existingLoadedVersion();
        if (known === version) {
          loadedVersion = version;
          return Promise.resolve(existing);
        }
      }
      if (scriptPromise !== undefined && loadingVersion === version) return scriptPromise;
      // A global left behind by an older build must not be reused with a newer
      // engine: reload the script for the version the host reports.
      ensureStylesheet(version);
      loadingVersion = version;
      scriptPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = assetBase() + "/superdoc.min.js?v=" + encodeURIComponent(version);
        script.async = true;
        let settled = false;
        const timer = window.setTimeout(() => {
          if (settled) return;
          settled = true;
          reject(new Error("timeout loading SuperDoc"));
        }, 60000);
        script.addEventListener("load", () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          const ctor = superdocClass();
          if (ctor === undefined) {
            reject(new Error("SuperDoc global missing"));
            return;
          }
          loadedVersion = version;
          script.setAttribute("data-dsh-docx-superdoc-version", version);
          resolve(ctor);
        });
        script.addEventListener("error", () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          script.remove();
          reject(new Error("failed to load SuperDoc"));
        });
        document.head.appendChild(script);
      });
      scriptPromise.catch(() => { scriptPromise = undefined; });
      return scriptPromise;
    }

    /**
     * SuperDoc 2.10's built-in context menu labels are English-only. The
     * document editor should follow the system language; map the built-in
     * item ids when the OS locale is Chinese. Unknown/custom items and all
     * menu callbacks, panels and disabled states stay untouched.
     */
    const CONTEXT_MENU_ZH = {
      "accept-change": "接受修订",
      "reject-change": "拒绝修订",
      "comment": "添加批注",
      "cut": "剪切",
      "copy": "复制",
      "paste": "粘贴",
      "undo": "撤销",
      "redo": "重做",
      "insert-link": "插入链接",
      "insert-table": "插入表格",
      "insert-footnote": "插入脚注",
      "update-table-of-contents": "更新目录",
      "insert-text-ai": "插入文本",
      "edit-table": "编辑表格",
      "table-properties": "表格属性…",
      "cell-background": "单元格底纹",
      "list-restart-numbering": "重新开始编号",
      "list-continue-numbering": "继续编号",
      "list-decrease-indent": "减少缩进",
      "list-increase-indent": "增加缩进",
    };
    function contextMenuLocalization() {
      if (!systemPrefersChinese()) return undefined;
      return {
        menuProvider(_context, sections) {
          return sections.map((section) => ({
            ...section,
            items: section.items.map((item) => {
              const label = CONTEXT_MENU_ZH[item.id];
              return label === undefined ? item : { ...item, label };
            }),
          }));
        },
      };
    }

    const headerStyle = {
      display: "flex",
      alignItems: "center",
      justifyContent: "flex-end",
      gap: "8px",
      padding: "6px 8px",
      flex: "0 0 auto",
    };
    const hintStyle = { fontSize: "12px", opacity: 0.7, whiteSpace: "nowrap" };
    const saveStyle = { fontSize: "12px", padding: "2px 10px", cursor: "pointer" };
    const errorStyle = {
      position: "absolute",
      inset: "48px 12px auto 12px",
      padding: "10px 12px",
      borderRadius: "6px",
      background: "rgba(200, 60, 60, 0.12)",
      color: "inherit",
      fontSize: "12px",
    };

    function Body(props) {
      const tr = typeof props.t === "function" ? props.t : fallbackT;
      // The slot runtime may hand out a fresh translator on every render.
      // Keep it in a ref so the document-loading effect only re-runs when the
      // document itself changes, not on every parent re-render.
      const trRef = useRef(tr);
      trRef.current = tr;
      const { content, resourceAddress } = props;
      const request = content !== undefined && content.kind === "renderer" ? content : undefined;
      const [phase, setPhase] = useState({ kind: "loading" });
      const [save, setSave] = useState({ kind: "clean" });
      const hostRef = useRef(null);
      const toolbarRef = useRef(null);
      const instanceRef = useRef(null);
      const dirtyRef = useRef(false);
      const savingRef = useRef(false);
      const target = parseAddress(resourceAddress);

      useEffect(() => {
        if (request === undefined) return undefined;
        const t = trRef.current;
        const host = hostRef.current;
        const toolbar = toolbarRef.current;
        if (host === null || toolbar === null) return undefined;
        let cancelled = false;
        instanceRef.current = null;
        dirtyRef.current = false;
        setSave({ kind: "clean" });
        setPhase({ kind: "loading" });

        const run = async () => {
          try {
            const file = parseAddress(resourceAddress);
            if (file === null) throw new Error(t("error"));
            const info = await fetchInfo();
            if (cancelled) return;
            const Ctor = await loadSuperDoc(info.v);
            if (cancelled) return;
            const response = await fetch(readUrl(file.sessionId, file.path), { cache: "no-cache" });
            if (!response.ok) throw new Error("HTTP " + String(response.status));
            const bytes = await response.arrayBuffer();
            if (cancelled) return;
            const blob = new Blob([bytes], { type: DOCX_MIME });
            const instance = new Ctor({
              selector: host,
              toolbar: toolbar,
              ui: { toolbar: { container: toolbar, responsiveToContainer: true }, contextMenu: contextMenuLocalization() },
              user: { name: "User" },
              document: blob,
              documentMode: "editing",
              contained: true,
              zoom: { mode: "manual", value: 100 },
              telemetry: { enabled: false },
              workerStartupTimeoutMs: 60000,
              onReady: () => { if (!cancelled) setPhase({ kind: "ready" }); },
              onEditorUpdate: () => {
                if (cancelled) return;
                dirtyRef.current = true;
                setSave({ kind: "unsaved" });
              },
              onContentError: () => { if (!cancelled) setPhase({ kind: "error", message: t("editorFailed") }); },
              onException: () => { if (!cancelled) setPhase({ kind: "error", message: t("editorFailed") }); },
            });
            if (cancelled) {
              try { instance.destroy(); } catch (error) {}
              return;
            }
            instanceRef.current = instance;
            request.loaded("superdoc-" + String(blob.size));
          } catch (error) {
            if (cancelled) return;
            setPhase({ kind: "error", message: error instanceof Error ? error.message : String(error) });
            request.failed();
          }
        };

        void run();

        return () => {
          cancelled = true;
          const instance = instanceRef.current;
          instanceRef.current = null;
          try { if (instance !== null) instance.destroy(); } catch (error) {}
        };
      }, [resourceAddress, request === undefined ? undefined : request.revision]);

      const applyFit = useCallback(() => {
        const host = hostRef.current;
        const instance = instanceRef.current;
        if (host === null || instance === null) return;
        const scroller = host.querySelector(".superdoc__sub-document");
        const pages = host.querySelectorAll(".superdoc-page");
        if (!(scroller instanceof HTMLElement) || pages.length === 0) return;
        const zoom = typeof instance.getZoom === "function" ? instance.getZoom() : 100;
        const scale = zoom > 0 ? zoom / 100 : 1;
        let natural = 0;
        pages.forEach((page) => {
          const width = page.getBoundingClientRect().width / scale;
          if (width > natural) natural = width;
        });
        if (!(natural > 0) || !(scroller.clientWidth > 0)) return;
        const fitted = Math.max(10, Math.min(100, Math.floor((scroller.clientWidth / natural) * 100)));
        if (Math.round(scale * 100) !== fitted && typeof instance.setZoom === "function") {
          instance.setZoom(fitted);
        }
      }, []);

      // Fit-to-width runs after the engine paints its first pages.
      useEffect(() => {
        if (phase.kind !== "ready") return undefined;
        let attempts = 0;
        let timer = 0;
        const attempt = () => {
          attempts += 1;
          const host = hostRef.current;
          if (host !== null && host.querySelector(".superdoc-page") !== null) {
            applyFit();
            return;
          }
          if (attempts < 40) timer = window.setTimeout(attempt, 100);
        };
        timer = window.setTimeout(attempt, 0);
        const host = hostRef.current;
        if (host === null) return () => { window.clearTimeout(timer); };
        let raf = 0;
        const onResize = () => {
          window.cancelAnimationFrame(raf);
          raf = window.requestAnimationFrame(() => { applyFit(); });
        };
        const observer = new ResizeObserver(onResize);
        observer.observe(host);
        return () => {
          window.clearTimeout(timer);
          window.cancelAnimationFrame(raf);
          observer.disconnect();
        };
      }, [phase.kind, applyFit]);

      const doSave = useCallback(async () => {
        if (savingRef.current) return;
        const instance = instanceRef.current;
        const file = parseAddress(resourceAddress);
        if (instance === null || file === null) return;
        savingRef.current = true;
        dirtyRef.current = false;
        setSave({ kind: "saving" });
        try {
          const exported = await instance.export({ exportType: ["docx"], triggerDownload: false });
          if (!(exported instanceof Blob)) throw new Error(tr("failed"));
          // This plugin's own save route accepts the session-relative path and
          // resolves it against the session cwd before the atomic write.
          const response = await fetch(saveUrl(file.sessionId, file.path), { method: "PUT", body: exported });
          const data = await response.json().catch(() => null);
          if (!response.ok || data === null || data.ok !== true) {
            throw new Error((data !== null && data.error !== undefined && data.error.message) || ("HTTP " + String(response.status)));
          }
          setSave(dirtyRef.current ? { kind: "unsaved" } : { kind: "saved" });
        } catch (error) {
          setSave({ kind: "failed", message: error instanceof Error ? error.message : String(error) });
        } finally {
          savingRef.current = false;
        }
      }, [resourceAddress, tr, request]);

      if (request === undefined) return null;

      const hint = save.kind === "saving"
        ? tr("saving")
        : save.kind === "saved"
          ? tr("saved")
          : save.kind === "unsaved"
            ? tr("unsaved")
            : save.kind === "failed"
              ? tr("failed") + ": " + save.message
              : phase.kind === "loading"
                ? tr("loading")
                : "";

      return h("div", {
        className: "dsh-docx-superdoc",
        style: { position: "relative", display: "flex", flexDirection: "column", width: "100%", height: "100%", minHeight: 0 },
      },
        h("div", { style: headerStyle },
          h("span", { style: hintStyle }, hint),
          h("button", {
            type: "button",
            style: saveStyle,
            disabled: save.kind === "saving" || save.kind === "saved" || save.kind === "clean",
            onClick: () => { void doSave(); },
          }, tr("save"))
        ),
        h("div", { ref: toolbarRef, style: { flex: "0 0 auto" } }),
        h("div", { ref: hostRef, style: { flex: "1 1 auto", minHeight: 0, overflow: "auto" } }),
        phase.kind === "error" ? h("div", { style: errorStyle }, phase.message) : null
      );
    }

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh: zh, en: en }));
      const t = ctx.locale.bind(NS);
      ctx.effect(() => ctx.documentPreviews.register({
        id: VIEW_ID,
        extensions: ["docx"],
        binaryExtensions: ["docx"],
        priority: "extension",
        title: () => t("title"),
        loading: "renderer",
        wrap: false,
      }));
      ctx.effect(() => ctx.slots.inject("sidebar.right.tab.document", () => ctx.slots.register({
        name: "sidebar.right.tab.document",
        key: VIEW_ID,
        locale: NS,
        inject: (sessionId) => ({ sessionId: sessionId }),
      }, Body)));
    }

    exports.apply = apply;
    exports.inject = ["documentPreviews", "slots", "locale"];
    exports.ViewBody = Body;
    return module.exports;
  }
});

/* Zeta Space docs: language detection, manual switching and Markdown rendering.
   Everything is served from this site's own origin: Markdown and screenshots come from
   content/ (kept in sync by docs/sync-content.mjs), Mermaid is loaded on demand. */
(function () {
  'use strict';

  var REPO = 'https://github.com/ZetaOvO/Zeta-Space';
  var BRANCH = 'main';
  var STORAGE_KEY = 'zeta-space:lang';
  var DEFAULT_LANG = 'en';

  var DOCS = [
    { id: 'readme', zh: 'README.md', en: 'README.en.md', title: { zh: '首页', en: 'Home' } },
    { id: 'install', zh: 'INSTALL.md', en: 'INSTALL.en.md', title: { zh: '安装指南', en: 'Installation' } },
    { id: 'dlss5', zh: 'DLSS5使用说明.md', en: 'DLSS5-GUIDE.en.md', title: { zh: '画质设置', en: 'Quality settings' } },
    { id: 'technical', zh: 'TECHNICAL.md', en: 'TECHNICAL.en.md', title: { zh: '技术路线', en: 'Technical overview' } },
    { id: 'adaptation', zh: 'ADAPTATION.md', en: 'ADAPTATION.en.md', title: { zh: '适配手记', en: 'Adaptation notes' } },
    { id: 'scope', zh: 'SCOPE.md', en: 'SCOPE.en.md', title: { zh: '来源与许可', en: 'Sources and licenses' } }
  ];

  var STRINGS = {
    zh: {
      docs: '文档', navLabel: '文档', langLabel: '语言', skip: '跳到正文',
      loading: '正在加载文档…', errorTitle: '无法加载这篇文档。',
      errorHint: '请检查网络连接后刷新页面，或者直接在 GitHub 上阅读：',
      footer: '文档内容以仓库中的 Markdown 为准'
    },
    en: {
      docs: 'Docs', navLabel: 'Documentation', langLabel: 'Language', skip: 'Skip to content',
      loading: 'Loading document…', errorTitle: 'This document could not be loaded.',
      errorHint: 'Check your connection and reload the page, or read it directly on GitHub:',
      footer: 'The Markdown files in the repository are the source of truth.'
    }
  };

  /* ---------- pure helpers (also exported for tests) ---------- */

  function normalizeLang(value) {
    if (!value) return null;
    var v = String(value).trim().toLowerCase().split(/[;,\s]/)[0];
    if (v === 'zh' || v.indexOf('zh-') === 0 || v.indexOf('zh_') === 0) return 'zh';
    if (v === 'en' || v.indexOf('en-') === 0 || v.indexOf('en_') === 0) return 'en';
    return null;
  }

  // First supported language in the user's preference list; unsupported ones are skipped.
  function browserLang(nav) {
    nav = nav || {};
    var list = (nav.languages && nav.languages.length) ? nav.languages : [nav.language];
    for (var i = 0; i < list.length; i++) {
      var hit = normalizeLang(list[i]);
      if (hit) return hit;
    }
    return DEFAULT_LANG;
  }

  // Priority: explicit ?lang= in the URL, then a previous manual choice, then the browser language.
  function detectLanguage(search, stored, nav) {
    var fromUrl = normalizeLang(new URLSearchParams(search || '').get('lang'));
    if (fromUrl) return { lang: fromUrl, pinned: true };
    var saved = normalizeLang(stored);
    if (saved) return { lang: saved, pinned: true };
    return { lang: browserLang(nav), pinned: false };
  }

  // GitHub-style heading ids, so links such as README.md#install-and-play keep working.
  function slugify(text) {
    return String(text).trim().toLowerCase()
      .replace(/[^\p{L}\p{N}\p{M}\p{Pc}\- ]/gu, '')
      .replace(/ /g, '-');
  }

  function findDocByFile(path) {
    for (var i = 0; i < DOCS.length; i++) {
      if (DOCS[i].zh === path) return { doc: DOCS[i], lang: 'zh' };
      if (DOCS[i].en === path) return { doc: DOCS[i], lang: 'en' };
    }
    return null;
  }

  function getDoc(id) {
    for (var i = 0; i < DOCS.length; i++) if (DOCS[i].id === id) return DOCS[i];
    return DOCS[0];
  }

  function docHref(docId, lang, pinned, hash) {
    var q = new URLSearchParams();
    q.set('doc', docId);
    if (pinned) q.set('lang', lang);
    return '?' + q.toString() + (hash ? '#' + hash : '');
  }

  function encodePath(path) {
    return path.split('/').map(encodeURIComponent).join('/');
  }

  var api = {
    DOCS: DOCS, STRINGS: STRINGS, normalizeLang: normalizeLang, browserLang: browserLang,
    detectLanguage: detectLanguage, slugify: slugify, findDocByFile: findDocByFile,
    docHref: docHref, encodePath: encodePath, getDoc: getDoc
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (typeof document === 'undefined') return;

  /* ---------- DOM side ---------- */

  var docEl = document.documentElement;
  var article = document.getElementById('content');
  var nav = document.querySelector('[data-nav]');
  var switcher = document.querySelector('[data-lang-switch]');
  var brand = document.querySelector('[data-doc-home]');

  // Same-origin copies of the Markdown files and screenshots (see docs/sync-content.mjs).
  var CONTENT_BASE = new URL('content/', location.href).href;
  var MERMAID_SRC = new URL('assets/mermaid.min.js', location.href).href;

  var state = { lang: DEFAULT_LANG, pinned: false, doc: DOCS[0] };
  var cache = Object.create(null);
  var renderToken = 0;
  var mermaidLoading = null;

  function storedLang() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
  }

  function saveLang(lang) {
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
  }

  function loadMarkdown(file) {
    if (!cache[file]) {
      cache[file] = fetch(new URL(file, CONTENT_BASE).href, { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.text();
      });
      cache[file].catch(function () { delete cache[file]; });
    }
    return cache[file];
  }

  function applyChrome() {
    var t = STRINGS[state.lang];
    docEl.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
    document.title = state.doc.title[state.lang] + ' · Zeta Space';
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      var key = el.getAttribute('data-i18n');
      if (t[key]) el.textContent = t[key];
    });
    nav.setAttribute('aria-label', t.navLabel);
    switcher.setAttribute('aria-label', t.langLabel);
    brand.setAttribute('href', docHref('readme', state.lang, state.pinned));
    Array.prototype.forEach.call(switcher.querySelectorAll('button[data-lang]'), function (btn) {
      btn.setAttribute('aria-pressed', btn.getAttribute('data-lang') === state.lang ? 'true' : 'false');
    });
    nav.textContent = '';
    DOCS.forEach(function (doc) {
      var a = document.createElement('a');
      a.href = docHref(doc.id, state.lang, state.pinned);
      a.textContent = doc.title[state.lang];
      if (doc.id === state.doc.id) a.setAttribute('aria-current', 'page');
      nav.appendChild(a);
    });
  }

  function buildArticle(md, lang) {
    var tpl = document.createElement('template');
    tpl.innerHTML = window.marked.parse(md, { gfm: true });
    var root = tpl.content;

    // The Markdown files carry their own "English · 简体中文" line for GitHub; the site header has the switch.
    var switchLine = /^(简体中文|English)\s*·\s*(简体中文|English)$/;
    Array.prototype.slice.call(root.children).forEach(function (el) {
      if (el.tagName === 'P' && switchLine.test(el.textContent.trim())) el.remove();
    });

    var seen = Object.create(null);
    Array.prototype.forEach.call(root.querySelectorAll('h1,h2,h3,h4,h5,h6'), function (h) {
      var base = slugify(h.textContent) || 'section';
      var id = base, n = 1;
      while (seen[id]) id = base + '-' + (n++);
      seen[id] = true;
      h.id = id;
    });

    Array.prototype.forEach.call(root.querySelectorAll('a[href]'), function (a) { rewriteLink(a, lang); });
    Array.prototype.forEach.call(root.querySelectorAll('img[src]'), function (img, index) {
      var src = img.getAttribute('src') || '';
      if (/^(https?:|data:)/i.test(src) || src.indexOf('//') === 0) return;
      img.setAttribute('src', new URL(src, CONTENT_BASE).href);
      img.setAttribute('decoding', 'async');
      // The first image is the hero banner: load it right away, defer the rest.
      if (index === 0) img.setAttribute('fetchpriority', 'high');
      else img.setAttribute('loading', 'lazy');
    });
    // Wide tables scroll sideways instead of being squeezed on phones.
    Array.prototype.forEach.call(root.querySelectorAll('table'), function (table) {
      var wrap = document.createElement('div');
      wrap.className = 'table-scroll';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
    return tpl.content;
  }

  function rewriteLink(a, lang) {
    var href = a.getAttribute('href') || '';
    if (!href) return;
    if (/^https?:/i.test(href)) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      return;
    }
    if (href.charAt(0) === '#' || /^(mailto:|tel:)/i.test(href) || href.indexOf('//') === 0) return;

    var cut = href.indexOf('#');
    var rawPath = cut >= 0 ? href.slice(0, cut) : href;
    var hash = cut >= 0 ? href.slice(cut + 1) : '';
    var path = rawPath;
    try { path = decodeURIComponent(rawPath); } catch (e) {}
    try { hash = decodeURIComponent(hash); } catch (e) {}
    if (path.indexOf('./') === 0) path = path.slice(2);

    var target = findDocByFile(path);
    if (target) {
      var sameLang = target.lang === lang;
      a.setAttribute('href', docHref(target.doc.id, target.lang, sameLang ? state.pinned : true, hash));
      if (!sameLang) a.setAttribute('hreflang', target.lang === 'zh' ? 'zh-CN' : 'en');
      return;
    }
    // Everything else lives in the repository: link to the file on GitHub.
    a.setAttribute('href', REPO + '/blob/' + BRANCH + '/' + encodePath(path) + (hash ? '#' + hash : ''));
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  }

  function showMessage(title, hint, doc) {
    var t = STRINGS[state.lang];
    var box = document.createElement('div');
    box.className = 'state';
    var p = document.createElement('p');
    p.textContent = title;
    box.appendChild(p);
    if (hint) {
      var h = document.createElement('p');
      h.textContent = hint;
      box.appendChild(h);
    }
    if (doc) {
      var link = document.createElement('a');
      link.href = REPO + '/blob/' + BRANCH + '/' + encodePath(doc[state.lang]);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = doc[state.lang] + ' ↗';
      box.appendChild(link);
    }
    article.textContent = '';
    article.appendChild(box);
    return box;
  }

  function render() {
    var token = ++renderToken;
    var lang = state.lang;
    var doc = state.doc;
    applyChrome();
    article.setAttribute('aria-busy', 'true');
    showMessage(STRINGS[lang].loading, null, null);
    loadMarkdown(doc[lang]).then(function (md) {
      if (token !== renderToken) return;
      article.textContent = '';
      article.appendChild(buildArticle(md, lang));
      article.setAttribute('aria-busy', 'false');
      enhanceMermaid();
      scrollToHash();
    }).catch(function (err) {
      if (token !== renderToken) return;
      article.setAttribute('aria-busy', 'false');
      var t = STRINGS[lang];
      showMessage(t.errorTitle, t.errorHint + ' (' + (err && err.message ? err.message : 'error') + ')', doc);
    });
  }

  function scrollToHash() {
    if (!location.hash || location.hash.length < 2) return;
    var id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { id = location.hash.slice(1); }
    var target = document.getElementById(id);
    if (target && article.contains(target)) target.scrollIntoView();
  }

  function enhanceMermaid() {
    var blocks = Array.prototype.slice.call(article.querySelectorAll('pre > code.language-mermaid'));
    if (!blocks.length) return;
    var targets = blocks.map(function (code) {
      var pre = document.createElement('pre');
      pre.className = 'mermaid';
      pre.textContent = code.textContent;
      code.parentNode.replaceWith(pre);
      return pre;
    });
    loadMermaid().then(function (mermaid) {
      mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
      return mermaid.run({ nodes: targets, suppressErrors: true });
    }).catch(function () {
      // Diagram library unavailable: keep the readable definition text in the dashed box.
      targets.forEach(function (pre) { pre.setAttribute('data-fallback', 'true'); });
    });
  }

  // Mermaid (about 2.6 MB) is only downloaded on pages that actually contain a diagram.
  function loadMermaid() {
    if (!mermaidLoading) {
      mermaidLoading = new Promise(function (resolve, reject) {
        var script = document.createElement('script');
        script.src = MERMAID_SRC;
        script.onload = function () { window.mermaid ? resolve(window.mermaid) : reject(new Error('mermaid missing')); };
        script.onerror = function () { mermaidLoading = null; script.remove(); reject(new Error('mermaid failed to load')); };
        document.head.appendChild(script);
      });
    }
    return mermaidLoading;
  }

  function setLanguage(lang, pin) {
    if (lang !== 'zh' && lang !== 'en') return;
    state.lang = lang;
    if (pin) {
      state.pinned = true;
      saveLang(lang);
      var url = new URL(location.href);
      url.searchParams.set('lang', lang);
      history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    }
    render();
  }

  function init() {
    var p = new URLSearchParams(location.search);
    state.doc = getDoc(p.get('doc') || 'readme');
    var detected = detectLanguage(location.search, storedLang(), navigator);
    state.lang = detected.lang;
    state.pinned = detected.pinned;

    switcher.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('button[data-lang]') : null;
      if (!btn) return;
      var next = btn.getAttribute('data-lang');
      if (next === state.lang) return;
      setLanguage(next, true);
    });
    window.addEventListener('hashchange', scrollToHash);
    render();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

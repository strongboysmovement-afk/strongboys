/* Strong Boys multilingual layer
 * UI/public content: cached translations.
 * Private reports and chat: translate only after an explicit per-item click; never cache.
 */
(function () {
  "use strict";
  const SUPABASE_URL = "https://abfqilamcajzdlamrrfs.supabase.co";
  const SUPABASE_KEY = "sb_publishable_aHhBHFnEvuYsnxerEaFywQ_toRHrdZ5";
  const LANGUAGES = [
    { code: "mn", label: "🇲🇳 Монгол" },
    { code: "en", label: "🇬🇧 English" },
    { code: "ru", label: "🇷🇺 Русский" },
    { code: "zh-Hans", label: "🇨🇳 中文" },
    { code: "ko", label: "🇰🇷 한국어" },
    { code: "ja", label: "🇯🇵 日本語" },
    { code: "fr", label: "🇫🇷 Français" },
    { code: "es", label: "🇪🇸 Español" },
    { code: "ar", label: "🇸🇦 العربية" }
  ];
  const UI = {
    mn: { translate: "Орчуулах", original: "Эх хувийг харах", translating: "Орчуулж байна…", consentTitle: "Агуулгыг орчуулах уу?", consentBody: "Хуудасны харагдаж буй нийтэд нээлттэй текст Microsoft Translator үйлчилгээ рүү илгээгдэнэ. Хувийн чат болон тайланг зөвхөн тус бүрийн “Орчуулах” товчийг дарсан үед илгээнэ. Нууц мэдээлэлтэй текстийг орчуулахгүй байхыг зөвлөж байна.", accept: "Зөвшөөрөөд үргэлжлүүлэх", cancel: "Болих", error: "Орчуулга хийх боломжгүй байна." },
    en: { translate: "Translate", original: "Show original", translating: "Translating…", consentTitle: "Translate this content?", consentBody: "Visible public page text will be sent to Microsoft Translator. Private chats and reports are sent only when you click Translate on an individual item. Avoid translating sensitive information.", accept: "Continue", cancel: "Cancel", error: "Translation is unavailable." },
    ru: { translate: "Перевести", original: "Показать оригинал", translating: "Перевод…", consentTitle: "Перевести содержимое?", consentBody: "Видимый общедоступный текст страницы будет отправлен в Microsoft Translator. Личные чаты и отчёты отправляются только после нажатия кнопки перевода для отдельного сообщения. Не переводите конфиденциальную информацию.", accept: "Продолжить", cancel: "Отмена", error: "Перевод недоступен." },
    "zh-Hans": { translate: "翻译", original: "显示原文", translating: "正在翻译…", consentTitle: "翻译此内容？", consentBody: "当前页面可见的公开文本将发送至 Microsoft Translator。私人聊天和报告仅在您点击对应项目的翻译按钮后发送。请勿翻译敏感信息。", accept: "继续", cancel: "取消", error: "暂时无法翻译。" },
    ko: { translate: "번역", original: "원문 보기", translating: "번역 중…", consentTitle: "이 콘텐츠를 번역할까요?", consentBody: "현재 페이지에 보이는 공개 텍스트가 Microsoft Translator로 전송됩니다. 비공개 채팅과 보고서는 각 항목의 번역 버튼을 눌렀을 때만 전송됩니다. 민감한 정보는 번역하지 마세요.", accept: "계속", cancel: "취소", error: "번역을 사용할 수 없습니다." },
    ja: { translate: "翻訳", original: "原文を表示", translating: "翻訳中…", consentTitle: "この内容を翻訳しますか？", consentBody: "ページに表示されている公開テキストは Microsoft Translator に送信されます。プライベートチャットと報告は、各項目の翻訳ボタンを押した場合にのみ送信されます。機密情報は翻訳しないでください。", accept: "続行", cancel: "キャンセル", error: "翻訳を利用できません。" },
    fr: { translate: "Traduire", original: "Voir l’original", translating: "Traduction…", consentTitle: "Traduire ce contenu ?", consentBody: "Le texte public visible sur cette page sera envoyé à Microsoft Translator. Les discussions privées et les rapports ne sont envoyés que lorsque vous cliquez sur le bouton de traduction de chaque élément. Évitez de traduire des informations sensibles.", accept: "Continuer", cancel: "Annuler", error: "La traduction est indisponible." },
    es: { translate: "Traducir", original: "Ver original", translating: "Traduciendo…", consentTitle: "¿Traducir este contenido?", consentBody: "El texto público visible de esta página se enviará a Microsoft Translator. Los chats privados y los informes solo se envían cuando pulsas el botón de traducción de cada elemento. Evita traducir información confidencial.", accept: "Continuar", cancel: "Cancelar", error: "La traducción no está disponible." },
    ar: { translate: "ترجمة", original: "عرض النص الأصلي", translating: "جارٍ الترجمة…", consentTitle: "هل تريد ترجمة هذا المحتوى؟", consentBody: "سيتم إرسال النص العام الظاهر في الصفحة إلى Microsoft Translator. لا تُرسل المحادثات الخاصة والتقارير إلا عند الضغط على زر الترجمة لكل عنصر. تجنب ترجمة المعلومات الحساسة.", accept: "متابعة", cancel: "إلغاء", error: "الترجمة غير متاحة." }
  };

  let client = null;
  try {
    if (window.supabase && window.supabase.createClient) {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
    }
  } catch (e) { console.warn("Translation client unavailable", e); }

  let currentLanguage = "mn";
  const originals = new Map();
  let translatedLanguage = new WeakMap();
  const attributeOriginals = new Map();
  let attributeTranslated = new WeakMap();
  let observer = null;
  let translating = false;
  let rerunRequested = false;
  let consentResolver = null;
  let toastTimer = null;

  function words() { return UI[currentLanguage] || UI.en; }
  function showToast(message) {
    let toast = document.getElementById("sb-translation-toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "sb-translation-toast";
      toast.className = "sb-translation-toast";
      toast.setAttribute("role", "status");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 4200);
  }
  function ensureConsent() {
    if (localStorage.getItem("sb-translation-consent") === "yes") return Promise.resolve(true);
    if (consentResolver) return new Promise(resolve => {
      const previous = consentResolver;
      consentResolver = value => { previous(value); resolve(value); };
    });
    const modal = document.getElementById("sb-translation-consent");
    if (!modal) return Promise.resolve(false);
    modal.hidden = false;
    modal.setAttribute("aria-hidden", "false");
    return new Promise(resolve => { consentResolver = resolve; });
  }
  function closeConsent(value) {
    const modal = document.getElementById("sb-translation-consent");
    if (modal) { modal.hidden = true; modal.setAttribute("aria-hidden", "true"); }
    if (value) localStorage.setItem("sb-translation-consent", "yes");
    const resolve = consentResolver;
    consentResolver = null;
    if (resolve) resolve(value);
  }
  function addStyles() {
    if (document.getElementById("sb-translation-styles")) return;
    const style = document.createElement("style");
    style.id = "sb-translation-styles";
    style.textContent = `
      .sb-language-wrap{display:flex;align-items:center;gap:6px;flex:0 0 auto;margin-left:auto;position:relative;z-index:1100}
      .sb-language-wrap label{font-size:11px;color:inherit;margin:0}
      .sb-language-select{max-width:145px;min-height:38px;padding:7px 10px;border:1px solid #dbe3ec;border-radius:10px;background:#fff;color:#17324d;font-size:12px;font-weight:600}
      .sb-translation-consent{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:18px;background:rgba(7,20,35,.58)}
      .sb-translation-consent[hidden]{display:none}
      .sb-translation-dialog{width:min(440px,100%);padding:22px;border-radius:18px;background:#fff;color:#17324d;box-shadow:0 24px 70px rgba(0,0,0,.24)}
      .sb-translation-dialog h2{font-size:19px;margin:0 0 10px}
      .sb-translation-dialog p{font-size:14px;line-height:1.65;margin:0 0 18px}
      .sb-translation-actions{display:flex;gap:9px;flex-wrap:wrap}
      .sb-translation-actions button{flex:1;min-height:44px;border:0;border-radius:10px;padding:10px 13px;font-weight:700;cursor:pointer}
      .sb-translation-accept{background:#173b60;color:#fff}
      .sb-translation-cancel{background:#edf1f5;color:#263b50}
      .sb-translation-toast{position:fixed;z-index:100001;left:50%;bottom:22px;transform:translate(-50%,12px);opacity:0;pointer-events:none;max-width:calc(100vw - 28px);padding:11px 15px;border-radius:12px;background:#142e4b;color:#fff;font-size:13px;box-shadow:0 8px 28px rgba(0,0,0,.2);transition:opacity .2s,transform .2s}
      .sb-translation-toast.visible{opacity:1;transform:translate(-50%,0)}
      .sb-private-translate{min-height:30px;padding:5px 9px;border:1px solid #dbe3ec;border-radius:8px;background:#f8fafc;color:#294760;font-size:11px;cursor:pointer;margin:5px 0}
      @media(max-width:760px){.sb-language-wrap{margin-left:0}.sb-language-select{max-width:130px;min-height:36px;font-size:11px}.sb-translation-dialog{padding:18px}}
      html[dir="rtl"] body{direction:rtl}
      html[dir="rtl"] .sb-language-wrap{margin-left:0;margin-right:auto}
    `;
    document.head.appendChild(style);
  }
  function addControls() {
    const head = document.querySelector("header .head") || document.querySelector("header");
    if (head && !document.getElementById("sb-language-wrap")) {
      const wrap = document.createElement("div");
      wrap.id = "sb-language-wrap";
      wrap.className = "sb-language-wrap";
      wrap.setAttribute("data-no-translate", "true");
      const label = document.createElement("label");
      label.htmlFor = "sb-language-select";
      label.textContent = "🌐";
      const select = document.createElement("select");
      select.id = "sb-language-select";
      select.className = "sb-language-select";
      select.setAttribute("aria-label", "Choose language");
      LANGUAGES.forEach(lang => {
        const option = document.createElement("option");
        option.value = lang.code;
        option.textContent = lang.label;
        select.appendChild(option);
      });
      select.value = currentLanguage;
      select.addEventListener("change", () => setLanguage(select.value));
      wrap.append(label, select);
      head.appendChild(wrap);
    }
    if (!document.getElementById("sb-translation-consent")) {
      const modal = document.createElement("div");
      modal.id = "sb-translation-consent";
      modal.className = "sb-translation-consent";
      modal.hidden = true;
      modal.setAttribute("aria-hidden", "true");
      modal.innerHTML = '<div class="sb-translation-dialog" role="dialog" aria-modal="true" aria-labelledby="sb-translation-title"><h2 id="sb-translation-title"></h2><p id="sb-translation-copy"></p><div class="sb-translation-actions"><button type="button" class="sb-translation-accept" id="sb-translation-accept"></button><button type="button" class="sb-translation-cancel" id="sb-translation-cancel"></button></div></div>';
      document.body.appendChild(modal);
      modal.querySelector("#sb-translation-accept").addEventListener("click", () => closeConsent(true));
      modal.querySelector("#sb-translation-cancel").addEventListener("click", () => closeConsent(false));
      updateConsentText();
    }
  }
  function updateConsentText() {
    const w = words();
    const title = document.getElementById("sb-translation-title");
    const copy = document.getElementById("sb-translation-copy");
    const accept = document.getElementById("sb-translation-accept");
    const cancel = document.getElementById("sb-translation-cancel");
    if (title) title.textContent = w.consentTitle;
    if (copy) copy.textContent = w.consentBody;
    if (accept) accept.textContent = w.accept;
    if (cancel) cancel.textContent = w.cancel;
  }
  function isExcluded(node) {
    const parent = node.parentElement;
    if (!parent) return true;
    if (parent.closest("script,style,noscript,textarea,input,code,pre,svg,[contenteditable='true'],[data-no-translate],.sb-translation-consent,.sb-language-wrap,.sb-translation-toast,#memberReports,#chatMessages,#directMessages")) return true;
    return false;
  }
  function shouldTranslate(value) {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length < 2 || trimmed.length > 4000) return false;
    return /[A-Za-z\u0400-\u04FF\u3400-\u9FFF\u0600-\u06FF]/.test(trimmed);
  }
  function getOriginal(node) {
    if (!originals.has(node)) originals.set(node, node.nodeValue);
    return originals.get(node);
  }
  function getAttributeOriginal(el, attr) {
    let map = attributeOriginals.get(el);
    if (!map) { map = new Map(); attributeOriginals.set(el, map); }
    if (!map.has(attr)) map.set(attr, el.getAttribute(attr));
    return map.get(attr);
  }
  function collectTextNodes(root = document.body) {
    const found = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (isExcluded(node)) return NodeFilter.FILTER_REJECT;
        const source = getOriginal(node);
        if (!shouldTranslate(source) || translatedLanguage.get(node) === currentLanguage) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    while (walker.nextNode()) found.push(walker.currentNode);
    return found;
  }
  function collectAttributes(root = document.body) {
    const found = [];
    const elements = root.querySelectorAll ? root.querySelectorAll("input[placeholder],textarea[placeholder],[title],[aria-label]") : [];
    for (const el of elements) {
      if (el.closest("script,style,[data-no-translate],.sb-translation-consent,.sb-language-wrap,#memberReports,#chatMessages,#directMessages,#submissions")) continue;
      for (const attr of ["placeholder", "title", "aria-label"]) {
        if (!el.hasAttribute(attr)) continue;
        const source = getAttributeOriginal(el, attr);
        if (shouldTranslate(source) && attributeTranslated.get(el)?.[attr] !== currentLanguage) {
          found.push({ el, attr, source });
        }
      }
    }
    return found;
  }
  async function requestTranslations(entries, cache = true) {
    if (!client) throw new Error("Translation client unavailable");
    const { data, error } = await client.functions.invoke("translate-content", {
      body: { targetLanguage: currentLanguage, texts: entries.map(entry => ({ text: entry, cache })) }
    });
    if (error) {
      let message = data?.error;
      if (!message && error.context && typeof error.context.json === "function") {
        try { const body = await error.context.clone().json(); message = body?.error; } catch { /* response body may be unavailable */ }
      }
      throw new Error(message || error.message || words().error);
    }
    if (!data || !Array.isArray(data.translations)) throw new Error(words().error);
    return data.translations;
  }
  async function translateNodes(nodes) {
    const unique = [...new Set(nodes.map(getOriginal).map(v => v.trim()).filter(shouldTranslate))];
    const translated = new Map();
    let batch = [], size = 0;
    for (const source of unique) {
      if (batch.length && (batch.length >= 30 || size + source.length > 8500)) {
        const results = await requestTranslations(batch, true);
        batch.forEach((value, index) => translated.set(value, results[index]));
        batch = []; size = 0;
      }
      batch.push(source); size += source.length;
    }
    if (batch.length) {
      const results = await requestTranslations(batch, true);
      batch.forEach((value, index) => translated.set(value, results[index]));
    }
    for (const node of nodes) {
      const original = getOriginal(node);
      const leading = original.match(/^\s*/)?.[0] || "";
      const trailing = original.match(/\s*$/)?.[0] || "";
      const core = original.trim();
      const result = translated.get(core);
      if (result) {
        node.nodeValue = leading + result + trailing;
        translatedLanguage.set(node, currentLanguage);
      }
    }
  }
  async function translateAttributes(entries) {
    const unique = [...new Set(entries.map(x => x.source.trim()).filter(shouldTranslate))];
    const translated = new Map();
    let batch = [], size = 0;
    for (const source of unique) {
      if (batch.length && (batch.length >= 30 || size + source.length > 8500)) {
        const results = await requestTranslations(batch, true);
        batch.forEach((value, index) => translated.set(value, results[index]));
        batch = []; size = 0;
      }
      batch.push(source); size += source.length;
    }
    if (batch.length) {
      const results = await requestTranslations(batch, true);
      batch.forEach((value, index) => translated.set(value, results[index]));
    }
    for (const item of entries) {
      const result = translated.get(item.source.trim());
      if (result) {
        item.el.setAttribute(item.attr, result);
        let state = attributeTranslated.get(item.el);
        if (!state) { state = {}; attributeTranslated.set(item.el, state); }
        state[item.attr] = currentLanguage;
      }
    }
  }
  async function translatePage(root = document.body) {
    if (currentLanguage === "mn") return;
    if (translating) { rerunRequested = true; return; }
    translating = true;
    try {
      const nodes = collectTextNodes(root);
      const attrs = collectAttributes(root);
      if (nodes.length) await translateNodes(nodes);
      if (attrs.length) await translateAttributes(attrs);
    } catch (error) {
      showToast(error.message || words().error);
    } finally {
      translating = false;
      if (rerunRequested) {
        rerunRequested = false;
        setTimeout(() => translatePage(document.body), 0);
      }
    }
  }
  function restoreOriginals() {
    for (const [node, value] of originals) {
      if (node.isConnected) node.nodeValue = value;
    }
    for (const [el, map] of attributeOriginals) {
      if (!el.isConnected) continue;
      for (const [attr, value] of map) el.setAttribute(attr, value);
    }
  }
  async function setLanguage(code) {
    if (!LANGUAGES.some(lang => lang.code === code)) code = "mn";
    const previous = currentLanguage;
    if (code !== "mn" && localStorage.getItem("sb-translation-consent") !== "yes") {
      currentLanguage = code;
      updateConsentText();
      const accepted = await ensureConsent();
      if (!accepted) {
        currentLanguage = previous;
        const select = document.getElementById("sb-language-select");
        if (select) select.value = previous;
        return;
      }
    }
    currentLanguage = code;
    localStorage.setItem("sb-language", code);
    document.documentElement.lang = code;
    document.documentElement.dir = code === "ar" ? "rtl" : "ltr";
    const select = document.getElementById("sb-language-select");
    if (select) select.value = code;
    document.querySelectorAll("[data-sb-private-translate]").forEach(button => {
      const card = button.closest(".chat-message, #memberReports .item, #submissions .submission");
      if (card && button.dataset.sbShowingOriginal === "yes") {
        const nodes = card.classList.contains("chat-message") ? [card.querySelector("p")] : [card.querySelector("h3"), card.querySelector("p")];
        nodes.filter(Boolean).forEach(node => { if (node.dataset.sbOriginalText !== undefined) node.textContent = node.dataset.sbOriginalText; });
      }
      button.dataset.sbShowingOriginal = "";
      button.textContent = words().translate;
    });
    updateConsentText();
    if (observer) { observer.disconnect(); observer = null; }
    restoreOriginals();
    translatedLanguage = new WeakMap();
    attributeTranslated = new WeakMap();
    if (code !== "mn") await translatePage(document.body);
    startObserver();
  }
  async function translatePrivateButton(button) {
    if (currentLanguage === "mn") {
      showToast("Эхлээд орчуулах хэлээ сонгоно уу.");
      return;
    }
    const accepted = await ensureConsent();
    if (!accepted) return;
    const card = button.closest(".chat-message, #memberReports .item, #submissions .submission");
    if (!card) return;
    const nodes = card.classList.contains("chat-message")
      ? [card.querySelector("p")]
      : [card.querySelector("h3"), card.querySelector("p")];
    const valid = nodes.filter(Boolean);
    if (button.dataset.sbShowingOriginal === "yes") {
      valid.forEach(node => { if (node.dataset.sbOriginalText !== undefined) node.textContent = node.dataset.sbOriginalText; });
      button.dataset.sbShowingOriginal = "";
      button.textContent = words().translate;
      return;
    }
    const source = valid.map(node => node.textContent || "");
    button.disabled = true;
    button.textContent = words().translating;
    try {
      const result = await requestTranslations(source, false);
      valid.forEach((node, index) => {
        if (node.dataset.sbOriginalText === undefined) node.dataset.sbOriginalText = source[index];
        node.textContent = result[index] || source[index];
      });
      button.dataset.sbShowingOriginal = "yes";
      button.textContent = words().original;
    } catch (error) {
      showToast(error.message || words().error);
      button.textContent = words().translate;
    } finally { button.disabled = false; }
  }
  function startObserver() {
    if (observer || currentLanguage === "mn") return;
    observer = new MutationObserver(records => {
      const added = [];
      for (const record of records) {
        if (record.type === "childList") {
          record.addedNodes.forEach(node => {
            if (node.nodeType === Node.TEXT_NODE) added.push(node);
            else if (node.nodeType === Node.ELEMENT_NODE && !node.matches("[data-no-translate],.sb-translation-consent,.sb-language-wrap")) added.push(node);
          });
        } else if (record.type === "characterData" && !translatedLanguage.has(record.target)) {
          added.push(record.target);
        }
      }
      if (!added.length) return;
      clearTimeout(startObserver.timer);
      startObserver.timer = setTimeout(() => {
        const roots = added.filter(node => node.isConnected);
        roots.forEach(root => translatePage(root.nodeType === Node.TEXT_NODE ? root.parentElement : root));
      }, 180);
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-sb-private-translate]");
    if (button) { event.preventDefault(); translatePrivateButton(button); }
  });

  function init() {
    addStyles();
    addControls();
    const saved = localStorage.getItem("sb-language") || "mn";
    currentLanguage = "mn";
    const select = document.getElementById("sb-language-select");
    if (select) select.value = "mn";
    if (saved !== "mn") setLanguage(saved);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();

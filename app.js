'use strict';

(() => {
  const STORAGE_KEY = 'off-duty-slip:state:v1';
  const LANG_KEY = 'off-duty-slip:lang';
  const SCHEMA_VERSION = 1;
  const HOLD_MS = 620;
  const MAX_SESSION_SLIPS = 12;
  const STAGE_LABEL = 'Beta';
  const FEEDBACK_BASE = 'https://peterkuo.github.io/webApps/feedback/';

  const prefersReducedMotion = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- Safe browser storage wrappers (only getItem/setItem/removeItem for archive isolation) ---
  function readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  }

  function removeStorage(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore restricted storage errors.
    }
  }

  function parseJsonSafe(raw) {
    if (!raw || typeof raw !== 'string') return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  // --- Global error escape hatch ---
  let fatalShown = false;
  function showFatalBanner() {
    if (fatalShown || !document.body) return;
    fatalShown = true;
    const t = currentMessages();
    const banner = document.createElement('div');
    banner.className = 'fatal-banner';
    banner.setAttribute('role', 'alert');
    const msg = document.createElement('span');
    msg.textContent = t.fatalText || 'Something unexpected happened.';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = t.fatalReset || 'Reload';
    btn.addEventListener('click', () => {
      removeStorage(STORAGE_KEY);
      banner.remove();
      fatalShown = false;
      try {
        location.replace(location.href);
      } catch { /* ignore */ }
    });
    banner.append(msg, btn);
    document.body.append(banner);
  }
  window.addEventListener('error', showFatalBanner);
  window.addEventListener('unhandledrejection', showFatalBanner);

  // --- State ---
  function defaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      mode: 'off-duty',
      draft: ['', '', ''],
      clearOnClose: false,
      soundEnabled: true,
      slips: [],
      proofSeqDate: '',
      proofSeq: 0
    };
  }

  function sanitizeSlip(item) {
    if (!item || typeof item !== 'object') return null;
    const mode = item.mode === 'proof' ? 'proof' : 'off-duty';
    const items = Array.isArray(item.items)
      ? item.items.map(s => String(s ?? '').trim().slice(0, 80)).filter(Boolean).slice(0, 3)
      : [];
    if (!items.length) return null;
    const date = typeof item.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)
      ? item.date : formatDate(new Date());
    const code = typeof item.code === 'string' ? item.code.slice(0, 24) : '';
    const torn = Boolean(item.torn);
    const id = typeof item.id === 'string' && item.id ? item.id.slice(0, 32) : makeId();
    return { id, mode, items, date, code, torn };
  }

  function loadState() {
    const raw = readStorage(STORAGE_KEY);
    const parsed = parseJsonSafe(raw);
    const base = defaultState();
    if (!parsed) return base;
    if (parsed.schemaVersion !== SCHEMA_VERSION) {
      // Safe forward fallback when migrating unknown versions.
      removeStorage(STORAGE_KEY);
      return base;
    }
    base.mode = parsed.mode === 'proof' ? 'proof' : 'off-duty';
    base.clearOnClose = Boolean(parsed.clearOnClose);
    base.soundEnabled = parsed.soundEnabled !== false;
    if (!base.clearOnClose) {
      if (Array.isArray(parsed.draft)) {
        base.draft = [0, 1, 2].map(i => String(parsed.draft[i] ?? '').slice(0, 80));
      }
      if (Array.isArray(parsed.slips)) {
        base.slips = parsed.slips.map(sanitizeSlip).filter(Boolean).slice(0, MAX_SESSION_SLIPS);
      }
      if (typeof parsed.proofSeqDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.proofSeqDate)) {
        base.proofSeqDate = parsed.proofSeqDate;
        base.proofSeq = Number.isInteger(parsed.proofSeq) && parsed.proofSeq >= 0 ? parsed.proofSeq : 0;
      }
    }
    return base;
  }

  function saveState() {
    const payload = state.clearOnClose
      ? {
          schemaVersion: SCHEMA_VERSION,
          mode: state.mode,
          clearOnClose: true,
          soundEnabled: state.soundEnabled,
          draft: ['', '', ''],
          slips: [],
          proofSeqDate: '',
          proofSeq: 0
        }
      : {
          schemaVersion: SCHEMA_VERSION,
          mode: state.mode,
          clearOnClose: false,
          soundEnabled: state.soundEnabled,
          draft: state.draft.slice(0, 3),
          slips: state.slips.slice(0, MAX_SESSION_SLIPS),
          proofSeqDate: state.proofSeqDate,
          proofSeq: state.proofSeq
        };
    writeStorage(STORAGE_KEY, JSON.stringify(payload));
  }

  function makeId() {
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
  }

  function formatDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function compactDate(dateStr) {
    return dateStr.replaceAll('-', '');
  }

  function makeOffDutyCode(dateStr) {
    // Non-sequential tag so off-duty slips never hint at accumulated counts or streaks.
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const part = Array.from({ length: 2 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
    return `OD-${dateStr.slice(5).replace('-', '')}${part}`;
  }

  function makeProofCode(dateStr) {
    if (state.proofSeqDate !== dateStr) {
      state.proofSeqDate = dateStr;
      state.proofSeq = 0;
    }
    state.proofSeq += 1;
    return `${compactDate(dateStr)}-${String(state.proofSeq).padStart(2, '0')}`;
  }

  // --- Language handling ---
  function getQueryLang() {
    try {
      const param = new URLSearchParams(location.search).get('lang');
      return matchLanguage(param) || null;
    } catch {
      return null;
    }
  }

  function resolveLang() {
    const query = getQueryLang();
    if (query) return query;
    const saved = readStorage(LANG_KEY);
    if (saved && Object.hasOwn(messages, saved)) return saved;
    return detectLanguage(navigator.languages, navigator.language);
  }

  let currentLang = resolveLang();
  const currentMessages = () => messages[currentLang] || messages.en;

  // --- DOM references ---
  const el = {
    appTitle: document.getElementById('appTitle'),
    version: document.getElementById('version'),
    language: document.getElementById('language'),
    help: document.getElementById('help'),
    helpDialog: document.getElementById('helpDialog'),
    close: document.getElementById('close'),
    modeOffDuty: document.getElementById('modeOffDuty'),
    modeProof: document.getElementById('modeProof'),
    modePrompt: document.getElementById('modePrompt'),
    item1: document.getElementById('item1'),
    item2: document.getElementById('item2'),
    item3: document.getElementById('item3'),
    stampBtn: document.getElementById('stampBtn'),
    stampLabel: document.getElementById('stampLabel'),
    stampSub: document.getElementById('stampSub'),
    stampHint: document.getElementById('stampHint'),
    soundToggle: document.getElementById('soundToggle'),
    soundIconOn: document.getElementById('soundIconOn'),
    soundIconOff: document.getElementById('soundIconOff'),
    soundLabel: document.getElementById('soundLabel'),
    slotLed: document.getElementById('slotLed'),
    emptyTray: document.getElementById('emptyTray'),
    receiptWrapper: document.getElementById('receiptWrapper'),
    receiptPaper: document.getElementById('receiptPaper'),
    receiptKicker: document.getElementById('receiptKicker'),
    receiptDate: document.getElementById('receiptDate'),
    receiptCode: document.getElementById('receiptCode'),
    receiptList: document.getElementById('receiptList'),
    receiptClosing: document.getElementById('receiptClosing'),
    receiptStamp: document.getElementById('receiptStamp'),
    receiptStampText: document.getElementById('receiptStampText'),
    slipActions: document.getElementById('slipActions'),
    tearBtn: document.getElementById('tearBtn'),
    savePngBtn: document.getElementById('savePngBtn'),
    newSlipBtn: document.getElementById('newSlipBtn'),
    sessionStrip: document.getElementById('sessionStrip'),
    sessionButtons: document.getElementById('sessionButtons'),
    clearSessionBtn: document.getElementById('clearSessionBtn'),
    toast: document.getElementById('toast'),
    shareBtn: document.getElementById('shareBtn'),
    prefClearOnClose: document.getElementById('prefClearOnClose'),
    moreApps: document.getElementById('moreApps'),
    feedback: document.getElementById('feedback')
  };

  const inputs = [el.item1, el.item2, el.item3];
  const state = loadState();
  let activeSlipId = state.slips[0]?.id || null;
  let isFeeding = false;
  let feedTimer = null;
  let toastTimer = null;
  let hintTimer = null;
  let holdRaf = null;
  let holdStart = 0;
  let isHolding = false;
  let holdCompleted = false;
  let undoSnapshot = null;
  let autoExportTimer = null;

  // Exposed for site.js manual update guard so work in progress is never interrupted.
  window.__offDutyCanUpdate = () =>
    !isFeeding && !isHolding && !inputs.some(inp => inp.value.trim().length > 0);

  // Strip transient R037 launcher params from the address bar if present.
  try {
    const cleanUrl = new URL(location.href);
    let dirty = false;
    if (cleanUrl.searchParams.has('from')) {
      cleanUrl.searchParams.delete('from');
      dirty = true;
    }
    if (cleanUrl.searchParams.has('__launch')) {
      cleanUrl.searchParams.delete('__launch');
      dirty = true;
    }
    if (dirty && history.replaceState) {
      history.replaceState(history.state, '', cleanUrl.href);
    }
  } catch { /* ignore */ }

  // --- Web Audio synthesis (thermal feed + stamp thump + crisp paper tear) ---
  // Only instantiated inside user gestures. Closed on pagehide / mute; suspended when hidden.
  let audioCtx = null;

  function ensureAudio() {
    if (!state.soundEnabled) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx || audioCtx.state === 'closed') {
        audioCtx = new Ctx();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function closeAudio() {
    if (!audioCtx) return;
    const ctx = audioCtx;
    audioCtx = null;
    try {
      if (ctx.state !== 'closed' && typeof ctx.close === 'function') {
        ctx.close().catch(() => {});
      }
    } catch { /* ignore */ }
  }

  function suspendAudio() {
    if (!audioCtx || audioCtx.state !== 'running') return;
    try {
      if (typeof audioCtx.suspend === 'function') {
        audioCtx.suspend().catch(() => {});
      }
    } catch { /* ignore */ }
  }

  function createNoiseBuffer(ctx, durationSec) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  function playStampThump() {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.09);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.24, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch { /* ignore audio errors */ }
  }

  function playPaperFeed() {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const steps = 8;
      for (let s = 0; s < steps; s++) {
        const t = now + 0.04 + s * 0.082;
        const noise = ctx.createBufferSource();
        noise.buffer = createNoiseBuffer(ctx, 0.052);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2100 + (s % 2) * 320, t);
        filter.Q.value = 1.8;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.055, t + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        noise.start(t);
        noise.stop(t + 0.055);
      }
    } catch { /* ignore */ }
  }

  function playPaperTear() {
    const ctx = ensureAudio();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const noise = ctx.createBufferSource();
      noise.buffer = createNoiseBuffer(ctx, 0.24);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1600, now);
      hp.frequency.linearRampToValueAtTime(3400, now + 0.22);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.11);
      gain.gain.linearRampToValueAtTime(0.13, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      noise.connect(hp);
      hp.connect(gain);
      gain.connect(ctx.destination);
      noise.start(now);
      noise.stop(now + 0.24);
    } catch { /* ignore */ }
  }

  // --- UI Helpers ---
  function hideToast() {
    clearTimeout(toastTimer);
    el.toast.classList.remove('is-visible');
    if (typeof el.toast.hidePopover === 'function') {
      try {
        if (el.toast.matches(':popover-open')) el.toast.hidePopover();
      } catch { /* ignore */ }
    }
  }

  function showToast(text, options = {}) {
    clearTimeout(toastTimer);
    const { duration = 2000, actionLabel = '', onAction = null } = options;
    el.toast.replaceChildren();
    const msg = document.createElement('span');
    msg.textContent = text;
    el.toast.append(msg);
    if (actionLabel && typeof onAction === 'function') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-undo-btn';
      btn.textContent = actionLabel;
      btn.addEventListener('click', () => {
        hideToast();
        onAction();
      });
      el.toast.append(btn);
    }
    if (typeof el.toast.showPopover === 'function') {
      try {
        if (!el.toast.matches(':popover-open')) el.toast.showPopover();
      } catch { /* ignore */ }
    }
    el.toast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      hideToast();
    }, duration);
  }

  function setHint(text, isWarn = false, autoClearMs = 0) {
    clearTimeout(hintTimer);
    el.stampHint.textContent = text || '';
    el.stampHint.classList.toggle('is-warn', Boolean(isWarn));
    if (autoClearMs > 0 && text) {
      hintTimer = setTimeout(() => {
        el.stampHint.textContent = '';
        el.stampHint.classList.remove('is-warn');
      }, autoClearMs);
    }
  }

  function updateVersionTag() {
    if (!el.version) return;
    const rel = typeof RELEASE === 'string' ? RELEASE : 'v001';
    el.version.textContent = '';
    el.version.append(document.createTextNode(`${rel} · ${STAGE_LABEL} `));
    const by = document.createElement('span');
    by.className = 'author-by';
    by.textContent = 'by TaiOne';
    el.version.append(by);
    const activeVer = document.getElementById('activeVersion');
    if (activeVer) activeVer.textContent = rel;
  }

  function updateFeedbackLink() {
    if (!el.feedback) return;
    const rel = typeof RELEASE === 'string' ? RELEASE : 'v001';
    el.feedback.setAttribute('href', `${FEEDBACK_BASE}?app=off-duty-slip&v=${encodeURIComponent(rel)}&lang=${encodeURIComponent(currentLang)}`);
  }

  function populateLanguageSelect() {
    const t = currentMessages();
    const saved = readStorage(LANG_KEY);
    const query = getQueryLang();
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = t.auto;
    const options = [autoOpt];
    for (const [code, dict] of Object.entries(messages)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = dict.name || code;
      options.push(opt);
    }
    el.language.replaceChildren(...options);
    el.language.value = query ? query : (saved && Object.hasOwn(messages, saved) ? saved : 'auto');
    el.language.setAttribute('aria-label', t.language);
  }

  function applyTranslations() {
    const t = currentMessages();
    const rtl = currentLang === 'ar';
    document.documentElement.lang = currentLang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    document.title = t.appName;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', t.metaDescription);
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', t.appName);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', t.metaDescription);
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.setAttribute('content', t.appName);

    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (key && Object.hasOwn(t, key)) {
        node.textContent = t[key];
      }
    }

    el.help.setAttribute('aria-label', t.help);
    el.close.setAttribute('aria-label', t.close);
    populateLanguageSelect();
    updateVersionTag();
    updateFeedbackLink();
    syncModeUI();
    syncSoundUI();
    syncClearOnCloseUI();
    renderActiveSlip();
    renderSessionStrip();
  }

  function syncModeUI() {
    const t = currentMessages();
    const isOff = state.mode === 'off-duty';
    document.body.dataset.mode = state.mode;
    el.modeOffDuty.classList.toggle('is-active', isOff);
    el.modeProof.classList.toggle('is-active', !isOff);
    el.modeOffDuty.setAttribute('aria-selected', String(isOff));
    el.modeProof.setAttribute('aria-selected', String(!isOff));
    el.modePrompt.textContent = isOff ? t.promptOffDuty : t.promptProof;
    el.item1.placeholder = isOff ? t.placeholderOffDuty1 : t.placeholderProof1;
    el.item2.placeholder = t.placeholderOptional;
    el.item3.placeholder = t.placeholderOptional;
    el.stampLabel.textContent = isOff ? t.holdToStamp : t.printProof;
    el.stampSub.textContent = isOff ? t.holdSub : t.printProofSub;
    setHint('');
  }

  function syncSoundUI() {
    const t = currentMessages();
    const on = Boolean(state.soundEnabled);
    el.soundToggle.setAttribute('aria-pressed', String(on));
    el.soundIconOn.hidden = !on;
    el.soundIconOff.hidden = on;
    el.soundLabel.textContent = on ? t.soundOn : t.soundOff;
  }

  function syncClearOnCloseUI() {
    const enabled = Boolean(state.clearOnClose);
    el.prefClearOnClose.checked = enabled;
  }

  function syncInputsFromState() {
    inputs.forEach((inp, i) => {
      inp.value = state.draft[i] || '';
    });
  }

  function getActiveSlip() {
    if (!activeSlipId) return null;
    return state.slips.find(s => s.id === activeSlipId) || null;
  }

  function renderActiveSlip(animateFeed = false) {
    const t = currentMessages();
    const slip = getActiveSlip();
    if (!slip) {
      el.emptyTray.hidden = false;
      el.receiptWrapper.hidden = true;
      el.slipActions.hidden = true;
      el.receiptWrapper.classList.remove('is-feeding', 'is-torn');
      return;
    }

    el.emptyTray.hidden = true;
    el.receiptWrapper.hidden = false;
    el.slipActions.hidden = false;
    el.receiptPaper.dataset.mode = slip.mode;

    const isOff = slip.mode === 'off-duty';
    el.receiptKicker.textContent = isOff ? t.receiptKickerOffDuty : t.receiptKickerProof;
    el.receiptDate.textContent = slip.date;
    el.receiptDate.dateTime = slip.date;
    el.receiptCode.textContent = slip.code || (isOff ? '' : compactDate(slip.date));

    const itemsFrag = document.createDocumentFragment();
    slip.items.forEach((text, i) => {
      const li = document.createElement('li');
      const idx = document.createElement('span');
      idx.className = 'receipt-item-idx';
      idx.dir = 'ltr';
      idx.textContent = String(i + 1).padStart(2, '0');
      const body = document.createElement('span');
      body.textContent = text;
      li.append(idx, body);
      itemsFrag.append(li);
    });
    el.receiptList.replaceChildren(itemsFrag);

    el.receiptClosing.textContent = isOff ? t.closingOffDuty : t.closingProof;
    el.receiptStampText.textContent = isOff ? t.stampOffDuty : t.stampProof;
    el.receiptStamp.classList.toggle('is-proof', !isOff);
    el.receiptStamp.setAttribute('aria-label', isOff ? t.stampOffDuty : t.stampProof);

    el.receiptWrapper.classList.toggle('is-torn', slip.torn);
    el.tearBtn.hidden = slip.torn;
    el.savePngBtn.hidden = false;
    el.newSlipBtn.hidden = !slip.torn;

    if (animateFeed && !prefersReducedMotion()) {
      el.receiptWrapper.classList.remove('is-feeding');
      el.receiptStamp.classList.remove('is-pop');
      // Force layout reflow so repeated feeds replay cleanly.
      void el.receiptWrapper.offsetWidth;
      el.receiptWrapper.classList.add('is-feeding');
      el.receiptStamp.classList.add('is-pop');
    } else {
      el.receiptWrapper.classList.remove('is-feeding');
      el.receiptStamp.classList.remove('is-pop');
    }
  }

  function renderSessionStrip() {
    if (!state.slips.length) {
      el.sessionStrip.hidden = true;
      el.sessionButtons.replaceChildren();
      return;
    }
    el.sessionStrip.hidden = false;
    const frag = document.createDocumentFragment();
    state.slips.forEach((slip, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'session-chip' +
        (slip.mode === 'proof' ? ' is-proof' : '') +
        (slip.id === activeSlipId ? ' is-active' : '');
      const dot = document.createElement('span');
      dot.className = 'chip-dot';
      dot.setAttribute('aria-hidden', 'true');
      const num = document.createElement('span');
      num.textContent = slip.mode === 'proof' && slip.code
        ? slip.code.slice(-2)
        : String(state.slips.length - idx).padStart(2, '0');
      btn.append(dot, num);
      btn.setAttribute('aria-label', `${slip.date} ${slip.items[0]}`);
      btn.addEventListener('click', () => {
        if (isFeeding) return;
        activeSlipId = slip.id;
        renderActiveSlip(false);
        renderSessionStrip();
      });
      frag.append(btn);
    });
    el.sessionButtons.replaceChildren(frag);
  }

  // --- Slip printing lifecycle ---
  function collectItems() {
    return inputs.map(inp => inp.value.trim()).filter(Boolean).slice(0, 3);
  }

  function issueSlip() {
    if (isFeeding) return;
    const t = currentMessages();
    const items = collectItems();
    if (!items.length) {
      setHint(t.needOneItem, true, 2600);
      el.item1.focus({ preventScroll: false });
      return;
    }

    const today = formatDate(new Date());
    const mode = state.mode;
    const slip = {
      id: makeId(),
      mode,
      items,
      date: today,
      code: mode === 'off-duty' ? makeOffDutyCode(today) : makeProofCode(today),
      torn: false
    };

    isFeeding = true;
    undoSnapshot = null;
    el.stampBtn.disabled = true;
    el.slotLed.classList.add('is-busy');
    setHint('');

    state.slips.unshift(slip);
    if (state.slips.length > MAX_SESSION_SLIPS) state.slips.length = MAX_SESSION_SLIPS;
    activeSlipId = slip.id;
    state.draft = ['', '', ''];
    syncInputsFromState();
    saveState();

    playStampThump();
    if (navigator.vibrate) {
      try { navigator.vibrate(25); } catch { /* ignore */ }
    }
    playPaperFeed();
    renderActiveSlip(true);
    renderSessionStrip();

    if (window.innerWidth < 860) {
      el.receiptWrapper.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'nearest' });
    }

    clearTimeout(feedTimer);
    feedTimer = setTimeout(() => {
      isFeeding = false;
      el.stampBtn.disabled = false;
      el.slotLed.classList.remove('is-busy');
    }, prefersReducedMotion() ? 60 : 860);
  }

  // --- Hold-to-stamp interaction (off-duty mode) ---
  function resetHoldVisual() {
    cancelAnimationFrame(holdRaf);
    holdRaf = null;
    el.stampBtn.classList.remove('is-holding');
    el.stampBtn.style.setProperty('--hold-progress', '0');
  }

  function updateHoldVisual(progress) {
    const p = Math.max(0, Math.min(1, progress));
    el.stampBtn.style.setProperty('--hold-progress', p.toFixed(3));
  }

  function beginHold() {
    if (isFeeding || state.mode !== 'off-duty') return;
    if (!collectItems().length) {
      setHint(currentMessages().needOneItem, true, 2600);
      el.item1.focus({ preventScroll: false });
      return;
    }
    ensureAudio();
    isHolding = true;
    holdCompleted = false;
    holdStart = performance.now();
    el.stampBtn.classList.add('is-holding');
    const step = now => {
      if (!isHolding) return;
      const duration = prefersReducedMotion() ? 220 : HOLD_MS;
      const progress = (now - holdStart) / duration;
      updateHoldVisual(progress);
      if (progress >= 1) {
        isHolding = false;
        holdCompleted = true;
        resetHoldVisual();
        issueSlip();
        return;
      }
      holdRaf = requestAnimationFrame(step);
    };
    holdRaf = requestAnimationFrame(step);
  }

  function cancelHold(showShortHint = false) {
    if (!isHolding) return;
    isHolding = false;
    resetHoldVisual();
    if (showShortHint && !holdCompleted && state.mode === 'off-duty') {
      setHint(currentMessages().holdTooShort, false, 2200);
    }
  }

  // --- Tear & PNG Export ---
  function tearActiveSlip(focusSave = true) {
    const slip = getActiveSlip();
    if (!slip || slip.torn) return false;
    slip.torn = true;
    saveState();
    playPaperTear();
    if (navigator.vibrate) {
      try { navigator.vibrate([12, 24, 10]); } catch { /* ignore */ }
    }
    renderActiveSlip(false);
    if (focusSave) el.savePngBtn.focus({ preventScroll: true });
    return true;
  }

  function breakLongToken(ctx, token, maxWidth) {
    const parts = [];
    let current = '';
    for (const ch of Array.from(token)) {
      const test = current + ch;
      if (current && ctx.measureText(test).width > maxWidth) {
        parts.push(current);
        current = ch;
      } else {
        current = test;
      }
    }
    if (current) parts.push(current);
    return parts;
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const trimmed = String(text ?? '').trim();
    if (!trimmed) return [''];
    // Split on whitespace while keeping hyphenated breaks intact for Latin/European words.
    const rawTokens = trimmed.split(/(\s+)/).filter(Boolean);
    const tokens = [];
    for (const tok of rawTokens) {
      if (/^\s+$/.test(tok)) {
        tokens.push(' ');
      } else if (tok.includes('-') && tok.length > 1) {
        const segs = tok.split('-');
        segs.forEach((seg, i) => {
          const piece = i < segs.length - 1 ? seg + '-' : seg;
          if (piece) tokens.push(piece);
        });
      } else {
        tokens.push(tok);
      }
    }

    const lines = [];
    let current = '';
    for (const tok of tokens) {
      if (tok === ' ') {
        if (!current) continue;
        if (ctx.measureText(current + ' ').width <= maxWidth) {
          current += ' ';
        } else {
          lines.push(current.trimEnd());
          current = '';
        }
        continue;
      }

      const candidate = current + tok;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }

      if (current.trimEnd()) {
        lines.push(current.trimEnd());
        current = '';
      }

      if (ctx.measureText(tok).width <= maxWidth) {
        current = tok;
      } else {
        const broken = breakLongToken(ctx, tok, maxWidth);
        for (let i = 0; i < broken.length - 1; i++) {
          lines.push(broken[i]);
        }
        current = broken[broken.length - 1] || '';
      }
    }
    if (current.trimEnd()) lines.push(current.trimEnd());
    return lines.length ? lines : [''];
  }

  function drawSawtoothEdge(ctx, x, y, width, toothW, toothH, pointingUp) {
    const count = Math.max(4, Math.round(width / toothW));
    const step = width / count;
    ctx.beginPath();
    if (pointingUp) {
      ctx.moveTo(x, y + toothH);
      for (let i = 0; i < count; i++) {
        ctx.lineTo(x + i * step + step / 2, y);
        ctx.lineTo(x + (i + 1) * step, y + toothH);
      }
      ctx.lineTo(x + width, y + toothH + 2);
      ctx.lineTo(x, y + toothH + 2);
    } else {
      ctx.moveTo(x, y - 2);
      ctx.lineTo(x + width, y - 2);
      ctx.lineTo(x + width, y);
      for (let i = count; i > 0; i--) {
        ctx.lineTo(x + (i - 0.5) * step, y + toothH);
        ctx.lineTo(x + (i - 1) * step, y);
      }
    }
    ctx.closePath();
    ctx.fill();
  }

  function exportSlipPng() {
    const slip = getActiveSlip();
    if (!slip) return;
    const t = currentMessages();
    const isOff = slip.mode === 'off-duty';
    const scale = 2;
    const cardW = 390;
    const padOuter = 30;
    const paperW = cardW - padOuter * 2;
    const innerPad = 24;
    const textW = paperW - innerPad * 2 - 28;
    const toothH = 9;

    const monoFont = 'ui-monospace, "Cascadia Mono", Consolas, "Noto Sans Mono CJK TC", "Microsoft JhengHei", monospace';
    const serifFont = 'ui-serif, "Noto Serif TC", "PMingLiU", Georgia, serif';

    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');
    if (!mctx) {
      showToast(t.pngFailed);
      return;
    }
    mctx.font = `15px ${monoFont}`;
    const wrapped = slip.items.map(item => wrapCanvasText(mctx, item, textW));
    const itemLineCount = wrapped.reduce((sum, lines) => sum + lines.length, 0);
    const itemsHeight = itemLineCount * 24 + (slip.items.length - 1) * 12;

    const bodyH = 26 + 38 + 20 + itemsHeight + 24 + 92 + 24;
    const cardH = padOuter * 2 + toothH * 2 + bodyH;

    const canvas = document.createElement('canvas');
    canvas.width = cardW * scale;
    canvas.height = cardH * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      showToast(t.pngFailed);
      return;
    }
    ctx.scale(scale, scale);

    // Calm paper desk background
    ctx.fillStyle = '#ece6da';
    ctx.fillRect(0, 0, cardW, cardH);

    // Soft drop shadow behind slip
    const px = padOuter;
    const py = padOuter + toothH;
    ctx.save();
    ctx.shadowColor = 'rgba(40, 34, 26, 0.16)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#fcfaf4';
    ctx.fillRect(px, py, paperW, bodyH);
    ctx.restore();

    // Crisp paper body + top/bottom sawtooth edges
    ctx.fillStyle = '#fcfaf4';
    drawSawtoothEdge(ctx, px, padOuter, paperW, 14, toothH, true);
    ctx.fillRect(px, py, paperW, bodyH);
    drawSawtoothEdge(ctx, px, py + bodyH, paperW, 14, toothH, false);

    // Subtle deterministic fiber specks
    let seed = 42;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    ctx.fillStyle = 'rgba(130, 118, 102, 0.06)';
    for (let i = 0; i < 160; i++) {
      const fx = px + rand() * paperW;
      const fy = py + rand() * bodyH;
      ctx.fillRect(fx, fy, 1.5, 1);
    }

    // Header (RTL-aware)
    const isRtl = document.documentElement.dir === 'rtl';
    if ('direction' in ctx) ctx.direction = isRtl ? 'rtl' : 'ltr';
    const edgeStart = isRtl ? px + paperW - innerPad : px + innerPad;
    const edgeEnd = isRtl ? px + innerPad : px + paperW - innerPad;

    let cursorY = py + 32;
    ctx.fillStyle = isOff ? '#282623' : '#243935';
    ctx.font = `700 13px ${monoFont}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = isRtl ? 'right' : 'left';
    const kicker = (isOff ? t.receiptKickerOffDuty : t.receiptKickerProof).toUpperCase();
    ctx.fillText(kicker, edgeStart, cursorY);

    ctx.textAlign = isRtl ? 'left' : 'right';
    ctx.fillStyle = '#6e675e';
    ctx.font = `11px ${monoFont}`;
    ctx.fillText(slip.date, edgeEnd, cursorY);
    if (slip.code) {
      ctx.fillText(slip.code, edgeEnd, cursorY + 15);
    }
    ctx.textAlign = isRtl ? 'right' : 'left';

    // Dashed rule
    cursorY += 42;
    ctx.strokeStyle = '#bdb4a4';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px + innerPad, cursorY);
    ctx.lineTo(px + paperW - innerPad, cursorY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Items
    cursorY += 20;
    const itemTextX = isRtl ? edgeStart - 28 : edgeStart + 28;
    wrapped.forEach((lines, i) => {
      ctx.font = `12px ${monoFont}`;
      ctx.fillStyle = '#6e675e';
      ctx.textAlign = isRtl ? 'right' : 'left';
      ctx.fillText(String(i + 1).padStart(2, '0'), edgeStart, cursorY + 2);
      ctx.font = `15px ${monoFont}`;
      ctx.fillStyle = '#282623';
      lines.forEach(line => {
        ctx.fillText(line, itemTextX, cursorY);
        cursorY += 24;
      });
      if (i < wrapped.length - 1) cursorY += 12;
    });

    // Bottom rule
    cursorY += 14;
    ctx.strokeStyle = '#bdb4a4';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(px + innerPad, cursorY);
    ctx.lineTo(px + paperW - innerPad, cursorY);
    ctx.stroke();
    ctx.setLineDash([]);

    // Closing line (quiet, no day counter, no preaching)
    const closingText = isOff ? t.closingOffDuty : t.closingProof;
    ctx.font = `500 16px ${serifFont}`;
    ctx.fillStyle = '#282623';
    ctx.textAlign = isRtl ? 'right' : 'left';
    const closingLines = wrapCanvasText(ctx, closingText, paperW - innerPad * 2 - 102);
    const closingTop = cursorY + 34 - Math.max(0, closingLines.length - 1) * 9;
    closingLines.forEach((line, i) => {
      ctx.fillText(line, edgeStart, closingTop + i * 24);
    });

    // Stamp seal
    const stampColor = isOff ? '#b33b2e' : '#314b46';
    const stampLabel = isOff ? t.stampOffDuty : t.stampProof;
    const scx = isRtl ? px + innerPad + 40 : px + paperW - innerPad - 40;
    const scy = cursorY + 48;
    ctx.save();
    ctx.translate(scx, scy);
    ctx.rotate(isOff ? -0.09 : 0.07);
    ctx.strokeStyle = stampColor;
    ctx.fillStyle = stampColor;
    ctx.globalAlpha = 0.9;
    if (isOff) {
      ctx.lineWidth = 2.6;
      ctx.strokeRect(-38, -28, 76, 56);
      ctx.lineWidth = 0.8;
      ctx.strokeRect(-34, -24, 68, 48);
    } else {
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.font = `700 ${stampLabel.length > 6 ? 12 : 14}px ${serifFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const stampParts = wrapCanvasText(ctx, stampLabel, isOff ? 60 : 52).slice(0, 2);
    if (stampParts.length === 1) {
      ctx.fillText(stampParts[0], 0, 1);
    } else {
      ctx.fillText(stampParts[0], 0, -8);
      ctx.fillText(stampParts[1], 0, 10);
    }
    ctx.restore();

    const filename = `off-duty-slip-${compactDate(slip.date)}.png`;
    const downloadDataUrl = url => {
      const a = document.createElement('a');
      a.setAttribute('href', url);
      a.download = filename;
      document.body.append(a);
      a.click();
      a.remove();
    };

    try {
      canvas.toBlob(blob => {
        if (!blob) {
          showToast(t.pngFailed);
          return;
        }
        const url = URL.createObjectURL(blob);
        downloadDataUrl(url);
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showToast(t.pngSaved);
      }, 'image/png');
    } catch {
      try {
        downloadDataUrl(canvas.toDataURL('image/png'));
        showToast(t.pngSaved);
      } catch {
        showToast(t.pngFailed);
      }
    }
  }

  // --- Share clean tool link (R053: inside Help dialog top) ---
  function getCleanShareUrl() {
    if (/^https?:$/.test(location.protocol)) {
      return location.origin + location.pathname;
    }
    return 'https://peterkuo.github.io/off-duty-slip/';
  }

  async function shareCleanLink() {
    const t = currentMessages();
    const url = getCleanShareUrl();
    if (navigator.share) {
      try {
        await navigator.share({ title: t.appName, text: t.appName, url });
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(url);
        showToast(t.shareCopied);
        return;
      }
    } catch {
      // Fall through to manual copy attempt below.
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      showToast(ok ? t.shareCopied : t.shareFailed);
    } catch {
      showToast(t.shareFailed);
    }
  }

  // --- Event bindings ---
  el.modeOffDuty.addEventListener('click', () => {
    if (state.mode === 'off-duty') return;
    state.mode = 'off-duty';
    cancelHold(false);
    syncModeUI();
    saveState();
  });

  el.modeProof.addEventListener('click', () => {
    if (state.mode === 'proof') return;
    state.mode = 'proof';
    cancelHold(false);
    syncModeUI();
    saveState();
  });

  inputs.forEach((inp, idx) => {
    inp.addEventListener('input', () => {
      state.draft[idx] = inp.value.slice(0, 80);
      saveState();
      if (el.stampHint.classList.contains('is-warn')) setHint('');
    });
    inp.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const hasItems = collectItems().length > 0;
        if (idx < inputs.length - 1 && inp.value.trim()) {
          inputs[idx + 1].focus();
        } else if (state.mode === 'proof' && hasItems) {
          issueSlip();
        } else if (state.mode === 'off-duty' && hasItems) {
          if (event.shiftKey) {
            issueSlip();
          } else {
            el.stampBtn.focus({ preventScroll: false });
            setHint(currentMessages().enterToStampHint, false, 3200);
          }
        } else if (!hasItems) {
          setHint(currentMessages().needOneItem, true, 2600);
        }
      }
    });
  });

  el.stampBtn.addEventListener('pointerdown', event => {
    if (state.mode !== 'off-duty' || event.button > 0) return;
    beginHold();
  });
  el.stampBtn.addEventListener('pointerup', () => cancelHold(true));
  el.stampBtn.addEventListener('pointerleave', () => cancelHold(false));
  el.stampBtn.addEventListener('pointercancel', () => cancelHold(false));

  el.stampBtn.addEventListener('click', () => {
    if (state.mode === 'proof') {
      issueSlip();
      return;
    }
    if (holdCompleted) {
      holdCompleted = false;
      return;
    }
    // Gentle hint when tapped briefly without holding (keyboard/screen reader also supported).
    if (!collectItems().length) {
      setHint(currentMessages().needOneItem, true, 2600);
      el.item1.focus({ preventScroll: false });
    } else {
      setHint(currentMessages().holdTooShort, false, 2200);
    }
  });

  el.stampBtn.addEventListener('keydown', event => {
    if (state.mode !== 'off-duty') return;
    if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
      event.preventDefault();
      if (event.shiftKey) {
        issueSlip();
      } else {
        beginHold();
      }
    }
  });
  el.stampBtn.addEventListener('keyup', event => {
    if (event.key === ' ' || event.key === 'Enter') {
      cancelHold(true);
    }
  });

  el.tearBtn.addEventListener('click', () => tearActiveSlip(true));
  el.savePngBtn.addEventListener('click', () => {
    const slip = getActiveSlip();
    if (!slip) return;
    if (!slip.torn) {
      tearActiveSlip(false);
      clearTimeout(autoExportTimer);
      autoExportTimer = setTimeout(() => {
        exportSlipPng();
      }, prefersReducedMotion() ? 0 : 260);
    } else {
      exportSlipPng();
    }
  });
  el.newSlipBtn.addEventListener('click', () => {
    if (isFeeding) return;
    activeSlipId = null;
    renderActiveSlip(false);
    renderSessionStrip();
    el.item1.focus({ preventScroll: false });
    if (window.innerWidth < 860) {
      el.item1.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    }
  });

  function restoreClearedSession() {
    if (!undoSnapshot) return;
    state.slips = undoSnapshot.slips;
    state.proofSeq = undoSnapshot.proofSeq;
    state.proofSeqDate = undoSnapshot.proofSeqDate;
    activeSlipId = undoSnapshot.activeSlipId;
    undoSnapshot = null;
    saveState();
    renderActiveSlip(false);
    renderSessionStrip();
    showToast(currentMessages().restoredNotice);
  }

  el.clearSessionBtn.addEventListener('click', () => {
    if (isFeeding || !state.slips.length) return;
    undoSnapshot = {
      slips: state.slips.slice(),
      proofSeq: state.proofSeq,
      proofSeqDate: state.proofSeqDate,
      activeSlipId
    };
    state.slips = [];
    state.proofSeq = 0;
    state.proofSeqDate = '';
    activeSlipId = null;
    saveState();
    renderActiveSlip(false);
    renderSessionStrip();
    const t = currentMessages();
    showToast(t.clearedNotice, {
      duration: 4500,
      actionLabel: t.undo,
      onAction: restoreClearedSession
    });
  });

  function setClearOnClose(checked) {
    state.clearOnClose = Boolean(checked);
    syncClearOnCloseUI();
    saveState();
  }
  el.prefClearOnClose.addEventListener('change', () => setClearOnClose(el.prefClearOnClose.checked));

  function setSoundEnabled(on) {
    state.soundEnabled = Boolean(on);
    if (!state.soundEnabled) closeAudio();
    syncSoundUI();
    saveState();
  }
  el.soundToggle.addEventListener('click', () => setSoundEnabled(!state.soundEnabled));

  el.language.addEventListener('change', () => {
    const val = el.language.value;
    if (val === 'auto') {
      removeStorage(LANG_KEY);
      currentLang = detectLanguage(navigator.languages, navigator.language);
    } else if (Object.hasOwn(messages, val)) {
      writeStorage(LANG_KEY, val);
      currentLang = val;
    }
    applyTranslations();
  });

  el.help.addEventListener('click', () => {
    if (el.helpDialog.open) return;
    if (typeof el.helpDialog.showModal === 'function') el.helpDialog.showModal();
    else el.helpDialog.setAttribute('open', '');
  });

  el.shareBtn.addEventListener('click', shareCleanLink);

  document.addEventListener('keydown', event => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape' && el.helpDialog.open) {
      el.helpDialog.close();
      return;
    }
    const tag = document.activeElement?.tagName;
    if (event.key === '?' && !event.ctrlKey && !event.metaKey && !event.altKey &&
        tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
      event.preventDefault();
      if (!el.helpDialog.open && typeof el.helpDialog.showModal === 'function') {
        el.helpDialog.showModal();
      }
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      cancelHold(false);
      suspendAudio();
    }
  });

  window.addEventListener('pagehide', () => {
    cancelHold(false);
    clearTimeout(feedTimer);
    clearTimeout(toastTimer);
    clearTimeout(hintTimer);
    clearTimeout(autoExportTimer);
    closeAudio();
    if (state.clearOnClose) {
      state.draft = ['', '', ''];
      state.slips = [];
      state.proofSeq = 0;
      state.proofSeqDate = '';
      saveState();
    }
  });

  // Initial render
  syncInputsFromState();
  applyTranslations();
})();

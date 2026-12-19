(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const els = {
    boot: $('#boot'),
    grid: $('#grid'),
    empty: $('#empty'),
    count: $('#count'),
    search: $('#search'),
    skinsOnly: $('#skinsOnly'),
    statChars: $('#statChars'),
    statRigs: $('#statRigs'),
    statSkins: $('#statSkins'),
    detail: $('#detail'),
    closeDetail: $('#closeDetail'),
    detailMeta: $('#detailMeta'),
    detailName: $('#detailName'),
    detailSub: $('#detailSub'),
    skinBlock: $('#skinBlock'),
    skinChips: $('#skinChips'),
    animationBlock: $('#animationBlock'),
    animCount: $('#animCount'),
    animChips: $('#animChips'),
    downloadStatic: $('#downloadStatic'),
    openAvatar: $('#openAvatar'),
    openSource: $('#openSource'),
    canvas: $('#stageCanvas'),
    staticImg: $('#staticImg'),
    stageOverlay: $('#stageOverlay'),
    stageSpinner: $('#stageSpinner'),
    stageText: $('#stageText'),
    stageHint: $('#stageHint'),
    modeButtons: $$('.modeBtn'),
    toast: $('#toast'),
  };

  const ANIM_LABELS = {
    idle: '待机',
    idle90: '待机 90',
    static: '静态',
    happy: '开心',
    sad: '难过',
    shy: '害羞',
    angry: '生气',
    surprise: '惊讶',
    suprise: '惊讶',
    touch: '触摸',
    showup: '登场',
    show: '展示',
    show2: '展示 2',
    special: '特殊',
    kouxing1: '口型 1',
    kouxing2: '口型 2',
    kouxing3: '口型 3',
    kouxing4: '口型 4',
    kouxing5: '口型 5',
    koxing1: '口型 1',
    koxing2: '口型 2',
    koxing3: '口型 3',
    koxing4: '口型 4',
  };

  const ANIM_PRIORITY = [
    'idle', 'static', 'touch', 'happy', 'shy', 'surprise', 'suprise', 'angry', 'sad',
    'showup', 'show', 'show2', 'special', 'idle90',
  ];
  const HIDDEN_ANIMS = new Set(['bg', 'bgshow']);
  const INTERACTION_ANIMS = ['touch', 'happy', 'shy', 'surprise', 'suprise', 'angry', 'sad'];
  const CDN_BASE = 'https://cdn.jsdelivr.net/gh/gushaoyan/feise-huixiang@main/';
  const state = {
    chars: [],
    cards: new Map(),
    search: '',
    skinsOnly: false,
    detailOpen: false,
    char: null,
    rigIndex: 0,
    currentRig: null,
    mode: 'live',
    webgl: null,
    glFailed: false,
    rig: null,
    rigToken: 0,
    loadingDynamic: false,
    staticLoaded: false,
    staticError: false,
    staticSrc: null,
    staticDesired: null,
    staticFallback: false,
    staticFallbackAll: false,
    dynamicFallback: false,
    rafId: 0,
    lastFrame: 0,
    currentAnim: null,
    toastTimer: 0,
    subBase: '',
    loadTimer: 0,
  };

  function isLoop(name) {
    return typeof name === 'string' && name.indexOf('idle') === 0;
  }

  function cdnUrl(rel) {
    if (typeof rel === 'string' && rel.indexOf('../') === 0) {
      return CDN_BASE + rel.slice(3);
    }
    return rel;
  }

  function animLabel(name) {
    if (ANIM_LABELS[name]) return ANIM_LABELS[name];
    const m = /^k(?:ou|o)xing(\d+)$/.exec(name || '');
    if (m) return '口型 ' + m[1];
    return name;
  }

  function normalizeChar(c) {
    if (!c || !c.id) return c;
    c.rigs = Array.isArray(c.rigs) ? c.rigs : [];
    c.rigCount = c.rigCount || c.rigs.length;
    c.searchText = [
      c.id, c.name || '', c.englishName || '',
      ...c.rigs.map(r => (r.label || '') + ' ' + (r.id || '')),
    ].join(' ').toLowerCase();
    return c;
  }

  function init() {
    bindUI();
    loadManifest();
  }

  async function loadManifest() {
    try {
      const res = await fetch('manifest.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (!data || !Array.isArray(data.characters)) throw new Error('清单格式错误');
      state.chars = data.characters.map(normalizeChar);
      renderAll();
      els.boot.hidden = true;
    } catch (err) {
      console.error(err);
      els.boot.innerHTML = '<span>无法读取收藏清单。请通过本地服务器打开本页面（见 README）。</span>';
      els.count.textContent = '清单读取失败';
    }
  }

  function renderAll() {
    const rigs = state.chars.reduce((n, c) => n + c.rigs.length, 0);
    els.statChars.textContent = state.chars.length;
    els.statRigs.textContent = rigs;
    els.statSkins.textContent = Math.max(0, rigs - state.chars.length);
    els.grid.innerHTML = '';
    state.cards.clear();
    const frag = document.createDocumentFragment();
    for (const c of state.chars) {
      const card = makeCard(c);
      state.cards.set(c.id, card);
      frag.appendChild(card);
    }
    els.grid.appendChild(frag);
    applyFilters();
  }

  function makeCard(c) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'card';
    btn.dataset.id = c.id;
    btn.title = c.name + ' · ' + c.id;
    btn.setAttribute('aria-label', c.name + '，' + c.rigCount + ' 套立绘，点击查看');

    const art = document.createElement('span');
    art.className = 'card__art';
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.src = c.icon;
    art.appendChild(img);

    if (c.rigCount > 1) {
      const badge = document.createElement('span');
      badge.className = 'card__badge';
      badge.textContent = c.rigCount + '套';
      art.appendChild(badge);
    }

    const name = document.createElement('span');
    name.className = 'card__name';
    name.textContent = c.name;
    const id = document.createElement('span');
    id.className = 'card__id';
    id.textContent = c.id;

    btn.append(art, name, id);
    btn.addEventListener('click', () => openDetail(c));
    return btn;
  }

  function bindUI() {
    let searchTimer = 0;
    els.search.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.search = els.search.value.trim();
        applyFilters();
      }, 60);
    });

    els.skinsOnly.addEventListener('click', () => {
      state.skinsOnly = !state.skinsOnly;
      els.skinsOnly.classList.toggle('is-active', state.skinsOnly);
      els.skinsOnly.setAttribute('aria-pressed', String(state.skinsOnly));
      applyFilters();
    });

    els.closeDetail.addEventListener('click', requestCloseDetail);
    $$('[data-close]', els.detail).forEach(el => el.addEventListener('click', requestCloseDetail));
    els.modeButtons.forEach(btn => {
      btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });
    els.canvas.addEventListener('click', handleCharacterTap);
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && state.detailOpen) requestCloseDetail();
    });
    window.addEventListener('popstate', () => {
      if (state.detailOpen) hideDetail();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') state.lastFrame = 0;
    });

    els.staticImg.addEventListener('load', () => {
      state.staticLoaded = true;
      state.staticError = false;
      refreshOverlay();
    });
    els.staticImg.addEventListener('error', () => {
      if (!state.staticFallback && state.staticDesired) {
        state.staticFallback = true;
        state.staticFallbackAll = true;
        loadStaticImage();
        return;
      }
      state.staticLoaded = false;
      state.staticError = true;
      refreshOverlay();
    });
  }

  function applyFilters() {
    const q = state.search.toLowerCase();
    let shown = 0;
    for (const c of state.chars) {
      const card = state.cards.get(c.id);
      const ok = (!q || c.searchText.includes(q)) && (!state.skinsOnly || c.rigCount > 1);
      if (card) card.hidden = !ok;
      if (ok) shown++;
    }
    els.count.textContent = '显示 ' + shown + ' / ' + state.chars.length + ' 位角色';
    els.empty.hidden = shown !== 0;
  }

  function openDetail(c, rigIndex = 0) {
    if (state.detailOpen) return;
    state.detailOpen = true;
    state.char = c;
    state.rigIndex = Math.min(Math.max(0, rigIndex), Math.max(0, c.rigs.length - 1));
    state.currentRig = null;
    state.staticSrc = null;
    state.staticDesired = null;
    state.staticLoaded = false;
    state.staticError = false;
    state.staticFallback = false;
    state.loadingDynamic = false;
    state.rigToken++;
    disposeRig();
    state.currentAnim = null;
    state.subBase = '';
    state.mode = 'live';

    els.detailMeta.textContent = 'NO. ' + c.id;
    els.detailName.textContent = c.name;
    els.detailSub.textContent = '';
    els.staticImg.removeAttribute('src');
    els.animChips.innerHTML = '';
    els.animCount.textContent = '';
    buildSkinChips(c);
    updateSelectionUI();
    els.detail.classList.add('is-open');
    els.detail.setAttribute('aria-hidden', 'false');
    document.body.classList.add('no-scroll');
    try { history.pushState({ archiveDetail: true }, ''); } catch (e) { /* ignore */ }

    if (state.glFailed) {
      setMode('static', true);
      showToast('当前浏览器无法使用 WebGL，仅显示静态立绘');
    } else {
      setMode('live', true);
    }
    requestAnimationFrame(() => els.closeDetail.focus());
  }

  function requestCloseDetail() {
    if (history.state && history.state.archiveDetail) {
      history.back();
    } else {
      hideDetail();
    }
  }

  function hideDetail() {
    if (!state.detailOpen) return;
    state.detailOpen = false;
    state.rigToken++;
    state.loadingDynamic = false;
    stopLoop();
    disposeRig();
    els.detail.classList.remove('is-open');
    els.detail.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('no-scroll');
    state.currentRig = null;
    state.char = null;
    els.animChips.innerHTML = '';
    els.animCount.textContent = '';
    els.stageOverlay.classList.add('is-hidden');
  }

  function buildSkinChips(c) {
    els.skinChips.innerHTML = '';
    els.skinBlock.hidden = c.rigs.length <= 1;
    if (c.rigs.length <= 1) return;
    c.rigs.forEach((rig, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.dataset.rig = rig.id;
      btn.textContent = rig.label || ('立绘 ' + (idx + 1));
      btn.title = rig.id === c.defaultRig ? '默认立绘' : (rig.label || rig.id);
      btn.addEventListener('click', () => selectRig(idx));
      els.skinChips.appendChild(btn);
    });
  }

  function updateSelectionUI() {
    const c = state.char;
    if (!c) return;
    const rig = c.rigs[state.rigIndex] || c.rigs[0];
    if (!rig) return;
    state.currentRig = rig;

    $$('.chip', els.skinChips).forEach(chip => {
      chip.classList.toggle('is-active', chip.dataset.rig === rig.id);
    });

    els.openAvatar.href = c.avatar;
    els.openSource.href = '../data/spine/' + rig.id + '/';
    els.downloadStatic.href = cdnUrl(rig.static);
    els.downloadStatic.download = c.name + '_' + rig.id + '.webp';

    if (state.staticDesired !== rig.static) {
      state.staticDesired = rig.static;
      state.staticSrc = null;
      state.staticLoaded = false;
      state.staticError = false;
      state.staticFallback = false;
    }
    els.staticImg.alt = c.name + ' 静态立绘';
    if (state.mode === 'static') loadStaticImage();

    if (rig.label === '默认') {
      state.subBase = [c.englishName, '默认立绘'].filter(Boolean).join(' · ');
    } else {
      state.subBase = [c.englishName, rig.label].filter(Boolean).join(' · ');
    }
    updateDetailSub();
    syncModeUI();
  }

  function updateDetailSub() {
    const parts = [];
    if (state.subBase) parts.push(state.subBase);
    if (state.rig && state.currentRig && state.rig.id === state.currentRig.id) {
      const n = state.rig.animationCount;
      if (n) parts.push(n + ' 个官方动作');
    }
    els.detailSub.textContent = parts.join(' · ');
  }

  function selectRig(idx) {
    if (!state.char) return;
    if (idx === state.rigIndex) {
      if (state.mode === 'live' && state.currentRig && (!state.rig || state.rig.id !== state.currentRig.id)) {
        loadCurrentRig();
      }
      return;
    }
    state.rigIndex = idx;
    state.rigToken++;
    state.loadingDynamic = false;
    stopLoop();
    disposeRig();
    state.currentAnim = null;
    els.animChips.innerHTML = '';
    els.animCount.textContent = '';
    updateSelectionUI();
    if (state.mode === 'live') {
      if (state.glFailed) {
        setMode('static', true);
      } else {
        loadCurrentRig();
      }
    } else {
      refreshOverlay();
    }
  }

  function setMode(mode, force = false) {
    if (mode !== 'live' && mode !== 'static') return;
    if (!force && state.mode === mode) return;
    state.mode = mode;
    els.modeButtons.forEach(btn => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (mode === 'static') {
      stopLoop();
      loadStaticImage();
      syncModeUI();
      return;
    }

    if (state.glFailed) {
      setMode('static', true);
      showToast('当前浏览器无法使用 WebGL，已切换到静态立绘');
      return;
    }
    if (!state.currentRig) return;

    if (!state.rig || state.rig.id !== state.currentRig.id) {
      if (!state.loadingDynamic) loadCurrentRig();
    } else {
      syncModeUI();
      startLoop();
    }
  }

  function syncModeUI() {
    const live = state.mode === 'live';
    els.canvas.hidden = !live;
    els.staticImg.hidden = live;
    els.animationBlock.hidden = !live || !state.rig || state.loadingDynamic;
    els.stageHint.hidden = !live || !state.rig || state.loadingDynamic || !state.rig.interaction;
    refreshOverlay();
  }

  function loadStaticImage() {
    if (state.mode !== 'static') return;
    const rel = state.staticDesired;
    if (!rel || state.staticError) return;
    const useFallback = state.staticFallback || state.staticFallbackAll;
    const url = useFallback ? rel : cdnUrl(rel);
    if (state.staticSrc === url && state.staticLoaded) return;
    state.staticSrc = url;
    state.staticLoaded = false;
    state.staticError = false;
    els.staticImg.src = url;
    refreshOverlay();
  }

  function refreshOverlay() {
    let show = false;
    let text = '';
    let error = false;
    if (state.mode === 'live' && state.loadingDynamic) {
      show = true;
      text = '加载动态立绘…';
    } else if (state.mode === 'static' && !state.staticLoaded) {
      show = true;
      if (state.staticError) {
        error = true;
        text = '静态立绘尚未生成';
      } else {
        text = '加载静态立绘…';
      }
    }
    els.stageOverlay.classList.toggle('is-hidden', !show);
    els.stageOverlay.classList.toggle('is-error', error);
    if (show) {
      els.stageText.textContent = text;
      els.stageSpinner.hidden = error;
    }
  }

  function ensureWebGL() {
    if (state.webgl) return true;
    if (state.glFailed) return false;
    if (!window.spine || !window.spine.webgl) {
      state.glFailed = true;
      return false;
    }
    let gl;
    try {
      gl = els.canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        preserveDrawingBuffer: false,
      });
    } catch (e) {
      gl = null;
    }
    if (!gl) {
      state.glFailed = true;
      return false;
    }
    try {
      const renderer = new window.spine.webgl.SceneRenderer(els.canvas, gl);
      state.webgl = { gl, renderer };
      els.canvas.addEventListener('webglcontextlost', e => {
        e.preventDefault();
        state.glFailed = true;
        state.rigToken++;
        state.loadingDynamic = false;
        stopLoop();
        disposeRig();
        if (state.detailOpen) {
          setMode('static', true);
          showToast('动态立绘绘制中断，已切换到静态立绘');
        }
      });
      return true;
    } catch (e) {
      console.error(e);
      state.glFailed = true;
      return false;
    }
  }

  function stopLoop() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    state.lastFrame = 0;
  }

  function startLoop() {
    if (state.rafId) return;
    if (!state.detailOpen || state.mode !== 'live' || !state.rig) return;
    state.lastFrame = 0;
    state.rafId = requestAnimationFrame(tick);
  }

  function tick(now) {
    state.rafId = 0;
    if (!state.detailOpen || state.mode !== 'live' || !state.rig) return;
    if (!state.lastFrame) state.lastFrame = now;
    let dt = (now - state.lastFrame) / 1000;
    state.lastFrame = now;
    if (dt > 0.25) dt = 0.25;
    try {
      const rig = state.rig;
      const webgl = state.webgl;
      rig.animationState.update(dt);
      rig.animationState.apply(rig.skeleton);
      rig.skeleton.updateWorldTransform();
      webgl.gl.viewport(0, 0, els.canvas.width, els.canvas.height);
      webgl.gl.clearColor(0, 0, 0, 0);
      webgl.gl.clear(webgl.gl.COLOR_BUFFER_BIT);
      webgl.renderer.begin();
      webgl.renderer.drawSkeleton(rig.skeleton, false);
      webgl.renderer.end();
    } catch (e) {
      console.error(e);
    }
    state.rafId = requestAnimationFrame(tick);
  }

  function computeFrameBounds(sd) {
    const tmp = new window.spine.Skeleton(sd);
    tmp.setToSetupPose();
    const anim = sd.findAnimation('static') || sd.findAnimation('idle') || sd.animations[0];
    if (anim) {
      anim.apply(tmp, 0, 0, false, [], 1, window.spine.MixBlend.setup, window.spine.MixDirection.mixIn);
    }
    tmp.updateWorldTransform();
    const off = new window.spine.Vector2();
    const size = new window.spine.Vector2();
    tmp.getBounds(off, size, []);
    if (!(size.x > 0 && size.y > 0)) {
      return { x: sd.x, y: sd.y, w: sd.width, h: sd.height };
    }
    return { x: off.x, y: off.y, w: size.x, h: size.y };
  }

  function buildAnimationOrder(sd) {
    const names = sd.animations.map(a => a.name).filter(n => !HIDDEN_ANIMS.has(n));
    const priority = new Map(ANIM_PRIORITY.map((n, i) => [n, i]));
    return names.sort((a, b) => {
      const pa = priority.has(a) ? priority.get(a) : 1000;
      const pb = priority.has(b) ? priority.get(b) : 1000;
      if (pa !== pb) return pa - pb;
      return a.localeCompare(b);
    });
  }

  function buildAnimChips(rig) {
    els.animChips.innerHTML = '';
    for (const name of rig.animationOrder) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.dataset.anim = name;
      btn.textContent = animLabel(name);
      btn.title = name;
      btn.addEventListener('click', () => playAnimation(name));
      els.animChips.appendChild(btn);
    }
    els.animCount.textContent = '· ' + rig.animationOrder.length;
    setActiveAnimChip();
  }

  function setActiveAnimChip() {
    $$('.chip', els.animChips).forEach(chip => {
      chip.classList.toggle('is-active', chip.dataset.anim === state.currentAnim);
    });
  }

  function playAnimation(name) {
    const rig = state.rig;
    if (!rig) return;
    const anim = rig.animations.get(name);
    if (!anim) return;
    const loop = isLoop(name);
    state.currentAnim = name;
    rig.animationState.setAnimation(0, name, loop);
    setActiveAnimChip();
    if (state.mode === 'live' && !state.rafId) startLoop();
  }

  function handleCharacterTap() {
    if (state.mode !== 'live' || !state.rig || state.loadingDynamic) return;
    const pick = INTERACTION_ANIMS.find(n => state.rig.animations.has(n));
    if (pick) playAnimation(pick);
  }

  function loadCurrentRig() {
    if (!state.currentRig) return;
    if (!state.detailOpen) return;
    if (state.glFailed) {
      setMode('static', true);
      return;
    }
    if (!ensureWebGL()) {
      setMode('static', true);
      showToast('当前浏览器无法使用 WebGL，已切换到静态立绘');
      return;
    }

    const rig = state.currentRig;
    const token = ++state.rigToken;
    state.loadingDynamic = true;
    disposeRig();
    state.currentAnim = null;
    els.animChips.innerHTML = '';
    els.animCount.textContent = '';
    syncModeUI();

    const { gl, renderer } = state.webgl;
    const assetBase = state.dynamicFallback ? ('../data/spine/' + rig.id + '/') : (CDN_BASE + 'data/spine/' + rig.id + '/');
    const am = new window.spine.webgl.AssetManager(gl, assetBase);
    am.loadBinary(rig.id + '.skel');
    am.loadTextureAtlas(rig.id + '.atlas');
    const started = performance.now();

    const check = () => {
      if (token !== state.rigToken || !state.detailOpen) {
        try { am.dispose(); } catch (e) { /* ignore */ }
        return;
      }
      if (!am.isLoadingComplete()) {
        if (performance.now() - started > 45000) {
          failLoad(new Error('加载超时'));
          return;
        }
        state.loadTimer = setTimeout(check, 60);
        return;
      }
      try {
        const errors = am.getErrors();
        if (errors && Object.keys(errors).length) throw new Error(JSON.stringify(errors));
        const atlas = am.get(rig.id + '.atlas');
        const bin = am.get(rig.id + '.skel');
        if (!atlas || !bin) throw new Error('资源不完整');
        const sd = new window.spine.SkeletonBinary(new window.spine.AtlasAttachmentLoader(atlas))
          .readSkeletonData(bin);
        const skeleton = new window.spine.Skeleton(sd);
        skeleton.setToSetupPose();
        const stateData = new window.spine.AnimationStateData(sd);
        stateData.defaultMix = 0.12;
        const animationState = new window.spine.AnimationState(stateData);
        const animationOrder = buildAnimationOrder(sd);
        const defaultAnim = ['idle', 'idle90', 'static'].find(n => sd.findAnimation(n)) || animationOrder[0] || 'idle';
        const bounds = computeFrameBounds(sd);
        const pad = 1.17;
        let w = bounds.w * pad;
        let h = bounds.h * pad;
        if (!(w > 0 && h > 0)) throw new Error('无法计算立绘范围');
        const aspect = els.canvas.width / els.canvas.height;
        if (w / h > aspect) h = w / aspect;
        else w = h * aspect;
        renderer.camera.setViewport(w, h);
        renderer.camera.position.x = bounds.x + bounds.w / 2;
        renderer.camera.position.y = bounds.y + bounds.h / 2;

        const animations = new Map(sd.animations.map(a => [a.name, a]));
        const interaction = INTERACTION_ANIMS.some(n => animations.has(n));
        const listener = {
          complete: entry => {
            if (entry.trackIndex !== 0) return;
            if (!state.rig) return;
            if (entry.animation.name !== state.currentAnim) return;
            const anim = state.rig.animations.get(state.currentAnim);
            if (anim && anim.duration > 0 && !isLoop(state.currentAnim)) {
              playAnimation(state.rig.defaultAnim);
            }
          },
        };
        animationState.addListener(listener);

        state.rig = {
          id: rig.id,
          sd,
          skeleton,
          animationState,
          animations,
          animationOrder,
          defaultAnim,
          interaction,
          atlas,
          assetManager: am,
          listener,
          animationCount: animationOrder.length,
        };
        state.loadingDynamic = false;
        state.lastFrame = 0;
        state.currentAnim = defaultAnim;
        animationState.setAnimation(0, defaultAnim, isLoop(defaultAnim));
        buildAnimChips(state.rig);
        updateDetailSub();
        syncModeUI();
        if (state.mode === 'live') startLoop();
      } catch (err) {
        failLoad(err);
      }
    };

    const failLoad = err => {
      try { am.dispose(); } catch (e) { /* ignore */ }
      if (token !== state.rigToken) return;
      console.error(err);
      if (!state.dynamicFallback) {
        state.dynamicFallback = true;
        state.loadingDynamic = false;
        state.rig = null;
        state.currentAnim = null;
        els.animChips.innerHTML = '';
        els.animCount.textContent = '';
        loadCurrentRig();
        return;
      }
      state.loadingDynamic = false;
      state.rig = null;
      state.currentAnim = null;
      els.animChips.innerHTML = '';
      els.animCount.textContent = '';
      syncModeUI();
      if (state.mode === 'live') {
        setMode('static', true);
      }
      showToast('动态立绘加载失败，已切换到静态立绘');
    };

    check();
  }

  function disposeRig() {
    if (state.loadTimer) {
      clearTimeout(state.loadTimer);
      state.loadTimer = 0;
    }
    const rig = state.rig;
    if (!rig) return;
    try { rig.animationState && rig.animationState.clearTracks(); } catch (e) { /* ignore */ }
    try {
      if (rig.atlas && rig.atlas.pages) {
        rig.atlas.pages.forEach(page => {
          if (page.texture && typeof page.texture.dispose === 'function') page.texture.dispose();
        });
      }
    } catch (e) { /* ignore */ }
    try { rig.assetManager && rig.assetManager.dispose(); } catch (e) { /* ignore */ }
    state.rig = null;
    state.currentAnim = null;
  }

  function showToast(text, ms = 2200) {
    els.toast.textContent = text;
    els.toast.classList.add('is-show');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => els.toast.classList.remove('is-show'), ms);
  }

  init();
})();

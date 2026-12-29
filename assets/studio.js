/* Take Cut: progressive enhancement. Project pages work without JavaScript. */
(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const mobile = matchMedia('(max-width:700px)');
  const desktopThumbnails = matchMedia('(min-width:901px)');
  const staticPosters = $$('video[data-desktop-poster]').map(video=>({video,original:video.getAttribute('poster')}));
  const updatePosters = () => staticPosters.forEach(({video,original}) => {
    const next=desktopThumbnails.matches?video.dataset.desktopPoster:original;
    if(video.getAttribute('poster')!==next)video.setAttribute('poster',next);
  });
  if(desktopThumbnails.matches)updatePosters();
  desktopThumbnails.addEventListener('change',updatePosters);
  const displayCopy = text => window.TakeCutMobileCopy ? (mobile.matches ? window.TakeCutMobileCopy(text) : window.TakeCutMobileCopy.desktop(text)) : text;
  // Keep accessible names in the same language as their visible mobile labels.
  const responsiveNames = $$('[aria-label],[alt]').flatMap(element =>
    ['aria-label','alt'].flatMap(attribute => {
      const original = element.getAttribute(attribute);
      return original && (window.TakeCutMobileCopy?.(original) !== original || window.TakeCutMobileCopy?.desktop(original) !== original) ? [{element,attribute,original}] : [];
    }));
  const updateAccessibleCopy = () => responsiveNames.forEach(({element,attribute,original}) => element.setAttribute(attribute,displayCopy(original)));
  updateAccessibleCopy();
  mobile.addEventListener('change',updateAccessibleCopy);
  const connection = navigator.connection;
  let paused = reduced.matches || !!connection?.saveData || /(^|-)2g$/.test(connection?.effectiveType || '');
  const viewer = $('#projectViewer');
  const menu = $('#mobileMenu');
  document.addEventListener('keydown', event => {
    if (['Tab','ArrowLeft','ArrowRight','Home','End'].includes(event.key)) document.body.classList.add('keyboard-navigation');
  });
  document.addEventListener('pointerdown', () => document.body.classList.remove('keyboard-navigation'), {passive:true});
  // Keep keyboard navigation in the open overlay, including browsers whose
  // native video controls otherwise hand Tab focus back to browser chrome.
  [menu, viewer].filter(Boolean).forEach(dialog => dialog.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const items = [...dialog.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),video[controls],[tabindex="0"]')].filter(el => el.getClientRects().length);
    const first = items[0], last = items.at(-1);
    if (!first) return;
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }));
  const hero = $('#heroVideo');
  let activePreview = null;
  let activeFullVideo = null;
  let heroVisible = true;
  let catalog = [];
  let currentProject = '';
  let returnFocus = null;
  const canAnimate = () => !paused && !document.hidden && !viewer?.open && !menu?.open && (!activeFullVideo || activeFullVideo.paused);
  const safePlay = video => { const result = video.play(); if (result) result.catch(() => {}); };
  // Feed the same encoded mobile frames into a continuous timeline. No seek or
  // second decoder at the seam. Native looping remains the compatibility path.
  function startMobileFilm(video) {
    const Source = window.MediaSource || window.ManagedMediaSource;
    const mime = 'video/mp4; codecs="avc1.64042a"';
    const source = Source?.isTypeSupported(mime) ? new Source() : null;
    const url = source && URL.createObjectURL(source);
    const controller = new AbortController();
    const {signal} = controller;
    let buffer, film, replay = false;
    video.autoplay = false;
    video.loop = false;
    video.style.opacity = '0';
    video.addEventListener('playing',()=>video.style.removeProperty('opacity'),{once:true});
    function fallback() {
      if (signal.aborted) return;
      controller.abort();
      if (url) URL.revokeObjectURL(url);
      video.loop = true;
      video.src = film ? URL.createObjectURL(new Blob([film],{type:'video/mp4'})) : video.dataset.mobile;
      film = null;
      updateMotion();
    }
    function fill() {
      if (signal.aborted || !film || buffer.updating || source.readyState !== 'open') return;
      try {
        const ranges = buffer.buffered;
        const now = video.currentTime;
        if (!ranges.length || now < ranges.start(0)) return fallback();
        if (ranges.start(0) < now - 6) {
          buffer.remove(0,now - 3);
        } else if (ranges.end(ranges.length-1) - now < 4) {
          if (replay) return fallback();
          replay = true;
          buffer.appendBuffer(film);
        } else replay = false;
      } catch { fallback(); }
    }
    // Never expose a partially downloaded fragment as a playable loop.
    async function loadFilm() {
      try {
        const response = await fetch(video.dataset.mobile,{signal});
        if (response.status !== 200) throw new Error('Incomplete mobile film');
        film = await response.arrayBuffer();
        if (!source) return fallback();
        buffer = source.addSourceBuffer(mime);
        buffer.mode = 'sequence';
        buffer.addEventListener('error',fallback,{signal});
        buffer.appendBuffer(film);
        buffer.addEventListener('updateend',fill,{signal});
        video.addEventListener('timeupdate',fill,{signal});
      } catch { fallback(); }
    }
    if (!source) {
      video.dataset.loadingFilm = 'true';
      loadFilm();
      return;
    }
    video.addEventListener('error',fallback,{signal});
    source.addEventListener('sourceopen',loadFilm,{once:true,signal});
    video.disableRemotePlayback = true;
    video.src = url;
  }

  function stopPreview() {
    if (!activePreview) return;
    const video = activePreview.querySelector('video');
    video.pause(); video.removeAttribute('src'); video.load();
    activePreview.classList.remove('is-previewing'); activePreview = null;
  }
  function startPreview(media) {
    if (!canAnimate() || media.closest('[hidden]') || activePreview === media) return;
    stopPreview(); activePreview = media;
    const video = media.querySelector('video');
    video.muted = true; video.src = media.dataset.preview;
    video.onplaying = () => { if (activePreview === media) media.classList.add('is-previewing'); };
    safePlay(video);
    if (hero) hero.pause();
  }
  function updateMotion() {
    document.body.classList.toggle('motion-paused', paused || document.hidden);
    $$('.motion-toggle').forEach(button => {
      button.setAttribute('aria-pressed', String(paused));
      button.textContent = paused ? 'Ativar animações' : 'Pausar animações';
    });
    if (!canAnimate()) stopPreview();
    if (hero) {
      if (canAnimate() && heroVisible && !activePreview) {
        if (!hero.hasAttribute('src') && !hero.dataset.loadingFilm) {
          // Fetch the short loop fully once motion is allowed, not on reduced-motion/data-saving visits.
          hero.preload = 'auto';
          if (mobile.matches) startMobileFilm(hero);
          else hero.src = hero.dataset.desktop;
        }
        hero.muted = true;
        if (hero.hasAttribute('src')) safePlay(hero);
      } else hero.pause();
    }
  }
  $$('.motion-toggle').forEach(button => button.addEventListener('click', () => { paused = !paused; updateMotion(); }));
  reduced.addEventListener('change', () => { paused = reduced.matches; updateMotion(); });
  document.addEventListener('visibilitychange', updateMotion);
  document.addEventListener('play', event => {
    const video = event.target;
    if (!(video instanceof HTMLVideoElement) || video.closest('.hero-film,[data-preview]')) return;
    if (activeFullVideo && activeFullVideo !== video) activeFullVideo.pause();
    activeFullVideo = video; stopPreview(); hero?.pause();
  }, true);
  window.addEventListener('pagehide', () => { stopPreview(); hero?.pause(); });
  const stars = $('#starsBg');
  if (stars) {
    const layer = document.createElement('div'); layer.className = 'near-stars';
    const count = 70; // Mobile displays 55 via CSS; desktop retains its original 70.
    for (let i = 0; i < count; i++) {
      const star = document.createElement('i'); star.className = 'star';
      star.style.left = ((i % 10 + .1 + Math.random() * .8) / 10 * 100) + '%';
      star.style.top = ((Math.floor(i / 10) + .1 + Math.random() * .8) / 7 * 100) + '%';
      // Jitter one mobile star inside each of 55 cells: full coverage without
      // correlated coordinates, diagonal trails, overlaps or an obvious grid.
      if (i < 55) {
        star.style.setProperty('--mobile-x', ((i % 5 + .12 + Math.random() * .76) / 5 * 100) + '%');
        star.style.setProperty('--mobile-y', ((Math.floor(i / 5) + .12 + Math.random() * .76) / 11 * 100) + '%');
        star.style.setProperty('--mobile-size', Math.random() < .22 ? '3px' : '2px');
        star.style.setProperty('--mobile-color', Math.random() < .25 ? '#b9ffe8' : '#62ffd0');
      }
      star.style.setProperty('--duration', (5 + i % 7) + 's'); layer.append(star);
    }
    stars.append(layer);
  }
  let scrollQueued = false;
  const atmosphereRegions = $$('#home,#contact,#work,.portfolio-section,.project-film');
  const onScroll = () => {
    if (scrollQueued) return; scrollQueued = true;
    requestAnimationFrame(() => {
      $('#siteHeader')?.classList.toggle('is-scrolled', scrollY > 24);
      const zone = atmosphereRegions.find(el => { const r = el.getBoundingClientRect(); return r.top < innerHeight * .6 && r.bottom > innerHeight * .6; });
      stars?.style.setProperty('--atmosphere-opacity', zone?.id === 'home' || zone?.id === 'contact' ? '1' : zone ? '.4' : '.7');
      if (canAnimate() && fine.matches) stars?.style.setProperty('--star-shift', Math.min(scrollY * .008, 12) + 'px');
      scrollQueued = false;
    });
  };
  addEventListener('scroll', onScroll, {passive: true}); onScroll();
  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('is-visible'); reveal.unobserve(entry.target); }
    }), {threshold: .08});
    document.body.classList.add('motion-ready'); $$('[data-reveal]').forEach(el => reveal.observe(el));
    if (hero) new IntersectionObserver(entries => { heroVisible = entries[0].isIntersecting; updateMotion(); }, {threshold: .1}).observe(hero);
  }
  if (menu) {
    const toggle = $('.menu-toggle');
    const close = menu.querySelector('[data-close-menu]');
    const compact = matchMedia('(max-width:900px)');
    let timer;
    function prepare() {
      const sky = document.createElement('div');
      sky.className = 'stars-bg eclipse-sky';
      sky.setAttribute('aria-hidden', 'true');
      const field = stars?.querySelector('.near-stars');
      if (field) sky.append(field.cloneNode(true));
      const panel = document.createElement('div');
      panel.className = 'eclipse-panel';
      panel.append(menu.querySelector('nav'), menu.querySelector('.menu-bottom'));
      menu.prepend(sky);
      menu.append(panel);
      menu.querySelectorAll('nav a').forEach((link, i) => {
        const number = document.createElement('span');
        number.setAttribute('aria-hidden', 'true');
        number.textContent = String(i + 1).padStart(2, '0');
        const row = document.createElement('span');
        row.className = 'eclipse-row';
        row.append(number, ...link.childNodes);
        row.querySelector('path').setAttribute('d', 'M5 19 19 5M5 5h14v14');
        link.append(row);
        link.style.setProperty('--delay', (320 + i * 35) + 'ms');
      });
    }
    function measure() {
      const box = toggle.getBoundingClientRect();
      const x = box.left + box.width / 2, y = box.top + box.height / 2;
      const radius = Math.hypot(Math.max(x, menu.clientWidth - x), Math.max(y, menu.clientHeight - y));
      menu.style.setProperty('--x', x + 'px');
      menu.style.setProperty('--y', y + 'px');
      menu.style.setProperty('--radius', Math.ceil(radius + 5) + 'px');
    }
    function finish() {
      clearTimeout(timer);
      window.removeEventListener('resize', resize);
      menu.classList.remove('revealed');
      menu.close();
      toggle.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('dialog-open');
      updateMotion();
    }
    function resize() {
      if (compact.matches) measure();
      else finish();
    }
    function reveal() {
      if (!compact.matches) return;
      clearTimeout(timer);
      if (!menu.open) {
        if (!menu.querySelector('.eclipse-panel')) prepare();
        toggle.focus({preventScroll:true});
        menu.showModal();
        document.body.classList.add('dialog-open');
        menu.querySelector('.eclipse-panel').scrollTop = 0;
        measure();
        window.addEventListener('resize', resize);
        updateMotion();
        // Commit the collapsed circle before starting the transition.
        menu.getBoundingClientRect();
      }
      toggle.setAttribute('aria-expanded', 'true');
      menu.classList.add('revealed');
    }
    function dismiss() {
      if (!menu.classList.contains('revealed')) return;
      menu.classList.remove('revealed');
      if (reduced.matches || paused) finish();
      else timer = setTimeout(finish, 400);
    }
    toggle.addEventListener('click', reveal);
    close.addEventListener('click', () => menu.classList.contains('revealed') ? dismiss() : reveal());
    menu.addEventListener('cancel', event => { event.preventDefault(); finish(); });
    menu.querySelectorAll('a').forEach(a => a.addEventListener('click', event => {
      // Cover the page in the same frame that releases the modal.
      if (!event.defaultPrevented && !event.button && !event.metaKey && !event.ctrlKey &&
          !event.shiftKey && !event.altKey && !a.target && a.origin === location.origin &&
          a.pathname === location.pathname && a.hash && !reduced.matches) {
        document.body.classList.add('menu-cut', 'is-leaving');
        setTimeout(() => document.body.classList.remove('menu-cut', 'is-leaving'), 220);
      }
      finish();
    }));
    window.addEventListener('pagehide', () => { if (menu.open) finish(); });
  }
  const visibleMedia = new Map();
  if ('IntersectionObserver' in window) {
    const previews = new IntersectionObserver(entries => {
      entries.forEach(entry => { if (entry.intersectionRatio >= .65) visibleMedia.set(entry.target, entry.intersectionRatio); else visibleMedia.delete(entry.target); });
      if (!fine.matches) {
        const candidates = [...visibleMedia.keys()].filter(el => !el.closest('[hidden]'));
        candidates.sort((a,b) => Math.abs(a.getBoundingClientRect().top + a.clientHeight/2 - innerHeight/2) - Math.abs(b.getBoundingClientRect().top + b.clientHeight/2 - innerHeight/2));
        if (candidates[0]) startPreview(candidates[0]); else stopPreview();
      } else if (activePreview && !visibleMedia.has(activePreview)) stopPreview();
    }, {threshold: [0,.65,1]});
    $$('[data-preview]').forEach(media => previews.observe(media));
  }
  $$('[data-preview]').forEach(media => {
    const link = media.closest('a');
    link.addEventListener('pointerenter', () => { if (fine.matches) startPreview(media); });
    link.addEventListener('pointerleave', () => { if (fine.matches && activePreview === media) { stopPreview(); updateMotion(); } });
    link.addEventListener('focus', () => { if (fine.matches) startPreview(media); });
    link.addEventListener('blur', () => { if (activePreview === media) stopPreview(); });
  });
  const grid = $('#projectGrid');
  let objective = 'all', category = 'all', limit = 8;
  const cards = grid ? [...grid.children] : [];
  function applyFilters(reset = true) {
    if (!grid) return;
    stopPreview(); if (reset) limit = innerWidth <= 700 ? 4 : 8;
    const matches = cards.filter(card => (objective === 'all' || card.dataset.objective.split(' ').includes(objective)) && (category === 'all' || card.dataset.category.split('|').includes(category)));
    cards.forEach(card => { card.hidden = !matches.includes(card) || matches.indexOf(card) >= limit; });
    $('#resultCount').textContent = `${matches.length} ${matches.length === 1 ? 'projeto' : 'projetos'}`;
    $('#emptyState').hidden = matches.length > 0; $('#loadMore').hidden = matches.length <= limit;
    $$('[data-objective-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.objectiveFilter === objective)));
    $$('[data-category-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.categoryFilter === category)));
  }
  $$('[data-objective-filter]').forEach(button => button.addEventListener('click', () => { objective = button.dataset.objectiveFilter; applyFilters(); }));
  $$('[data-category-filter]').forEach(button => button.addEventListener('click', () => { category = button.dataset.categoryFilter; applyFilters(); }));
  $('[data-reset-filters]')?.addEventListener('click', () => { objective = category = 'all'; applyFilters(); $('[data-objective-filter]')?.focus(); });
  $('#loadMore')?.addEventListener('click', () => { const previous = cards.filter(c => !c.hidden); limit += 8; applyFilters(false); cards.find(c => !c.hidden && !previous.includes(c))?.querySelector('a')?.focus(); });
  applyFilters();
  function projectSequence() {
    return [...new Set($$('[data-project-card]').filter(el => !el.hidden).map(el => el.dataset.projectCard))].filter(id => catalog.some(p => p.id === id));
  }
  // Screening Room. Only the active video owns controls and a hide timer.
  let releasePlayer = () => {};
  let closingRoom = false;
  const clockText = seconds => {
    const t = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  };
  function installPlayer(media, video) {
    let hideTimer;
    const controller = new AbortController();
    const listen = (target, type, fn) => target.addEventListener(type, fn, {signal:controller.signal});
    releasePlayer = () => {
      controller.abort();
      clearTimeout(hideTimer);
      viewer.classList.remove('cinema');
      video.pause();
      if (activeFullVideo === video) activeFullVideo = null;
      video.removeAttribute('src');
      video.load();
    };
    if (!media.requestFullscreen && !video.webkitEnterFullscreen) return;
    const bar = document.createElement('div');
    bar.className = 'screen-controls';
    const paths = {
      play:'M6 4 20 12 6 20Z', pause:'M8 4v16M16 4v16',
      volume:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
      muted:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6m0-6-6 6',
      expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
      shrink:'M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6',
      cc:'M2 5h20v14H2z M10 10H6v4h4m8-4h-4v4h4'
    };
    function button(action) {
      const el = document.createElement('button');
      el.type = 'button';
      const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox','0 0 24 24');
      svg.setAttribute('aria-hidden','true');
      const path = document.createElementNS(svg.namespaceURI,'path');
      svg.append(path); el.append(svg); bar.append(el);
      el.onclick = action;
      return (name,label) => {
        path.setAttribute('d', paths[name]);
        el.setAttribute('aria-label',label);
      };
    }
    function slider(name, label, change) {
      const input = document.createElement('input');
      input.type = 'range'; input.className = name; input.min = 0; input.max = 1; input.step = '0.01';
      input.setAttribute('aria-label',label);
      input.oninput = () => change(input.valueAsNumber);
      bar.append(input);
      return input;
    }
    function paint(el, value) {
      el.value = value;
      el.style.setProperty('--fill', 100 * el.valueAsNumber / el.max + '%');
    }
    const seek = slider('seek','Posição do vídeo', t => { if (video.duration) video.currentTime = t; });
    const togglePlay = () => video.paused ? safePlay(video) : video.pause();
    const play = button(togglePlay);
    const time = document.createElement('span');
    bar.append(time);
    const sound = button(() => {
      const silent = video.muted || !video.volume;
      if (!video.volume) video.volume = 1;
      video.muted = !silent;
    });
    const volume = slider('volume','Volume', v => { video.volume = v; video.muted = !v; });
    if (/iP(ad|hone|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) volume.hidden = true;
    const track = Array.from(video.textTracks).find(t => ['captions','subtitles'].includes(t.kind));
    if (track) {
      const captions = button(() => {
        track.mode = track.mode === 'showing' ? 'hidden' : 'showing';
        captions('cc',track.mode === 'showing' ? 'Ocultar legendas' : 'Mostrar legendas');
      });
      captions('cc','Mostrar legendas');
    }
    const full = button(async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else if (media.requestFullscreen && document.fullscreenEnabled) await media.requestFullscreen();
        else video.webkitEnterFullscreen();
      } catch { video.controls = true; bar.hidden = true; }
    });
    function wake() {
      clearTimeout(hideTimer);
      viewer.classList.remove('cinema');
      if (!video.paused && !video.ended) hideTimer = setTimeout(() => {
        if (!bar.querySelector(':focus-visible') && !bar.matches(':active')) viewer.classList.add('cinema');
      },2500);
    }
    function playback() {
      play(video.paused ? 'play' : 'pause',video.paused ? 'Reproduzir' : 'Pausar');
      wake();
    }
    function progress() {
      seek.disabled = !Number.isFinite(video.duration);
      seek.max = seek.disabled ? 1 : video.duration;
      paint(seek,video.currentTime);
      time.textContent = clockText(video.currentTime) + ' / ' + clockText(video.duration);
      seek.setAttribute('aria-valuetext',time.textContent);
    }
    function audioState() {
      const silent = video.muted || !video.volume;
      sound(silent ? 'muted' : 'volume', silent ? 'Ativar som' : 'Silenciar');
      paint(volume,video.muted ? 0 : video.volume);
    }
    function fullscreen() {
      const active = document.fullscreenElement === media;
      full(active ? 'shrink' : 'expand',active ? 'Sair da tela cheia' : 'Tela cheia');
      wake();
    }
    for (const ev of ['pointermove','pointerdown','pointerup','focusin','keydown']) listen(viewer,ev,wake);
    listen(video,'click',() => { if (fine.matches || video.paused) togglePlay(); });
    listen(document,'fullscreenchange',fullscreen);
    listen(video,'volumechange',audioState);
    for (const ev of ['play','pause','ended']) listen(video,ev,playback);
    for (const ev of ['timeupdate','durationchange']) listen(video,ev,progress);
    listen(video,'error',() => { bar.hidden = true; video.controls = true; });
    playback(); progress(); audioState(); fullscreen();
    media.append(bar);
    video.controls = false;
  }

  function illuminate(media, video) {
    media.style.removeProperty('--light');
    const image = new Image();
    image.onload = () => {
      if (!media.contains(video)) return;
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return;
      ctx.drawImage(image,0,0,1,1);
      const [r,g,b] = ctx.getImageData(0,0,1,1).data;
      media.style.setProperty('--light','rgb(' + r + ' ' + g + ' ' + b + ')');
    };
    if (new URL(video.poster).origin === location.origin) image.src = video.poster;
  }
  function screeningMotion(media, link, closing = false) {
    if (reduced.matches || paused || !media.animate) return;
    const from = (link?.querySelector('img') || link)?.getBoundingClientRect();
    const to = media.getBoundingClientRect();
    const visible = from?.width && from.bottom > 0 && from.top < innerHeight && from.right > 0 && from.left < innerWidth;
    const dx = visible ? from.x + from.width/2 - to.x - to.width/2 : 0;
    const dy = visible ? from.y + from.height/2 - to.y - to.height/2 : 0;
    const scale = visible ? Math.min(from.width/to.width,from.height/to.height,1) : 1;
    const frames = [{transform:'translate('+dx+'px,'+dy+'px) scale('+scale+')',opacity:visible ? .8 : 0},{transform:'none',opacity:1}];
    media.animate(closing ? frames.reverse() : frames,{duration:closing ? 340 : 510,easing:'cubic-bezier(.22,1,.36,1)',fill:closing ? 'forwards' : 'none'});
  }

  function showProject(id) {
    if (closingRoom) return false;
    const project = catalog.find(p => p.id === id); if (!project) return false;
    const sourceLink = $$('[data-media-project]').find(link=>link.dataset.project===id);
    const mediaProject = catalog.find(p=>p.id===sourceLink?.dataset.mediaProject)||project;
    currentProject = id;
    const media = $('#viewerMedia');
    const switching = viewer.open;
    const previous = media.querySelector('video');
    const oldBox = previous?.getBoundingClientRect();
    let ghost;
    if (previous && switching && !reduced.matches && !paused && media.animate) {
      // Freeze just the outgoing frame, then release the old decoder.
      if (previous.readyState >= 2) {
        ghost = document.createElement('canvas');
        ghost.width = previous.videoWidth;
        ghost.height = previous.videoHeight;
        const context = ghost.getContext('2d');
        if (context) context.drawImage(previous,0,0);
        else ghost = null;
      }
      if (!ghost) { ghost = new Image(); ghost.alt = ''; ghost.src = previous.poster; }
    }
    releasePlayer();
    media.getAnimations?.().forEach(a => a.cancel());
    media.replaceChildren();
    function sizePlayer(w,h) {
      media.style.setProperty('--ratio', w / h);
      viewer.classList.toggle('portrait', w < h);
    }
    sizePlayer(mediaProject.width,mediaProject.height);
    const video = document.createElement('video');
    video.controls = true; video.playsInline = true; video.preload = 'metadata'; video.poster = mediaProject.thumbnail; video.src = mediaProject.fullVideo;
    const posterLink=sourceLink||$$('[data-project]').find(link=>link.dataset.project===id);
    if(desktopThumbnails.matches&&posterLink?.dataset.desktopPoster)video.poster=posterLink.dataset.desktopPoster;
    video.setAttribute('aria-label', displayCopy(project.title)); media.append(video);
    video.onloadedmetadata = () => {
      if (media.contains(video) && video.videoHeight) sizePlayer(video.videoWidth,video.videoHeight);
    };
    installPlayer(media,video);
    illuminate(media,video);
    updateViewerCopy(project);
    $('#viewerDetails').href = '/portfolio/' + project.slug + '/';
    $('#viewerCta').href = 'https://wa.me/551153044748?text=' + encodeURIComponent(`Olá, vi o projeto "${project.title}" no portfólio da Take Cut e quero conversar sobre um vídeo nesse estilo.`);
    const sequence = projectSequence(); const index = sequence.indexOf(id);
    $('#viewerPosition').textContent = `${String(index + 1).padStart(2,'0')} / ${String(sequence.length).padStart(2,'0')}`;
    $('#previousProject').disabled = $('#nextProject').disabled = sequence.length < 2;
    if (!viewer.open) { viewer.showModal(); document.body.classList.add('dialog-open'); }
    viewer.scrollTop = 0;
    if (!switching) screeningMotion(media, returnFocus);
    else {
      $('[data-close-viewer]').focus({preventScroll:true});
      if (ghost && oldBox) {
        ghost.className = 'screen-previous';
        ghost.setAttribute('aria-hidden','true');
        Object.assign(ghost.style,{left:oldBox.left+'px',top:oldBox.top+'px',width:oldBox.width+'px',height:oldBox.height+'px'});
        viewer.querySelector('.screen-previous')?.remove();
        viewer.append(ghost);
        ghost.animate([{opacity:1},{opacity:0}],320).onfinish = () => ghost.remove();
        media.animate([{opacity:0},{opacity:1}],320);
      }
    }
    if (!reduced.matches && !paused && media.animate) {
      [...viewer.querySelectorAll('.viewer-info > :not(.techniques),.viewer-navigation')].forEach((el,i) => {
        el.getAnimations().filter(a => a instanceof Animation && !a.transitionProperty).forEach(a => a.cancel());
        el.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],
          {duration:340,delay:(switching ? 0 : 80)+i*32,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'});
      });
    }
    updateMotion(); safePlay(video); return true;
  }
  function updateViewerCopy(project) {
    $('#viewerTitle').textContent = displayCopy(project.title);
    $('#viewerCategory').textContent = displayCopy(project.category.join(' / '));
    $('#viewerDescription').textContent = displayCopy(project.description);
    $('#viewerMedia video')?.setAttribute('aria-label',displayCopy(project.title));
  }
  mobile.addEventListener('change', () => {
    const project = catalog.find(p=>p.id===currentProject);
    if (viewer?.open && project) updateViewerCopy(project);
  });
  $$('a[data-project]').forEach(link => link.addEventListener('click', event => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !catalog.length) return;
    returnFocus = link; if (showProject(link.dataset.project)) event.preventDefault();
  }));
  if ($('[data-project]')) fetch('/assets/projects.json').then(response => { if (!response.ok) throw new Error('Catalog unavailable'); return response.json(); }).then(data => { if (Array.isArray(data)) catalog = data; }).catch(() => {});
  function closeRoom() {
    if (closingRoom || !viewer.open) return;
    closingRoom = true;
    $('#viewerMedia video')?.pause();
    if (paused || reduced.matches || !viewer.animate) { viewer.close(); return; }
    const active = $$('a[data-project]').find(a => a.dataset.project === currentProject && a.getClientRects().length);
    viewer.classList.add('room-leaving');
    screeningMotion($('#viewerMedia'),active,true);
    setTimeout(() => { if (viewer.open) viewer.close(); },350);
  }
  $('[data-close-viewer]')?.addEventListener('click',closeRoom);
  viewer?.addEventListener('cancel',event => { event.preventDefault(); closeRoom(); });
  viewer?.addEventListener('click',event => { if (event.target === viewer) closeRoom(); });
  viewer?.addEventListener('keydown',event => {
    if (event.target.closest('#viewerMedia') || document.fullscreenElement || event.altKey || event.ctrlKey || event.metaKey) return;
    if (['ArrowLeft','ArrowRight'].includes(event.key) && !$('#nextProject').disabled) {
      event.preventDefault();
      stepProject(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  window.addEventListener('pagehide', () => { if (viewer?.open) { releasePlayer(); viewer.close(); } });
  viewer?.addEventListener('close', () => {
    releasePlayer();
    releasePlayer = () => {};
    closingRoom = false;
    viewer.classList.remove('room-leaving');
    $('#viewerMedia').replaceChildren();
    document.body.classList.remove('dialog-open');
    returnFocus?.focus({preventScroll:true});
    updateMotion();
  });
  function stepProject(step) { const sequence = projectSequence(); const index = sequence.indexOf(currentProject); showProject(sequence[(index + step + sequence.length) % sequence.length]); }
  $('#previousProject')?.addEventListener('click', () => stepProject(-1));
  $('#nextProject')?.addEventListener('click', () => stepProject(1));
  const timeline = $('.timeline');
  if (timeline) {
    const panels = $$('.timeline-stage article');
    const tabs = $$('.timeline-track button');
    const track = $('.timeline-track');
    const stage = $('.timeline-stage');
    const [back, forward] = $$('.timeline-arrows button');
    const images = panels.map(panel => panel.querySelector('img'));
    let active = 0, requested = 0, revision = 0, pointer;
    const compact = matchMedia('(max-width:900px)');
    function prepare(i) {
      const img = images[i];
      if (!img) return;
      const data = panels[i].dataset;
      img.sizes = compact.matches ? '100vw' : 'min(840px,55vw)';
      const srcset = compact.matches ? '' : data.processDesktopSrcset;
      if (srcset) img.srcset = srcset;
      else img.removeAttribute('srcset');
      img.src = compact.matches ? img.dataset.small : data.processImage;
      img.loading = 'eager';
    }
    function position() {
      const tab = tabs[active];
      track.style.setProperty('--head', (tab.offsetLeft + tab.offsetWidth/2) + 'px');
    }
    function light(img) {
      if (mobile.matches || !img.naturalWidth) return;
      const ctx = document.createElement('canvas').getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img,0,0,1,1);
      const [r,g,b] = ctx.getImageData(0,0,1,1).data;
      stage.style.setProperty('--ambient','rgb('+r+' '+g+' '+b+')');
    }
    function display(i, animate) {
      const direction = i > active ? 1 : -1;
      const previous = images[active];
      const height = mobile.matches ? 0 : stage.offsetHeight;
      stage.querySelector('.frame-out')?.remove();
      stage.getAnimations?.({subtree:true}).forEach(fx=>{ if (fx.id==='frame-cut') fx.cancel(); });
      active = i;
      panels.forEach((panel,n)=>{
        panel.hidden = n!==i;
        tabs[n].tabIndex = n===i ? 0 : -1;
        tabs[n].setAttribute('aria-selected',String(n===i));
      });
      back.disabled = i===0;
      forward.disabled = i===tabs.length-1;
      position();
      light(images[i]);
      if (!animate || paused || reduced.matches || !stage.animate) return;
      const cut = (el,frames,duration,delay=0) => el.animate(frames,{id:'frame-cut',duration,delay,fill:'backwards',easing:'cubic-bezier(.22,1,.36,1)'});
      if (mobile.matches) {
        cut(images[i],[{opacity:.55,transform:'translate3d('+(direction*10)+'px,0,0)'},{opacity:1,transform:'none'}],230);
        cut(panels[i].querySelector('.timeline-copy'),[{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],240);
        return;
      }
      // Both shots share the same rounded viewport. Reveal from the direction
      // of travel, keeping the incoming frame opaque behind the outgoing one.
      const old = previous.cloneNode(false);
      old.loading = 'eager';
      old.classList.add('frame-out');
      old.setAttribute('aria-hidden','true');
      images[i].parentElement.append(old);
      const duration = compact.matches ? 480 : 560;
      const shift = compact.matches ? 3 : 4;
      cut(images[i],[
        {transform:'translateX('+(direction*shift)+'%) scale(1.09)'},
        {transform:'none'}
      ],duration+100);
      const exit = old.animate([
        {clipPath:'inset(0 0 0 0)',transform:'none',opacity:1},
        {clipPath:direction>0?'inset(0 100% 0 0)':'inset(0 0 0 100%)',
          transform:'translateX('+(-direction*shift)+'%) scale(1.09)',opacity:0}
      ],{id:'frame-cut',duration,easing:'cubic-bezier(.65,0,.22,1)',fill:'forwards'});
      exit.onfinish=exit.oncancel=()=>old.remove();
      if (compact.matches) cut(stage,[{height:height+'px'},{height:panels[i].offsetHeight+'px'}],300);
      [...panels[i].querySelector('.timeline-copy').children].forEach((el,n)=>{
        cut(el,[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],300,n*35);
      });
    }
    async function select(i) {
      if (i<0 || i>=tabs.length) return;
      requested=i;
      const key=++revision;
      if (i===active) return;
      const image = images[i];
      if (mobile.matches && image.complete && image.naturalWidth && image.currentSrc.endsWith(image.dataset.small)) {
        display(i,true);
        return;
      }
      prepare(i);
      try { await image.decode(); } catch {
        if (key!==revision) return;
        image.removeAttribute('srcset');
        image.src=image.dataset.small;
        try { await image.decode(); } catch { if (key===revision) requested=active; return; }
      }
      if (key===revision) display(i,true);
    }
    panels.forEach((panel,i)=>{
      images[i].dataset.small=images[i].getAttribute('src');
      panel.setAttribute('role','tabpanel');
      panel.setAttribute('aria-labelledby',tabs[i].id);
      tabs[i].setAttribute('aria-label',panel.querySelector('h3').textContent);
      tabs[i].onclick=()=>select(i);
      tabs[i].onkeydown=e=>{
        const target={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
        if (typeof target!=='number') return;
        e.preventDefault();
        tabs[target].focus({preventScroll:true});
        select(target);
      };
    });
    back.onclick=()=>select(requested-1);
    forward.onclick=()=>select(requested+1);
    stage.addEventListener('pointerdown',e=>{
      if (!compact.matches || !e.isPrimary || !e.target.closest('.timeline-frame')) return;
      pointer={id:e.pointerId,x:e.clientX,y:e.clientY};
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointercancel',()=>pointer=null);
    stage.addEventListener('pointerup',e=>{
      if (pointer?.id!==e.pointerId) return;
      const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
      pointer=null;
      if (Math.abs(dx)>stage.clientWidth*.22 && Math.abs(dx)>Math.abs(dy)*1.3) select(requested+(dx<0?1:-1));
    });
    track.hidden=false;
    $('.timeline-arrows').hidden=false;
    display(0,false);
    stage.classList.add('timeline-ready');
    function warmMobile() {
      if (!mobile.matches || connection?.saveData) return;
      images.forEach((img,i)=>{
        if (i===active) return;
        img.fetchPriority='low';
        prepare(i);
        img.decode().catch(()=>{});
      });
    }
    if (window.IntersectionObserver) {
      const preload = new IntersectionObserver(entries=>{
        if (!entries[0].isIntersecting) return;
        preload.disconnect();
        warmMobile();
      },{rootMargin:'480px 0px'});
      preload.observe(timeline);
    }
    images.forEach((img,i)=>img.onload=()=>{if (i===active) light(img);});
    function refreshTimeline() {
      ++revision;
      requested=active;
      prepare(active);
      position();
    }
    compact.addEventListener('change',refreshTimeline);
    if (window.ResizeObserver) new ResizeObserver(position).observe(track);
    else addEventListener('resize',position);
    if (window.IntersectionObserver) {
      const entrance = new IntersectionObserver(entries=>{
        if (!entries[0].isIntersecting) return;
        entrance.disconnect();
        prepare(active);
        if (!paused && !reduced.matches && timeline.animate) {
          [timeline.querySelector('h2'),stage,track].forEach((el,n)=>el.animate(
            [{opacity:0,transform:'translateY(12px)'},{opacity:1,transform:'none'}],
            {duration:520,delay:n*90,easing:'cubic-bezier(.22,1,.36,1)',fill:'backwards'}));
        }
      });
      entrance.observe(timeline);
    } else prepare(0);
  }


  const craftItems = $$('.craft-item');
  const craftAnimations = new Map();
  function finishCraft(item, expanded) {
    const state = craftAnimations.get(item);
    if (state) { state.animation.onfinish = null; state.animation.cancel(); }
    craftAnimations.delete(item);
    item.open = expanded;
    item.classList.remove('is-animating');
  }
  function toggleCraft(item, expanded) {
    const start = item.getBoundingClientRect().height;
    finishCraft(item, true);
    if (expanded) {
      const image = $('.craft-visual img');
      if (image) {
        const source=image.parentElement?.querySelector('source[media="(min-width:901px)"]');
        if(source)source.srcset=item.dataset.processDesktopSrcset||'';
        image.src = item.dataset.processImage;
      }
    }
    if (reduced.matches || paused || !item.animate) { finishCraft(item, expanded); return; }
    const end = expanded ? item.getBoundingClientRect().height : item.querySelector('summary').getBoundingClientRect().height + 1;
    item.classList.add('is-animating');
    const animation = item.animate([{height: start + 'px'}, {height: end + 'px'}], {
      duration: 320, easing: 'cubic-bezier(.22,1,.36,1)'
    });
    craftAnimations.set(item, {animation, expanded});
    animation.onfinish = () => finishCraft(item, expanded);
  }
  craftItems.forEach(item => item.querySelector('summary').addEventListener('click', event => {
    event.preventDefault();
    const expanded = !(craftAnimations.get(item)?.expanded ?? item.open);
    if (expanded) craftItems.forEach(other => {
      if (other !== item && (craftAnimations.get(other)?.expanded ?? other.open)) toggleCraft(other, false);
    });
    toggleCraft(item, expanded);
  }));
  const finishCraftAnimations = () => [...craftAnimations].forEach(([item,state]) => finishCraft(item, state.expanded));
  addEventListener('resize', finishCraftAnimations);
  reduced.addEventListener('change', finishCraftAnimations);
  const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  function filterGear() {
    const query = normalize($('#searchInput')?.value || '');
    const selected = $$('.gear-filters input:checked').map(input => input.value);
    let count = 0;
    $$('[data-gear-category]').forEach(item => { item.hidden = !(normalize(item.dataset.gearName).includes(query) && (!selected.length || selected.includes(item.dataset.gearCategory))); if (!item.hidden) count++; });
    if ($('#gearCount')) $('#gearCount').textContent = `${count} ${count === 1 ? 'equipamento' : 'equipamentos'}`;
    if ($('#gearEmpty')) $('#gearEmpty').hidden = count > 0;
  }
  $('#searchInput')?.addEventListener('input', filterGear); $$('.gear-filters input').forEach(input => input.addEventListener('change', filterGear));
  const reviews = $$('.review-slide'); let reviewIndex = 0;
  function renderReviews() { if (!reviews.length) return; reviews.forEach((r,i) => { const delta = (i - reviewIndex + reviews.length) % reviews.length; const slot = ['center','right-near','right-far'][delta] || (delta===reviews.length-1?'left-near':delta===reviews.length-2?'left-far':'off'); r.dataset.slot=slot; const current=slot==='center'; r.toggleAttribute('inert',!current && slot==='off'); r.setAttribute('aria-hidden',slot==='off'?'true':'false'); r.querySelector('.review-promote').tabIndex=current||slot==='off'?-1:0; r.querySelector('small a').tabIndex=current?0:-1; }); $('#reviewPosition').textContent = `${String(reviewIndex+1).padStart(2,'0')} / ${String(reviews.length).padStart(2,'0')}`; }
  function stepReview(step) {
    if (reviews.length<2) return;
    if (mobile.matches) {
      if (reviewIndex+step<0 || reviewIndex+step>=reviews.length) return;
      return shiftPocket(step);
    }
    reviewIndex = (reviewIndex + step + reviews.length) % reviews.length;
    renderReviews();
  }
  $$('[data-review-step]').forEach(button => button.addEventListener('click', () => stepReview(Number(button.dataset.reviewStep))));
  $$('[data-review-select]').forEach(button => button.addEventListener('click', () => { reviewIndex=Number(button.dataset.reviewSelect); renderReviews(); }));
  renderReviews();
  let touch = null;
  $('.reviews-stage')?.addEventListener('touchstart', event => { if (!mobile.matches) touch = event.changedTouches[0]; }, {passive:true});
  $('.reviews-stage')?.addEventListener('touchend', event => { if (mobile.matches || !touch) return; const end = event.changedTouches[0]; const dx = end.clientX - touch.clientX; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(end.clientY-touch.clientY)) stepReview(dx > 0 ? -1 : 1); touch = null; }, {passive:true});
  const gravityStage = $('.reviews-stage');
  const initials = reviews.map(card => card.querySelector('.review-avatar').textContent);
  const ease = 'cubic-bezier(.22,1,.36,1)';
  let drag, pocketEvents, assembly, assembled = false;
  const effects = new Set();
  function animatePocket(el, frames, duration, delay=0, easing=ease) {
    if (!el.animate || paused || reduced.matches) return;
    const fx = el.animate(frames,{duration,delay,easing,fill:'backwards'});
    effects.add(fx);
    fx.onfinish = fx.oncancel = () => effects.delete(fx);
    return fx;
  }
  function clearPocket() {
    effects.forEach(fx => fx.cancel());
    effects.clear();
    gravityStage.querySelector('.pocket-out')?.remove();
    reviews[reviewIndex].style.removeProperty('transform');
    drag = null;
  }
  function syncPocket() {
    $('[data-review-step="-1"]').disabled = reviewIndex===0;
    $('[data-review-step="1"]').disabled = reviewIndex===reviews.length-1;
    reviews.forEach((card,i) => {
      const active = i === reviewIndex;
      card.toggleAttribute('inert',!active);
      card.setAttribute('aria-hidden',String(!active));
      card.querySelector('.review-promote').tabIndex = -1;
      card.querySelector('.review-avatar').textContent = Array.from(card.querySelector('strong').textContent.trim())[0]?.toLocaleUpperCase('pt-BR') || '';
    });
  }
  function shiftPocket(step) {
    const outgoing = reviews[reviewIndex];
    const height = gravityStage.offsetHeight;
    const start = getComputedStyle(outgoing).transform;
    // A swipe has already covered part of the exit. Continue from the finger's position.
    const progress = drag ? Math.min(1,Math.abs(drag.distance || 0)/drag.width) : 0;
    const exitTime = Math.round(390 - 210*progress);
    clearPocket();
    if (!paused && !reduced.matches && outgoing.animate) {
      const copy = outgoing.cloneNode(true);
      copy.classList.add('pocket-out');
      copy.querySelector('.review-promote')?.remove();
      copy.inert = true;
      copy.setAttribute('aria-hidden','true');
      gravityStage.append(copy);
      const fx = animatePocket(copy,[
        {transform:start,opacity:1},
        {opacity:1,offset:.88},
        {transform:'translate3d('+(-step*116)+'%,-10px,0) rotate('+(-step*7)+'deg) scale(.97)',opacity:0}
      ],exitTime,0,'cubic-bezier(.32,.02,.26,1)');
      fx.addEventListener('finish',()=>copy.remove());
    }
    reviewIndex += step;
    renderReviews();
    syncPocket();
    if (paused || reduced.matches || !outgoing.animate) return;

    const next = reviews[reviewIndex];
    const lift = Math.round(exitTime*.28);
    // Lift the next card from the first visible layer, keeping the deck behind it.
    animatePocket(gravityStage,[{height:height+'px'},{height:next.offsetHeight+'px'}],410,
      next.offsetHeight<height ? Math.round(exitTime*.58) : 0);
    animatePocket(next,[
      {transform:'translate3d(0,-12px,-30px) scale(.95)',borderColor:'#ffffff12'},
      {transform:'translate3d('+(step*4)+'px,3px,0) scale(1.005)',borderColor:'#00ffb25e',offset:.68},
      {transform:'translate3d(0,0,0) scale(1)',borderColor:'#ffffff1a'}
    ],510,lift,'cubic-bezier(.23,.72,.26,1)');
    const quote = next.querySelector('blockquote');
    animatePocket(quote,[
      {transform:'translate3d('+(step*16)+'px,6px,0)',opacity:0},
      {transform:'none',opacity:1}
    ],390,lift);
    for (const el of next.querySelectorAll('figcaption,small')) {
      animatePocket(el,[{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],360,lift+82);
    }
    animatePocket(next.querySelector('.review-avatar'),[
      {transform:'scale(.78)'},{transform:'scale(1.07)',offset:.6},{transform:'scale(1)'}
    ],350,lift+90,'ease-out');
    const arrow = gravityStage.parentElement.querySelector('[data-review-step="'+step+'"] svg');
    if (arrow) animatePocket(arrow,[
      {transform:'translateX(0)'},{transform:'translateX('+(step*5)+'px)',offset:.45},{transform:'translateX(0)'}
    ],430);
    animatePocket($('#reviewPosition'),[{opacity:.25,transform:'translateX('+(step*10)+'px)',color:'#00ffb2'},{opacity:1,transform:'none',color:'#a3a3a8'}],400);
    for (const card of reviews.filter(c=>c.dataset.slot.startsWith('right'))) {
      const near = card.dataset.slot==='right-near';
      const pose = getComputedStyle(card);
      animatePocket(card,[
        {transform:near?'translate3d(0,-24px,-60px) scale(.9)':'translate3d(0,-32px,-85px) scale(.86)',opacity:near ? .55 : 0},
        {transform:pose.transform,opacity:pose.opacity}
      ],460,lift+(near?0:60));
    }
  }
  function configurePocket() {
    if (!gravityStage || !reviews.length) return;
    pocketEvents?.abort();
    assembly?.disconnect();
    clearPocket();
    if (!mobile.matches) {
      $$('[data-review-step]').forEach(button=>button.disabled=false);
      reviews.forEach((card,i)=>card.querySelector('.review-avatar').textContent=initials[i]);
      renderReviews();
      return;
    }
    syncPocket();
    if (!assembled && window.IntersectionObserver) {
      assembly = new IntersectionObserver(entries=>{
        if (!entries[0].isIntersecting || !mobile.matches) return;
        assembled = true;
        assembly.disconnect();
        animatePocket($('.reviews-heading'),[{opacity:0},{opacity:1}],300);
        animatePocket(gravityStage,[{opacity:0,transform:'translateY(24px) scale(.94)'},{opacity:1,transform:'none'}],560,50);
        for (const card of reviews.filter(c=>c.dataset.slot.startsWith('right'))) {
          animatePocket(card,[{transform:'translateY(0) scale(.9)',opacity:0},{transform:getComputedStyle(card).transform,opacity:getComputedStyle(card).opacity}],460,190);
        }
        animatePocket($('.review-controls'),[{opacity:0},{opacity:1}],300,300);
      });
      assembly.observe(gravityStage);
    }
    if (reviews.length < 2) return;
    pocketEvents = new AbortController();
    const on = (type,fn) => gravityStage.addEventListener(type,fn,{signal:pocketEvents.signal,passive:true});
    on('pointerdown',e=>{
      if (!e.isPrimary || e.button || e.target.closest('a,button')) return;
      clearPocket();
      drag = {id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp,width:gravityStage.clientWidth};
      gravityStage.setPointerCapture(e.pointerId);
    });
    on('pointermove',e=>{
      if (drag?.id !== e.pointerId) return;
      const x=e.clientX-drag.x,y=e.clientY-drag.y;
      if (!drag.horizontal) {
        if (Math.max(Math.abs(x),Math.abs(y))<8) return;
        if (Math.abs(x)<Math.abs(y)*1.25) { drag=null; return; }
        drag.horizontal=true;
      }
      if (paused || reduced.matches) return;
      const blocked = x>0 ? reviewIndex===0 : reviewIndex===reviews.length-1;
      drag.distance = blocked ? x*.16 : x;
      const tilt = Math.max(-6,Math.min(6,drag.distance/drag.width*7));
      reviews[reviewIndex].style.transform='translate3d('+drag.distance+'px,0,0) rotate('+tilt+'deg)';
    });
    function end(e) {
      if (drag?.id !== e.pointerId) return;
      const dx=e.clientX-drag.x, distance=Math.abs(dx);
      const step=dx>0?-1:1;
      const withinBounds=reviewIndex+step>=0 && reviewIndex+step<reviews.length;
      if (e.type==='pointerup' && drag.horizontal && withinBounds && (distance>=drag.width*.25 || (distance>32 && distance/(e.timeStamp-drag.time)>.55))) {
        stepReview(step);
      } else {
        const card=reviews[reviewIndex];
        if (card.style.transform) animatePocket(card,[{transform:card.style.transform},{transform:'none'}],300);
        card.style.removeProperty('transform');
        drag=null;
      }
    }
    on('pointerup',end);
    on('pointercancel',end);
    on('lostpointercapture',end);
  }
  mobile.addEventListener('change',configurePocket);
  configurePocket();

  let gravityFrame=0;
  function gravityReset(){ if(!gravityStage)return; cancelAnimationFrame(gravityFrame);gravityFrame=0;gravityStage.style.removeProperty('--gravity-x');gravityStage.style.removeProperty('--gravity-y'); }
  gravityStage?.addEventListener('pointermove',event=>{if(!desktopThumbnails.matches||!fine.matches||!canAnimate()||reduced.matches)return;const rect=gravityStage.getBoundingClientRect();const x=(event.clientX-rect.left)/rect.width-.5;const y=(event.clientY-rect.top)/rect.height-.5;if(gravityFrame)cancelAnimationFrame(gravityFrame);gravityFrame=requestAnimationFrame(()=>{gravityStage.style.setProperty('--gravity-x',`${(x*12).toFixed(1)}px`);gravityStage.style.setProperty('--gravity-y',`${(y*8).toFixed(1)}px`);gravityFrame=0;});},{passive:true});
  gravityStage?.addEventListener('pointerleave',gravityReset);
  desktopThumbnails.addEventListener('change',gravityReset);reduced.addEventListener('change',gravityReset);
  const cursor = $('.custom-cursor');
  document.addEventListener('pointermove', event => {
    const active = fine.matches && !reduced.matches && !paused && !!event.target.closest('.work-media') && !viewer.open;
    cursor.classList.toggle('is-active', active);
    if (active) cursor.style.transform = `translate(${event.clientX-33}px,${event.clientY-33}px)`;
  }, {passive:true});
  document.addEventListener('pointerleave', () => cursor.classList.remove('is-active'));
  document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target || link.hasAttribute('download') || reduced.matches) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || !/^https?:$/.test(url.protocol) || url.pathname === location.pathname) return;
    if (menu?.contains(link)) document.body.classList.add('menu-cut');
    event.preventDefault(); document.body.classList.add('is-leaving'); stopPreview();
    setTimeout(() => location.assign(url.href), 220);
  });
  addEventListener('pageshow', () => document.body.classList.remove('is-leaving', 'menu-cut'));
  updateMotion();
})();
// Blender card: independent original-pixel foreground, empty background and light.
(() => {
 const media=matchMedia('(min-width:901px) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
 document.querySelectorAll('.blender-depth').forEach(card=>{
  let frame=0,x=0,y=0,tx=0,ty=0,scale=1,targetScale=1,active=false;
  const allowed=()=>media.matches&&!document.hidden&&!document.body.classList.contains('motion-paused');
  let lastFrame=0;
  function paint(time){
   const dt=lastFrame ? Math.min(40,time-lastFrame) : 16;
   lastFrame=time;
   const blend=1-Math.exp(-dt/(active?105:165));
   x+=(tx-x)*blend;y+=(ty-y)*blend;scale+=(targetScale-scale)*blend;
   card.style.setProperty('--depth-x',(x*11)+'px');card.style.setProperty('--depth-y',(y*8)+'px');
   card.style.setProperty('--depth-bg-x',(-x*5)+'px');card.style.setProperty('--depth-bg-y',(-y*4)+'px');
   card.style.setProperty('--depth-at-x',(x*10)+'px');card.style.setProperty('--depth-at-y',(y*8)+'px');
   card.style.setProperty('--depth-ry',(x*2)+'deg');card.style.setProperty('--depth-rx',(-y*1.5)+'deg');card.style.setProperty('--depth-scale',scale);
   if(Math.abs(tx-x)+Math.abs(ty-y)+Math.abs(targetScale-scale)>.001)frame=requestAnimationFrame(paint);else{frame=lastFrame=0;if(!active)card.classList.remove('depth-active');}
  }
  function run(){if(!frame)frame=requestAnimationFrame(paint);}
  function leave(){active=false;tx=ty=0;targetScale=1;run();}
  function move(e){if(!allowed()||e.pointerType==='touch')return;const r=card.getBoundingClientRect();tx=Math.max(-1,Math.min(1,2*(e.clientX-r.left)/r.width-1));ty=Math.max(-1,Math.min(1,2*(e.clientY-r.top)/r.height-1));targetScale=1.014;active=true;card.classList.add('depth-active');run();}
  function setup(){card.removeEventListener('pointermove',move);card.removeEventListener('pointerleave',leave);cancelAnimationFrame(frame);frame=0;x=y=tx=ty=0;scale=targetScale=1;active=false;card.classList.remove('depth-active');['x','y','rx','ry','scale','bg-x','bg-y','at-x','at-y'].forEach(v=>card.style.removeProperty('--depth-'+v));if(allowed()){card.addEventListener('pointermove',move);card.addEventListener('pointerleave',leave);}}
  media.addEventListener('change',setup);new MutationObserver(setup).observe(document.body,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',setup);setup();
 });
})();

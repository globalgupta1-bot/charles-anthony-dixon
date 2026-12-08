(() => {
  'use strict';

  const root = document.documentElement;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const spotlightPointer = matchMedia('(hover: hover) and (pointer: fine)');
  const header = document.querySelector('.site-header');
  const hero = document.querySelector('.hero');
  const menu = document.querySelector('[data-menu]');
  const menuButton = document.querySelector('[data-open-menu]');
  const vinyl = document.querySelector('.vinyl');
  const vinylPin = document.querySelector('.vinyl-pin');
  const mark = document.querySelector('.mark-chapter');
  const markPin = document.querySelector('.mark-pin');
  const ticker = document.querySelector('.ticker');
  const tickerTrack = document.querySelector('[data-ticker]');
  const field = document.querySelector('[data-spotlight]');
  const reveal = [...document.querySelectorAll('[data-reveal]')];
  const drift = [...document.querySelectorAll('[data-drift]')];
  const headerLinks = [...document.querySelectorAll('.header-nav a')].map((link) => ({
    link, section: document.querySelector(link.hash)
  }));

  const clamp = (value) => Math.max(0, Math.min(1, value));
  const smoothstep = (value) => value * value * (3 - 2 * value);
  const phase = (value, start, end) => smoothstep(clamp((value - start) / (end - start)));

  let measurements;
  let frame;
  let pointer;

  function position(element, value) {
    return element.getBoundingClientRect().top + value;
  }

  function measure(scroll) {
    return {
      viewport: innerHeight,
      maximum: Math.max(1, root.scrollHeight - innerHeight),
      headerHeight: header.offsetHeight,
      heroHeight: hero.offsetHeight,
      vinyl: { top: position(vinyl, scroll) - parseFloat(getComputedStyle(vinylPin).top || 0), span: Math.max(1, vinyl.offsetHeight - vinylPin.offsetHeight) },
      mark: { top: position(mark, scroll), span: Math.max(1, mark.offsetHeight - markPin.offsetHeight) },
      ticker: position(ticker, scroll),
      heroFooter: position(document.querySelector('#contact'), scroll),
      reveal: reveal.map((element) => ({ element, top: position(element, scroll) - getRevealOffset(element) })),
      drift: drift.map((element) => ({ element, card: element.parentElement })),
      headerLinks: headerLinks.map(({ link, section }) => ({ link, top: position(section, scroll), bottom: position(section, scroll) + section.offsetHeight }))
    };
  }

  function getRevealOffset(element) {
    const value = parseFloat(element.style.getPropertyValue('--reveal'));
    return Number.isFinite(value) ? 2.4 * parseFloat(getComputedStyle(root).fontSize) * (1 - value) : 0;
  }

  function setProgress(element, property, progress) {
    const value = progress.toFixed(4);
    if (element.style.getPropertyValue(property) !== value) element.style.setProperty(property, value);
  }

  function draw() {
    frame = undefined;
    const scroll = scrollY;
    measurements ??= measure(scroll);
    const bounds = measurements;
    header.classList.toggle('has-scrolled', scroll > Math.min(240, bounds.heroHeight * .32));
    const active = scroll + bounds.headerHeight + bounds.viewport * .19;
    for (const { link, top, bottom } of bounds.headerLinks) {
      if (active >= top && active < bottom) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }

    setProgress(root, '--site-progress', clamp(scroll / bounds.maximum));
    if (motion.matches) return;

    const vinylPosition = clamp((scroll - bounds.vinyl.top) / bounds.vinyl.span);
    setProgress(vinyl, '--disc-pull', phase(vinylPosition, .015, .49));
    setProgress(vinyl, '--disc-seat', phase(vinylPosition, .4, .84));
    setProgress(vinyl, '--sleeve', phase(vinylPosition, .28, .78));
    setProgress(vinyl, '--vinyl-exit', phase(vinylPosition, .85, 1));

    const markPosition = clamp((scroll - bounds.mark.top) / bounds.mark.span);
    setProgress(mark, '--mark-light', phase(markPosition, .28, .96));
    setProgress(tickerTrack, '--ticker', clamp((scroll - bounds.ticker + bounds.viewport) / Math.max(1, bounds.maximum - bounds.heroFooter + bounds.viewport)));

    for (const { element, top } of bounds.reveal) {
      setProgress(element, '--reveal', phase(scroll + bounds.viewport, top + 8, top + bounds.viewport * .41));
    }

    for (const { element, card } of bounds.drift) {
      const rect = card.getBoundingClientRect();
      if (rect.bottom >= 0 && rect.top <= bounds.viewport) {
        setProgress(element, '--drift', clamp((bounds.viewport - rect.top) / (bounds.viewport + rect.height)));
      }
    }

    if (pointer && spotlightPointer.matches) {
      const rect = field.getBoundingClientRect();
      const x = pointer[0] - rect.left;
      const y = pointer[1] - rect.top;
      const inside = x >= 0 && x <= rect.width && y >= 0 && y <= rect.height;
      field.classList.toggle('has-spot', inside);
      if (inside) {
        field.style.setProperty('--spot-x', `${Math.round(x)}px`);
        field.style.setProperty('--spot-y', `${Math.round(y)}px`);
      }
    }
  }

  function requestDraw() {
    frame ??= requestAnimationFrame(draw);
  }

  function invalidate() {
    measurements = undefined;
    requestDraw();
  }

  function applyMotion() {
    root.toggleAttribute('data-motion', !motion.matches);
    if (motion.matches) field.classList.remove('has-spot');
    invalidate();
  }

  addEventListener('scroll', requestDraw, { passive: true });
  addEventListener('resize', invalidate, { passive: true });
  addEventListener('pageshow', invalidate);
  document.fonts?.ready.then(invalidate);
  if ('ResizeObserver' in window) new ResizeObserver(invalidate).observe(document.body);
  motion.addEventListener('change', applyMotion);
  spotlightPointer.addEventListener('change', () => field.classList.remove('has-spot'));

  field.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || !spotlightPointer.matches || motion.matches) return;
    pointer = [event.clientX, event.clientY];
    requestDraw();
  }, { passive: true });
  field.addEventListener('pointerleave', () => {
    pointer = undefined;
    field.classList.remove('has-spot');
  });

  function closeOnBackdrop(dialog) {
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
  }

  const song = document.querySelector('[data-song]');
  const playSong = document.querySelector('[data-play-song]');
  const songStatus = document.querySelector('[data-song-status]');

  function reportSongError() {
    songStatus.textContent = 'The player could not load the song. Open the original post on Substack to listen.';
    songStatus.hidden = false;
  }

  playSong.hidden = false;
  playSong.setAttribute('aria-expanded', 'false');
  playSong.addEventListener('click', () => {
    songStatus.hidden = true;
    song.hidden = false;
    playSong.setAttribute('aria-expanded', 'true');
    if (!song.getAttribute('src') || song.error) song.src = song.dataset.song;
    if (song.paused) song.play().catch(reportSongError);
    else song.pause();
  });
  song.addEventListener('play', () => { playSong.firstChild.textContent = 'Pause song '; });
  song.addEventListener('pause', () => { playSong.firstChild.textContent = 'Play song '; });
  song.addEventListener('error', reportSongError);

  const performanceDialog = document.querySelector('[data-performance-dialog]');
  const performancePlayer = performanceDialog.querySelector('[data-performance-player]');

  if (typeof performanceDialog.showModal === 'function') {
    document.querySelectorAll('[data-performance]').forEach((link) => {
      link.setAttribute('aria-haspopup', 'dialog');
      link.addEventListener('click', (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        song.pause();
        const player = document.createElement('iframe');
        player.title = 'He Keeps Doing Great Things For Me, a vocal cover by Charles Anthony Dixon';
        player.referrerPolicy = 'strict-origin-when-cross-origin';
        player.allow = 'encrypted-media; fullscreen; picture-in-picture';
        player.allowFullscreen = true;
        player.src = 'https://www.youtube-nocookie.com/embed/7GugdsSMzko?playsinline=1';
        performancePlayer.replaceChildren(player);
        performanceDialog.showModal();
      });
    });
    performanceDialog.addEventListener('close', () => performancePlayer.replaceChildren());
    closeOnBackdrop(performanceDialog);
  }

  if (typeof menu.showModal === 'function') {
    menuButton.hidden = false;
    menuButton.setAttribute('aria-haspopup', 'dialog');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.addEventListener('click', () => menu.showModal());
    menu.addEventListener('close', () => menuButton.setAttribute('aria-expanded', 'false'));
    menuButton.addEventListener('click', () => menuButton.setAttribute('aria-expanded', 'true'));
    menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
      menu.close();
      const destination = document.querySelector(link.hash);
      if (!destination.hasAttribute('tabindex')) destination.setAttribute('tabindex', '-1');
      destination.focus({ preventScroll: true });
    }));
    closeOnBackdrop(menu);
    root.setAttribute('data-interactions', '');
  }

  const fan = document.querySelector('[data-fan]');
  const fanStage = fan.querySelector('[data-fan-stage]');
  const fanCovers = [...fanStage.querySelectorAll('[data-photo]')];
  const fanTitle = fan.querySelector('[data-fan-title]');
  const fanCount = fan.querySelector('[data-fan-count]');
  const gallery = document.querySelector('[data-gallery]');
  const galleryItems = [...gallery.querySelectorAll('[data-photo]')];
  const photoDialog = document.querySelector('[data-photo-dialog]');
  const photoImage = photoDialog.querySelector('[data-photo-image]');
  const photoTitle = photoDialog.querySelector('[data-photo-title]');
  const photoCount = photoDialog.querySelector('[data-photo-count]');
  let fanIndex = 2;
  let dialogIndex = 0;
  let dialogItems = galleryItems;
  let swipe;
  let preventFanClick = false;

  const wrap = (index, items) => (index + items.length) % items.length;

  function updateFan(index) {
    fanIndex = wrap(index, fanCovers);
    fanCovers.forEach((cover, coverIndex) => {
      const center = Math.floor(fanCovers.length / 2);
      const offset = wrap(coverIndex - fanIndex + center, fanCovers) - center;
      const depth = Math.abs(offset);
      cover.style.setProperty('--offset', offset);
      cover.style.setProperty('--depth', depth);
      cover.style.setProperty('--cover-opacity', depth === 3 ? 0 : 1 - depth * .13);
      cover.style.zIndex = fanCovers.length - depth;
      cover.tabIndex = offset === 0 ? 0 : -1;
      cover.setAttribute('aria-current', String(offset === 0));
      if (offset === 0) cover.removeAttribute('aria-hidden');
      else if (depth === 3) cover.setAttribute('aria-hidden', 'true');
      else cover.removeAttribute('aria-hidden');
    });
    fanTitle.textContent = fanCovers[fanIndex].dataset.title;
    fanCount.textContent = `${fanIndex + 1} / ${fanCovers.length}`;
  }

  function showPhoto(index) {
    dialogIndex = wrap(index, dialogItems);
    const item = dialogItems[dialogIndex];
    photoTitle.textContent = item.dataset.title;
    photoCount.textContent = `${dialogIndex + 1} of ${dialogItems.length}`;
    photoImage.alt = item.querySelector('img').alt;
    photoImage.src = item.href;
  }

  function openPhoto(items, item) {
    dialogItems = items;
    showPhoto(items.indexOf(item));
    photoDialog.showModal();
  }

  function arrowNavigation(event, go) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    go(event.key === 'ArrowLeft' ? -1 : 1);
  }

  function changeFan(delta) {
    const focusedCover = fanCovers.includes(document.activeElement);
    updateFan(fanIndex + delta);
    if (focusedCover) fanCovers[fanIndex].focus({ preventScroll: true });
  }

  fan.setAttribute('data-enhanced', '');
  updateFan(fanIndex);
  fan.querySelector('[data-fan-controls]').hidden = false;
  fan.querySelector('[data-fan-hint]').hidden = false;
  fan.querySelector('[data-fan-prev]').addEventListener('click', () => changeFan(-1));
  fan.querySelector('[data-fan-next]').addEventListener('click', () => changeFan(1));
  fan.addEventListener('keydown', (event) => arrowNavigation(event, changeFan));

  fanStage.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    preventFanClick = false;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });
  addEventListener('pointerup', (event) => {
    if (swipe?.id !== event.pointerId) return;
    const delta = event.clientX - swipe.x;
    const vertical = event.clientY - swipe.y;
    swipe = undefined;
    if (Math.abs(delta) < 38 || Math.abs(delta) < Math.abs(vertical)) return;
    preventFanClick = true;
    changeFan(delta > 0 ? -1 : 1);
  });
  fanStage.addEventListener('pointercancel', () => { swipe = undefined; });
  fanStage.addEventListener('dragstart', (event) => event.preventDefault());
  fanStage.addEventListener('click', (event) => {
    const cover = event.target.closest('[data-photo]');
    if (!cover || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (preventFanClick && event.detail > 0) {
      preventFanClick = false;
      event.preventDefault();
      return;
    }
    if (cover !== fanCovers[fanIndex]) {
      event.preventDefault();
      updateFan(fanCovers.indexOf(cover));
    } else if (typeof photoDialog.showModal === 'function') {
      event.preventDefault();
      openPhoto(fanCovers, cover);
    }
  });

  let drag;
  let suppressGalleryClick = false;
  const galleryControls = document.querySelector('[data-gallery-controls]');
  const galleryPrev = galleryControls.querySelector('[data-gallery-prev]');
  const galleryNext = galleryControls.querySelector('[data-gallery-next]');

  function moveGallery(delta) {
    const first = galleryItems[0].getBoundingClientRect();
    const second = galleryItems[1].getBoundingClientRect();
    gallery.scrollBy({ left: (second.left - first.left) * delta, behavior: motion.matches ? 'instant' : 'smooth' });
  }

  function updateGallery() {
    galleryPrev.disabled = gallery.scrollLeft <= 1;
    galleryNext.disabled = gallery.scrollLeft >= gallery.scrollWidth - gallery.clientWidth - 1;
  }

  galleryControls.hidden = false;
  galleryPrev.addEventListener('click', () => moveGallery(-1));
  galleryNext.addEventListener('click', () => moveGallery(1));
  gallery.addEventListener('scroll', updateGallery, { passive: true });
  addEventListener('resize', updateGallery, { passive: true });
  updateGallery();

  const extras = document.querySelector('[data-extras]');
  const extrasControls = document.querySelector('[data-extras-controls]');
  const extrasPrev = extrasControls.querySelector('[data-extras-prev]');
  const extrasNext = extrasControls.querySelector('[data-extras-next]');

  function updateExtras() {
    extrasPrev.disabled = extras.scrollLeft <= 1;
    extrasNext.disabled = extras.scrollLeft >= extras.scrollWidth - extras.clientWidth - 1;
  }

  function moveExtras(delta) {
    const first = extras.children[0].getBoundingClientRect();
    const second = extras.children[1].getBoundingClientRect();
    extras.scrollBy({ left: (second.left - first.left) * delta, behavior: motion.matches ? 'instant' : 'smooth' });
  }

  extrasControls.hidden = false;
  extrasPrev.addEventListener('click', () => moveExtras(-1));
  extrasNext.addEventListener('click', () => moveExtras(1));
  extras.addEventListener('scroll', updateExtras, { passive: true });
  addEventListener('resize', updateExtras, { passive: true });
  updateExtras();

  gallery.addEventListener('pointerdown', (event) => {
    suppressGalleryClick = false;
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, start: gallery.scrollLeft, moving: false };
  });
  gallery.addEventListener('pointermove', (event) => {
    if (drag?.id !== event.pointerId) return;
    const delta = event.clientX - drag.x;
    if (!drag.moving && Math.abs(delta) < 6) return;
    if (!drag.moving) {
      drag.moving = true;
      gallery.setPointerCapture(event.pointerId);
      gallery.classList.add('is-dragging');
    }
    gallery.scrollLeft = drag.start - delta;
  });

  function finishDrag(event) {
    if (drag?.id !== event.pointerId) return;
    suppressGalleryClick = drag.moving;
    drag = undefined;
    gallery.classList.remove('is-dragging');
  }

  addEventListener('pointerup', finishDrag);
  gallery.addEventListener('pointercancel', finishDrag);
  gallery.addEventListener('dragstart', (event) => event.preventDefault());
  gallery.addEventListener('click', (event) => {
    const item = event.target.closest('[data-photo]');
    if (suppressGalleryClick && event.detail > 0) {
      event.preventDefault();
      return;
    }
    if (!item || typeof photoDialog.showModal !== 'function' || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openPhoto(galleryItems, item);
  });

  photoDialog.querySelector('[data-photo-prev]').addEventListener('click', () => showPhoto(dialogIndex - 1));
  photoDialog.querySelector('[data-photo-next]').addEventListener('click', () => showPhoto(dialogIndex + 1));
  photoDialog.addEventListener('keydown', (event) => arrowNavigation(event, (delta) => showPhoto(dialogIndex + delta)));
  closeOnBackdrop(photoDialog);

  applyMotion();
})();

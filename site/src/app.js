import { calendarConfig, eventContent, ornaments } from './events.js';
import { availableEvents, dateKey, eventState, initialEventId, previewOptions, readOpened, releaseDate } from './calendar.js';

const $ = id => document.getElementById(id);
const options = previewOptions(location.hostname, location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const scroller = $('ornament-scroll');
const track = $('ornament-track');
const dialog = $('event-dialog');
const colors = ['red', 'green', 'blue', 'pink'];
const buttons = new Map();
let currentEvent = null;
let lastTrigger = null;
let closing = false;
let closeTimer;
let toastTimer;
let entranceTimer;
let mediaPaused = reducedMotion.matches;
let soundEnabled = true;
let opened = readOpened({ getItem: key => localStorage.getItem(key) }, storageKey());
let previousDate = '';
let effectPlayer = null;
let effectHost = null;
let effectVersion = 0;

function storageKey() { return `lavka-advent:${calendarConfig.year}:v2:${options.preview ? 'preview' : 'calendar'}`; }
function stateOptions() { return { ...options, now: new Date() }; }
function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
$('event-decorations').append(document.querySelector('.garland').cloneNode(true));
$('bonus-count').textContent = `И ${ornaments.filter(item => item.bonus).length} золотых сюрпризов`;

ornaments.forEach((item, index) => {
  const button = element('button', `ornament${item.bonus ? ' ornament-bonus' : ''}`);
  button.type = 'button';
  button.dataset.event = item.id;
  button.dataset.day = item.day;
  button.style.setProperty('--day', index + 1);
  button.style.setProperty('--ornament-tilt', item.day % 2 ? '-15deg' : '15deg');
  const inner = element('span', 'ornament-inner');
  const art = element('span', 'ornament-art');
  const image = element('img');
  image.src = `./assets/ornament-${item.bonus ? 'red' : colors[(item.day - 1) % colors.length]}.svg`;
  image.alt = '';
  image.draggable = false;
  art.append(image);
  if (item.bonus) {
    const glitter = element('span', 'gold-glitter');
    glitter.setAttribute('aria-hidden', 'true');
    art.append(glitter);
  }
  const badge = element('span', 'ornament-badge');
  const date = element('span', 'ornament-date');
  if (item.bonus) date.append(element('span', 'bonus-label', 'Бонус'));
  date.append(element('b', '', item.day), element('small', '', 'дек'));
  badge.append(date, element('span', 'ornament-prompt', 'Открывай'), element('span', 'opened-mark', '✓'));
  inner.append(art, badge);
  button.append(inner);
  button.addEventListener('click', () => selectEvent(item.id, button));
  button.addEventListener('keydown', event => {
    let destination;
    if (event.key === 'ArrowRight') destination = Math.min(index + 1, ornaments.length - 1);
    if (event.key === 'ArrowLeft') destination = Math.max(index - 1, 0);
    if (event.key === 'Home') destination = 0;
    if (event.key === 'End') destination = ornaments.length - 1;
    if (destination !== undefined) {
      event.preventDefault();
      const id = ornaments[destination].id;
      buttons.get(id).focus({ preventScroll: true });
      centerEvent(id);
    }
  });
  track.append(button);
  buttons.set(item.id, button);
});

function updateDays() {
  const state = stateOptions();
  for (const item of ornaments) {
    const button = buttons.get(item.id);
    const status = eventState(item.id, state);
    button.dataset.state = status;
    button.classList.toggle('is-opened', opened.has(item.id));
    const label = `${item.bonus ? 'Бонус. ' : ''}${item.day} декабря. `;
    button.setAttribute('aria-label', label + (status === 'ready'
      ? (opened.has(item.id) ? 'Посмотреть событие ещё раз' : 'Открыть событие')
      : status === 'locked' ? 'Откроется в этот день' : 'Событие ещё готовится'));
    // Locked buttons stay focusable so a keyboard can trigger their shake.
    if (status === 'ready') button.setAttribute('aria-haspopup', 'dialog');
    else button.removeAttribute('aria-haspopup');
  }
  previousDate = options.simulatedDate ?? dateKey();
  document.body.classList.toggle('is-teaser', !options.preview && previousDate < releaseDate(1));
  if (options.local) {
    $('preview-tools').hidden = false;
    $('preview-switch').setAttribute('aria-checked', String(options.preview));
    $('preview-label').textContent = options.preview ? 'Предпросмотр' : 'Открытие по датам';
    $('preview-description').textContent = options.preview
      ? 'Все готовые истории доступны'
      : options.simulatedDate ? `Проверочная дата: ${options.simulatedDate}` : 'В полночь по Москве';
  }
  if (currentEvent && eventState(currentEvent, state) !== 'ready') closeEvent();
}
function showToast(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 3500);
}
function selectEvent(id, trigger) {
  const status = eventState(id, stateOptions());
  const item = ornaments.find(item => item.id === id);
  if (status !== 'ready') {
    trigger.classList.remove('is-shaking');
    void trigger.offsetWidth;
    trigger.classList.add('is-shaking');
    setTimeout(() => trigger.classList.remove('is-shaking'), 800);
    showToast(status === 'locked'
      ? `${item.bonus ? 'Золотой сюрприз' : 'Этот шарик'} откроется ${item.day} декабря`
      : `История на ${item.day} декабря ещё готовится`);
    return;
  }
  lastTrigger = trigger;
  currentEvent = id;
  closing = false;
  mediaPaused = reducedMotion.matches;
  dialog.classList.remove('is-closing');
  dialog.classList.add('is-entering');
  dialog.showModal();
  document.body.style.overflow = 'hidden';
  renderEvent(id);
  resize();
  $('toast').classList.remove('visible');
  clearTimeout(entranceTimer);
  entranceTimer = setTimeout(() => dialog.classList.remove('is-entering'), 1450);
}
function disposeMedia() {
  effectVersion++;
  effectPlayer?.dispose();
  effectPlayer = null;
  effectHost?.remove();
  effectHost = null;
  for (const video of dialog.querySelectorAll('video')) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  $('event-media').replaceChildren();
  $('event-peekers').replaceChildren();
}
function renderEvent(id) {
  const event = eventContent[id];
  disposeMedia();
  $('event-panel').dataset.event = id;
  $('event-panel').dataset.effect = event.effect ?? '';
  $('event-panel').classList.toggle('is-bonus', event.bonus);
  $('event-panel').classList.toggle('has-peekers', Boolean(event.decorations?.length));
  $('event-date').textContent = `${event.bonus ? 'Бонус · ' : ''}${event.day} декабря`;
  const title = $('event-title');
  title.replaceChildren();
  if (event.titleParagraphs) {
    for (const [index, paragraph] of event.titleParagraphs.entries()) {
      const block = element('span', 'title-paragraph');
      if (index) block.style.marginTop = `${paragraph.spacing / 32}em`;
      for (const part of paragraph.runs) {
        const run = element('span', '', part.text);
        run.style.fontSize = `${part.size / 32}em`;
        run.style.lineHeight = `${31 / part.size}`;
        block.append(run);
      }
      title.append(block);
    }
  } else {
    for (const part of event.titleParts) title.append(element('span', part.size < 32 ? 'title-note' : '', part.text));
  }
  Object.assign(title.style, {
    left: `${event.titleBox.x / 1512 * 100}%`, top: `${event.titleBox.y / 982 * 100}%`,
    width: `${event.titleBox.width / 1512 * 100}%`,
  });
  $('event-media').dataset.count = event.media.length;
  event.media.forEach((item, index) => {
    const figure = element('figure', 'event-photo');
    figure.classList.toggle('is-artwork', Boolean(item.artwork));
    // Figma's fractional dimensions can differ from twice the radius by a rounding error.
    figure.classList.toggle('is-round', item.radius >= Math.min(item.width, item.height) / 2 - 0.01);
    figure.dataset.slot = index;
    if (item.sourceNode) figure.dataset.figmaNode = item.sourceNode;
    Object.assign(figure.style, {
      left: `${item.x / 1512 * 100}%`, top: `${item.y / 982 * 100}%`,
      width: `${item.width / 1512 * 100}%`, height: `${item.height / 982 * 100}%`,
      zIndex: index + 1,
    });
    figure.style.setProperty('--photo-rotate', `${item.rotate}deg`);
    figure.style.setProperty('--mobile-rotate', `${Math.max(-3, Math.min(3, item.rotate))}deg`);
    figure.style.setProperty('--photo-radius', `${item.radius / 1512 * 100}cqw`);
    figure.style.setProperty('--photo-ratio', item.width / item.height);
    figure.style.setProperty('--photo-index', index);
    const clip = element('div', 'photo-clip');
    const media = element(item.video ? 'video' : 'img');
    if (item.video) {
      media.src = item.video;
      media.poster = item.src;
      media.muted = !soundEnabled || !item.audio;
      media.defaultMuted = !item.audio;
      media.dataset.audio = String(Boolean(item.audio));
      media.loop = true;
      media.playsInline = true;
      media.controls = false;
      media.preload = 'auto';
      media.autoplay = !mediaPaused;
      media.setAttribute('aria-label', item.alt);
    } else {
      media.src = item.src;
      media.alt = item.alt;
      media.draggable = false;
      media.decoding = 'async';
    }
    if (item.crop) {
      figure.classList.add('is-cropped');
      for (const [axis, value] of Object.entries(item.crop)) media.style[axis] = `${value}%`;
    }
    clip.append(media);
    figure.append(clip);
    $('event-media').append(figure);
  });
  renderPeekers(event.decorations ?? []);
  renderEffect(event.effect);
  updatePlaybackControls();
  if (!mediaPaused) playVideos();
  opened.add(id);
  try { localStorage.setItem(storageKey(), JSON.stringify([...opened])); } catch { /* Works without persistent storage. */ }
  updateDays();
  const ids = availableEvents(stateOptions());
  const index = ids.indexOf(id);
  $('previous-event').disabled = index <= 0;
  $('next-event').disabled = index >= ids.length - 1;
  $('event-counter').textContent = `${index + 1} из ${ids.length}`;
  dialog.scrollTop = 0;
}
function renderEffect(kind) {
  if (!kind) return;
  const version = effectVersion;
  const host = element('div', 'event-effects');
  host.dataset.effect = kind;
  host.setAttribute('aria-hidden', 'true');
  $('event-panel').append(host);
  effectHost = host;
  // Load the 3D engine only when one of the decorated future cards is opened.
  import('./effects.js').then(({ createCardEffect }) => {
    if (version !== effectVersion || !host.isConnected || !dialog.open) return;
    effectPlayer = createCardEffect(host, kind, mediaPaused || document.hidden);
    updatePlaybackControls();
  }).catch(error => {
    if (version !== effectVersion) return;
    console.warn('Не удалось загрузить декоративную анимацию.', error);
    host.remove(); effectHost = null; updatePlaybackControls();
  });
}
function renderPeekers(decorations) {
  for (const item of decorations) {
    const peeker = element('div', 'event-peeker');
    peeker.dataset.motion = item.motion;
    peeker.dataset.figmaNode = item.sourceNode;
    Object.assign(peeker.style, {
      left: `${item.x / 1512 * 100}%`, top: `${item.y / 982 * 100}%`,
      width: `${item.width / 1512 * 100}%`, height: `${item.height / 982 * 100}%`,
    });
    const art = element('div', 'peeker-art');
    art.style.transform = `matrix(${item.matrix.join(',')},0,0)`;
    const img = element('img');
    img.src = item.src;
    img.alt = '';
    img.draggable = false;
    if (item.crop) for (const [axis, value] of Object.entries(item.crop)) img.style[axis] = `${value}%`;
    art.append(img);
    peeker.append(art);
    $('event-peekers').append(peeker);
  }
}
async function playVideos() {
  for (const video of dialog.querySelectorAll('video')) {
    try { await video.play(); } catch {
      if (!video.isConnected || !dialog.open) continue;
      // Browsers may block audible autoplay. Keep playing and offer the sound button.
      if (!video.muted) {
        video.muted = true;
        soundEnabled = false;
        try { await video.play(); } catch { mediaPaused = true; }
      } else { mediaPaused = true; }
    }
  }
  updatePlaybackControls();
}
function updatePlaybackControls() {
  const videos = [...dialog.querySelectorAll('video')];
  const hasPeekers = Boolean($('event-peekers').childElementCount);
  const hasAnimation = hasPeekers || Boolean(effectHost);
  $('event-peekers').classList.toggle('is-paused', mediaPaused || document.hidden);
  effectPlayer?.setPaused(mediaPaused || document.hidden);
  $('pause-media').hidden = !videos.length && !hasAnimation;
  $('sound-media').hidden = !videos.some(video => video.dataset.audio === 'true');
  $('pause-media').textContent = mediaPaused ? (hasAnimation ? 'Продолжить' : 'Смотреть') : 'Пауза';
  $('pause-media').setAttribute('aria-pressed', String(mediaPaused));
  $('pause-media').setAttribute('aria-label', `${mediaPaused ? 'Продолжить' : 'Приостановить'} ${hasAnimation ? 'анимацию' : 'видео'}`);
  $('sound-media').textContent = soundEnabled ? 'Со звуком' : 'Включить звук';
  $('sound-media').setAttribute('aria-pressed', String(soundEnabled));
  $('sound-media').setAttribute('aria-label', soundEnabled ? 'Выключить звук видео' : 'Включить звук видео');
}
function closeEvent() {
  if (!dialog.open || closing) return;
  closing = true;
  effectPlayer?.setPaused(true);
  for (const video of dialog.querySelectorAll('video')) video.pause();
  dialog.classList.remove('is-entering');
  dialog.classList.add('is-closing');
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => dialog.close(), reducedMotion.matches ? 0 : 280);
}
function changeEvent(direction) {
  if (closing) return;
  const ids = availableEvents(stateOptions());
  const id = ids[ids.indexOf(currentEvent) + direction];
  if (!id) return;
  currentEvent = id;
  renderEvent(id);
  lastTrigger = buttons.get(id);
  dialog.classList.remove('is-entering');
  const layout = $('event-layout');
  layout.classList.remove('is-changing');
  void layout.offsetWidth;
  layout.classList.add('is-changing');
  centerEvent(id);
}
$('close-event').addEventListener('click', closeEvent);
$('previous-event').addEventListener('click', () => changeEvent(-1));
$('next-event').addEventListener('click', () => changeEvent(1));
$('pause-media').addEventListener('click', () => {
  mediaPaused = !mediaPaused;
  if (mediaPaused) for (const video of dialog.querySelectorAll('video')) video.pause();
  else playVideos();
  updatePlaybackControls();
});
$('sound-media').addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  for (const video of dialog.querySelectorAll('video')) video.muted = !soundEnabled || video.dataset.audio !== 'true';
  if (!mediaPaused) playVideos();
  updatePlaybackControls();
});
dialog.addEventListener('cancel', event => { event.preventDefault(); closeEvent(); });
dialog.addEventListener('click', event => { if (event.target === dialog) closeEvent(); });
dialog.addEventListener('keydown', event => {
  if (event.key === 'ArrowRight') { event.preventDefault(); changeEvent(1); }
  if (event.key === 'ArrowLeft') { event.preventDefault(); changeEvent(-1); }
});
dialog.addEventListener('close', () => {
  clearTimeout(closeTimer);
  clearTimeout(entranceTimer);
  closing = false;
  document.body.style.overflow = '';
  dialog.classList.remove('is-closing', 'is-entering');
  disposeMedia();
  lastTrigger?.focus({ preventScroll: true });
  currentEvent = null;
});
$('preview-switch').addEventListener('click', () => {
  options.preview = !options.preview;
  const url = new URL(location.href);
  if (options.preview) url.searchParams.set('preview', '1');
  else url.searchParams.delete('preview');
  history.replaceState(null, '', url);
  opened = readOpened({ getItem: key => localStorage.getItem(key) }, storageKey());
  updateDays();
  showToast(options.preview ? 'Готовые истории и бонусы открыты для проверки' : 'Каждый шарик откроется в свою дату');
});
$('reset-opened').addEventListener('click', () => {
  if (!options.local) return;
  for (const version of ['', 'v2:']) for (const mode of ['preview', 'calendar']) {
    try { localStorage.removeItem(`lavka-advent:${calendarConfig.year}:${version}${mode}`); } catch { /* Reset this visit too. */ }
  }
  opened = new Set();
  updateDays();
  scroller.scrollTo({ left: 0, behavior: 'instant' });
  showToast('Все шарики снова как новые');
});
function centerEvent(id, behavior = reducedMotion.matches ? 'instant' : 'smooth') {
  const button = buttons.get(id);
  scroller.scrollTo({ left: button.offsetLeft - (scroller.clientWidth - button.clientWidth) / 2,
    behavior });
}
function centerInitialEvent() {
  if (dialog.open) return;
  centerEvent(initialEventId(opened, stateOptions()), 'instant');
  updateScroll();
}
function scrollByPage(direction) {
  scroller.scrollBy({ left: direction * Math.max(200, scroller.clientWidth * .7),
    behavior: reducedMotion.matches ? 'instant' : 'smooth' });
}
$('scroll-back').addEventListener('click', () => scrollByPage(-1));
$('scroll-forward').addEventListener('click', () => scrollByPage(1));
function updateScroll() {
  const maxScroll = scroller.scrollWidth - scroller.clientWidth;
  $('scroll-back').disabled = scroller.scrollLeft <= 2;
  $('scroll-forward').disabled = scroller.scrollLeft >= maxScroll - 2;
  const width = Math.max(8, scroller.clientWidth / scroller.scrollWidth * 100);
  const thumb = $('scroll-progress-thumb');
  thumb.style.width = `${width}%`;
  thumb.style.marginLeft = `${maxScroll > 0 ? scroller.scrollLeft / maxScroll * (100 - width) : 0}%`;
}
scroller.addEventListener('scroll', updateScroll, { passive: true });
scroller.addEventListener('wheel', event => {
  if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
  const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? scroller.clientWidth : 1);
  if ((scroller.scrollLeft <= 0 && delta < 0) ||
      (scroller.scrollLeft >= scroller.scrollWidth - scroller.clientWidth - 1 && delta > 0)) return;
  event.preventDefault();
  scroller.scrollLeft += delta;
}, { passive: false });
let drag = null;
let suppressClick = false;
scroller.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, scroll: scroller.scrollLeft, moved: false };
  suppressClick = false;
});
scroller.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.id) return;
  const distance = event.clientX - drag.x;
  if (Math.abs(distance) > 6 && !drag.moved) {
    drag.moved = true;
    suppressClick = true;
    scroller.setPointerCapture(event.pointerId);
    scroller.classList.add('is-dragging');
  }
  if (drag.moved) { event.preventDefault(); scroller.scrollLeft = drag.scroll - distance; }
});
function stopDrag() {
  if (drag && scroller.hasPointerCapture(drag.id)) scroller.releasePointerCapture(drag.id);
  drag = null;
  scroller.classList.remove('is-dragging');
  setTimeout(() => { suppressClick = false; }, 0);
}
scroller.addEventListener('pointerup', stopDrag);
scroller.addEventListener('pointercancel', stopDrag);
scroller.addEventListener('lostpointercapture', stopDrag);
scroller.addEventListener('pointerleave', () => { if (drag && !drag.moved) drag = null; });
scroller.addEventListener('click', event => { if (suppressClick) { event.preventDefault(); event.stopPropagation(); } }, true);
scroller.addEventListener('dragstart', event => event.preventDefault());
function resize() {
  document.documentElement.style.setProperty('--scene-scale', Math.max(innerWidth / 1512, innerHeight / 982));
  if (dialog.open) $('event-decorations').style.setProperty('--event-scale', $('event-panel').clientWidth / 1512);
  updateScroll();
}
window.addEventListener('resize', resize, { passive: true });
// Reapply after browser scroll restoration, including a return from the back/forward cache.
window.addEventListener('pageshow', centerInitialEvent);
window.addEventListener('focus', updateDays);
window.addEventListener('storage', () => {
  opened = readOpened({ getItem: key => localStorage.getItem(key) }, storageKey());
  updateDays();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) for (const video of dialog.querySelectorAll('video')) video.pause();
  else { updateDays(); if (dialog.open && !mediaPaused) playVideos(); }
  updatePlaybackControls();
});
setInterval(() => { if (!document.hidden && !options.simulatedDate && dateKey() !== previousDate) updateDays(); }, 1000);
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) {
    mediaPaused = true;
    for (const video of dialog.querySelectorAll('video')) video.pause();
    updatePlaybackControls();
  }
});
updateDays();
resize();
centerInitialEvent();

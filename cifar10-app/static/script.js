/**
 * CIFAR-10 Classifier — script.js
 * Custom cursor · Text scramble · Fetch API · Animated bars
 */

'use strict';

/* ── Class registry ───────────────────────────────────────────── */
const CLASS_META = {
  airplane:   { emoji: '✈️',  label: 'Airplane'   },
  automobile: { emoji: '🚗',  label: 'Automobile' },
  bird:       { emoji: '🐦',  label: 'Bird'       },
  cat:        { emoji: '🐱',  label: 'Cat'        },
  deer:       { emoji: '🦌',  label: 'Deer'       },
  dog:        { emoji: '🐶',  label: 'Dog'        },
  frog:       { emoji: '🐸',  label: 'Frog'       },
  horse:      { emoji: '🐴',  label: 'Horse'      },
  ship:       { emoji: '🚢',  label: 'Ship'       },
  truck:      { emoji: '🚛',  label: 'Truck'      },
};

const CLASS_ORDER = [
  'airplane','automobile','bird','cat','deer',
  'dog','frog','horse','ship','truck',
];

/* ── DOM refs ─────────────────────────────────────────────────── */
const $  = (id) => document.getElementById(id);
const dropZone       = $('drop-zone');
const fileInput      = $('file-input');
const browseLink     = $('browse-link');
const previewWrap    = $('preview-wrap');
const previewImg     = $('preview-img');
const previewFname   = $('preview-filename');
const previewFsize   = $('preview-filesize');
const btnClassify    = $('btn-classify');
const loadingBox     = $('loading-box');
const errorBox       = $('error-box');
const errorBody      = $('error-body');
const resultSection  = $('result-section');
const resultPlaceholder = $('result-placeholder');
const predEmoji      = $('pred-emoji');
const predClassName  = $('pred-class-name');
const confNum        = $('conf-num');
const confBarFill    = $('conf-bar-fill');
const probList       = $('prob-list');
const btnReset       = $('btn-reset');

/* ── Custom Cursor ────────────────────────────────────────────── */
const cursor     = $('cursor');
const cursorRing = $('cursor-ring');

let mouseX = 0, mouseY = 0;
let ringX  = 0, ringY  = 0;

document.addEventListener('mousemove', (e) => {
  mouseX = e.clientX;
  mouseY = e.clientY;
  cursor.style.left = mouseX + 'px';
  cursor.style.top  = mouseY + 'px';
});

(function animateRing() {
  ringX += (mouseX - ringX) * 0.12;
  ringY += (mouseY - ringY) * 0.12;
  cursorRing.style.left = ringX + 'px';
  cursorRing.style.top  = ringY + 'px';
  requestAnimationFrame(animateRing);
})();

/* ── Text Scramble ────────────────────────────────────────────── */
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function scrambleText(el, target, duration = 600) {
  let frame = 0;
  const totalFrames = Math.floor(duration / 16);
  const targetArr = target.toUpperCase().split('');

  const tick = () => {
    const t = frame / totalFrames;
    const revealCount = Math.floor(t * targetArr.length);

    const text = targetArr
      .map((ch, i) => {
        if (ch === ' ') return ' ';
        if (i < revealCount) return targetArr[i];
        return CHARS[Math.floor(Math.random() * CHARS.length)];
      })
      .join('');

    el.textContent = text;
    frame++;

    if (frame <= totalFrames) {
      requestAnimationFrame(tick);
    } else {
      el.textContent = target.charAt(0).toUpperCase() + target.slice(1);
    }
  };
  requestAnimationFrame(tick);
}

/* ── Counter animation ────────────────────────────────────────── */
function animateCounter(el, target, duration = 1200, suffix = '%') {
  const start = performance.now();
  const run = (now) => {
    const p = Math.min((now - start) / duration, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    el.textContent = (target * ease).toFixed(1) + suffix;
    if (p < 1) requestAnimationFrame(run);
    else el.textContent = target.toFixed(1) + suffix;
  };
  requestAnimationFrame(run);
}

/* ── State ────────────────────────────────────────────────────── */
let selectedFile = null;

/* ── File handling ────────────────────────────────────────────── */
function handleFile(file) {
  if (!file) return;
  if (!file.type.startsWith('image/')) {
    showError('Please upload a valid image (JPG, PNG, WebP, etc.).');
    return;
  }

  clearError();
  hideResult();
  selectedFile = file;

  previewFname.textContent = file.name;
  previewFsize.textContent = formatBytes(file.size);

  const reader = new FileReader();
  reader.onload = (e) => {
    previewImg.src = e.target.result;
    previewWrap.classList.add('visible');
  };
  reader.readAsDataURL(file);

  btnClassify.disabled = false;
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(2) + ' MB';
}

/* ── Drop zone ────────────────────────────────────────────────── */
dropZone.addEventListener('click', () => fileInput.click());
browseLink.addEventListener('click', (e) => { e.stopPropagation(); fileInput.click(); });
dropZone.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
});

fileInput.addEventListener('change', () => {
  if (fileInput.files?.[0]) handleFile(fileInput.files[0]);
});

dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  if (e.dataTransfer?.files?.[0]) handleFile(e.dataTransfer.files[0]);
});

/* ── Classify ─────────────────────────────────────────────────── */
btnClassify.addEventListener('click', classify);

async function classify() {
  if (!selectedFile) return;

  clearError();
  hideResult();
  btnClassify.disabled = true;
  loadingBox.classList.add('visible');

  try {
    const form = new FormData();
    form.append('file', selectedFile);

    const res = await fetch('/predict', { method: 'POST', body: form });

    if (!res.ok) {
      let msg = `Server error (${res.status})`;
      try { const j = await res.json(); msg = j.detail || msg; } catch (_) {}
      throw new Error(msg);
    }

    const data = await res.json();
    renderResult(data);

  } catch (err) {
    showError(err.message || 'Network error. Is the server running?');
  } finally {
    loadingBox.classList.remove('visible');
    btnClassify.disabled = false;
  }
}

/* ── Render ───────────────────────────────────────────────────── */
function renderResult({ predicted_class, confidence, all_probabilities }) {
  const meta = CLASS_META[predicted_class] || { emoji: '❓', label: predicted_class };

  // Emoji (instant)
  predEmoji.textContent = meta.emoji;

  // Scramble class name
  scrambleText(predClassName, meta.label, 700);

  // Confidence counter + bar
  animateCounter(confNum, confidence, 1300);
  setTimeout(() => {
    confBarFill.style.width = confidence + '%';
  }, 60);

  // Bars
  buildBars(all_probabilities, predicted_class);

  // Show result
  resultPlaceholder.style.display = 'none';
  resultSection.classList.add('visible');

  requestAnimationFrame(() => {
    resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
}

function buildBars(probs, topClass) {
  probList.innerHTML = '';

  const sorted = CLASS_ORDER.slice().sort((a, b) => (probs[b] || 0) - (probs[a] || 0));

  sorted.forEach((cls, i) => {
    const pct  = probs[cls] ?? 0;
    const meta = CLASS_META[cls] || { emoji: '❓', label: cls };
    const top  = cls === topClass;

    const row = document.createElement('div');
    row.className = 'prob-item' + (top ? ' is-top' : '');
    row.style.animationDelay = (i * 45) + 'ms';
    row.setAttribute('role', 'listitem');
    row.setAttribute('aria-label', `${meta.label}: ${pct.toFixed(2)}%`);

    row.innerHTML = `
      <span class="prob-emoji" aria-hidden="true">${meta.emoji}</span>
      <span class="prob-name">${meta.label}</span>
      <div class="prob-bar-track" role="progressbar" aria-valuenow="${pct.toFixed(1)}" aria-valuemin="0" aria-valuemax="100">
        <div class="prob-bar-fill" data-w="${pct}" style="width:0%"></div>
      </div>
      <span class="prob-pct">${pct.toFixed(2)}%</span>
    `;

    probList.appendChild(row);
  });

  // Trigger bar width transition
  requestAnimationFrame(() => requestAnimationFrame(() => {
    probList.querySelectorAll('.prob-bar-fill').forEach((el) => {
      el.style.width = el.dataset.w + '%';
    });
  }));
}

/* ── Reset ────────────────────────────────────────────────────── */
btnReset.addEventListener('click', reset);

function reset() {
  selectedFile = null;
  fileInput.value = '';

  previewWrap.classList.remove('visible');
  previewImg.src = '';
  previewFname.textContent = '';
  previewFsize.textContent = '';

  hideResult();
  clearError();

  confBarFill.style.width = '0%';
  confNum.textContent = '0%';
  probList.innerHTML = '';

  btnClassify.disabled = true;

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function hideResult() {
  resultSection.classList.remove('visible');
  resultPlaceholder.style.display = '';
}

/* ── Helpers ──────────────────────────────────────────────────── */
function showError(msg) {
  errorBody.textContent = msg;
  errorBox.classList.add('visible');
}
function clearError() {
  errorBox.classList.remove('visible');
}

const $ = s => document.querySelector(s);

const DEFAULT_DATA = {
  headlineTop: 'Good',
  headlineBottom: 'Luck',
  name: 'Champ',
  exam: 'Final Exam',
  when: 'Tomorrow',
  buttonText: 'Open your letter ♡',
  photo: '',
  coverText: 'Good\nLuck!',
  backLead: 'You’ve',
  backText: 'got this.\nEvery page you studied\nis on your side.',
  letterParagraphs: [
    'Hey {name},',
    'All those late nights, messy notes and cold coffee? They’re already inside your head. Your {exam} is just the moment they show up.',
    'Breathe in. Read each question slowly. Start with what you know, and the rest will follow.',
    'One paper can’t measure you, but I know you’ll do great anyway. I’m proud of you already.'
  ],
  signature: 'Go get it! ♡ Your biggest fan',
  theme: 'auto'
};

// bunting
const cols = ['#ff5f6d', '#ffd23f', '#5fd4b0', '#8b7bff'];
const bunting = $('#bunting');
for (let i = 0; i < 40; i++) {
  const s = document.createElement('span');
  s.style.background = cols[i % 4];
  bunting.append(s);
}

function animateHeadline(topWord, bottomWord) {
  const wTop = $('#wTop');
  const wBottom = $('#wBottom');
  const cap = wBottom.querySelector('.cap');
  $('#headline').setAttribute('aria-label', `${topWord} ${bottomWord}`.trim());

  const fillWord = (el, text, delayBase, beforeEl = null) => {
    [...el.childNodes].forEach(n => {
      if (n !== beforeEl) n.remove();
    });
    [...text].forEach((ch, idx) => {
      const span = document.createElement('span');
      if (ch === ' ') {
        span.className = 'sp';
        span.textContent = '\u00a0';
      } else {
        span.textContent = ch;
      }
      span.style.animationDelay = `${idx * 80 + delayBase}ms`;
      el.insertBefore(span, beforeEl);
    });
  };

  fillWord(wTop, topWord, 0);
  fillWord(wBottom, bottomWord, 350, cap);
}

function appendMultiline(parent, text) {
  const lines = String(text || '').split('\n');
  lines.forEach((line, idx) => {
    if (idx > 0) parent.append(document.createElement('br'));
    parent.append(document.createTextNode(line));
  });
}

function formatTokens(text, data) {
  return String(text || '')
    .replaceAll('{name}', data.name)
    .replaceAll('{exam}', data.exam)
    .replaceAll('{when}', data.when);
}

function applyTheme(theme) {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function render(raw) {
  const data = { ...DEFAULT_DATA, ...(raw || {}) };
  const name = (data.name || DEFAULT_DATA.name).trim();
  const exam = (data.exam || DEFAULT_DATA.exam).trim();
  const when = (data.when || DEFAULT_DATA.when).trim();
  const topWord = (data.headlineTop || DEFAULT_DATA.headlineTop).trim();
  const bottomWord = (data.headlineBottom || DEFAULT_DATA.headlineBottom).trim();

  applyTheme(data.theme);
  document.title = `${topWord} ${bottomWord} — ${name}`;
  animateHeadline(topWord, bottomWord);

  $('#dear').textContent = 'Dear ' + name;
  $('#pill').textContent = `★  ${exam} · ${when}  ★`;
  $('#open').textContent = (data.buttonText || DEFAULT_DATA.buttonText).trim();

  const pic = $('#pic');
  pic.textContent = '';
  if (data.photo) {
    const im = new Image();
    im.src = data.photo;
    im.alt = name;
    im.onerror = () => {
      pic.textContent = name[0].toUpperCase();
    };
    pic.append(im);
  } else {
    pic.textContent = name[0].toUpperCase();
  }

  const coverFront = $('#coverFront');
  coverFront.textContent = '';
  appendMultiline(coverFront, data.coverText || DEFAULT_DATA.coverText);

  const coverBack = $('#coverBack');
  coverBack.textContent = '';
  const backBox = document.createElement('div');
  const bold = document.createElement('b');
  bold.textContent = data.backLead || DEFAULT_DATA.backLead;
  backBox.append(bold);
  appendMultiline(backBox, data.backText || DEFAULT_DATA.backText);
  coverBack.append(backBox);

  const L = $('#letter');
  L.textContent = '';
  const paragraphs = Array.isArray(data.letterParagraphs) && data.letterParagraphs.length
    ? data.letterParagraphs
    : DEFAULT_DATA.letterParagraphs;
  const ctx = { ...data, name, exam, when };
  paragraphs.forEach(t => {
    const trimmed = String(t || '').trim();
    if (!trimmed) return;
    const p = document.createElement('p');
    p.textContent = formatTokens(trimmed, ctx);
    L.append(p);
  });
  const sig = document.createElement('p');
  sig.className = 'sig';
  sig.textContent = formatTokens(data.signature || DEFAULT_DATA.signature, ctx);
  L.append(sig);
}

async function init() {
  let loaded = null;
  try {
    const res = await fetch(`src/data.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) loaded = await res.json();
  } catch {
    // Fallback to defaults if opened without a server
  }
  render(loaded);
  $('#app').classList.remove('is-loading');
}

// confetti
function confetti() {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  for (let i = 0; i < 46; i++) {
    const e = document.createElement('i');
    e.style.cssText = 'position:fixed;z-index:20;top:50%;left:50%;width:10px;height:14px;pointer-events:none;background:' + cols[i % 4] + ';border-radius:' + (i % 3 ? '2px' : '50%');
    document.body.append(e);
    const a = Math.random() * Math.PI * 2;
    const d = 160 + Math.random() * 320;
    e.animate(
      [
        { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 },
        { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d + 140}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }
      ],
      { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.2,.8,.3,1)' }
    ).onfinish = () => e.remove();
  }
}

// modal
const modal = $('#modal');
const book = $('#book');
let t;
function openM() {
  modal.hidden = false;
  book.classList.remove('open');
  $('#close').focus();
  void book.offsetWidth;
  t = setTimeout(() => {
    book.classList.add('open');
    confetti();
  }, 650);
}
function closeM() {
  clearTimeout(t);
  modal.hidden = true;
  $('#open').focus();
}
$('#open').onclick = openM;
$('#close').onclick = closeM;
modal.addEventListener('click', e => {
  if (e.target === modal) closeM();
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && !modal.hidden) closeM();
});

init();

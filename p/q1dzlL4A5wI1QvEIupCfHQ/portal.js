const $ = s => document.querySelector(s);

const TOKEN = location.pathname.split('/').filter(Boolean).pop() || '';
const SITE_ROOT_URL = new URL('../../', location.href);
const LOCAL_API_BASE = new URL(`api/portal/${encodeURIComponent(TOKEN)}`, SITE_ROOT_URL).pathname.replace(/\/$/, '');
const GH_CFG_STORAGE_KEY = 'goodluck_gh_cfg_v1';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif']);

const DEFAULTS = {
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

let mode = 'github'; // 'local' | 'github'
let currentData = { ...DEFAULTS };
let currentImages = [];
let dataSha = null;

function setStatus(text, kind = 'ok') {
  const el = $('#saveState');
  el.textContent = text;
  el.className = 'status' + (kind === 'dirty' ? ' dirty' : kind === 'error' ? ' error' : '');
}

function showUploadMsg(text, isErr = false) {
  const el = $('#uploadMsg');
  el.textContent = text;
  el.className = 'upload-msg' + (isErr ? ' err' : '');
  el.hidden = false;
}

function setGhMsg(text, isErr = false) {
  const el = $('#ghConnMsg');
  el.textContent = text;
  el.className = 'gh-msg' + (isErr ? ' err' : '');
}

function refreshPreview() {
  const u = new URL(SITE_ROOT_URL.href);
  u.searchParams.set('preview', String(Date.now()));
  $('#previewFrame').src = u.href;
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function base64ToUtf8(b64) {
  const bin = atob(String(b64 || '').replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function detectGitHubDefaults() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(GH_CFG_STORAGE_KEY) || '{}');
  } catch {}
  let owner = saved.owner || '';
  let repo = saved.repo || '';
  if (!owner && location.hostname.endsWith('.github.io')) {
    owner = location.hostname.split('.')[0];
  }
  if (!repo) {
    const parts = SITE_ROOT_URL.pathname.split('/').filter(Boolean);
    if (parts.length >= 1) repo = parts[0];
    else if (location.hostname.endsWith('.github.io')) repo = location.hostname;
  }
  return {
    owner,
    repo,
    branch: saved.branch || 'main',
    token: saved.token || ''
  };
}

function readGhConfig() {
  return {
    owner: $('#ghOwner').value.trim(),
    repo: $('#ghRepo').value.trim(),
    branch: $('#ghBranch').value.trim() || 'main',
    token: $('#ghToken').value.trim()
  };
}

function saveGhConfig(cfg) {
  localStorage.setItem(GH_CFG_STORAGE_KEY, JSON.stringify(cfg));
}

async function ghFetch(cfg, repoPath, options = {}) {
  const cleanPath = repoPath.split('/').map(encodeURIComponent).join('/');
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${cleanPath}` +
    (options.query ? `?${options.query}` : '');
  const headers = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    ...(cfg.token ? { Authorization: `Bearer ${cfg.token}` } : {}),
    ...(options.headers || {})
  };
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body,
    cache: 'no-store'
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.message || `GitHub API error (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return json;
}

function populateForm(data) {
  currentData = { ...DEFAULTS, ...data };
  $('#name').value = currentData.name || '';
  $('#exam').value = currentData.exam || '';
  $('#when').value = currentData.when || '';
  $('#theme').value = currentData.theme || 'auto';
  $('#headlineTop').value = currentData.headlineTop || '';
  $('#headlineBottom').value = currentData.headlineBottom || '';
  $('#buttonText').value = currentData.buttonText || '';
  $('#coverText').value = currentData.coverText || '';
  $('#backLead').value = currentData.backLead || '';
  $('#backText').value = currentData.backText || '';
  $('#letterBody').value = (currentData.letterParagraphs || []).join('\n\n');
  $('#signature').value = currentData.signature || '';
}

function readForm() {
  const paragraphs = $('#letterBody').value
    .split(/\r?\n\s*\r?\n/)
    .map(p => p.trim())
    .filter(Boolean);

  return {
    ...currentData,
    name: $('#name').value.trim() || DEFAULTS.name,
    exam: $('#exam').value.trim() || DEFAULTS.exam,
    when: $('#when').value.trim() || DEFAULTS.when,
    theme: $('#theme').value || 'auto',
    headlineTop: $('#headlineTop').value.trim() || DEFAULTS.headlineTop,
    headlineBottom: $('#headlineBottom').value.trim() || DEFAULTS.headlineBottom,
    buttonText: $('#buttonText').value.trim() || DEFAULTS.buttonText,
    coverText: $('#coverText').value.trim() || DEFAULTS.coverText,
    backLead: $('#backLead').value.trim() || DEFAULTS.backLead,
    backText: $('#backText').value.trim() || DEFAULTS.backText,
    letterParagraphs: paragraphs.length ? paragraphs : DEFAULTS.letterParagraphs,
    signature: $('#signature').value.trim() || DEFAULTS.signature
  };
}

function renderGallery() {
  const gallery = $('#gallery');
  gallery.textContent = '';
  $('#imageCount').textContent = String(currentImages.length);

  if (!currentImages.length) {
    const empty = document.createElement('div');
    empty.className = 'gallery-empty';
    empty.textContent = 'No uploaded images in src/images/ yet. Upload one above!';
    gallery.append(empty);
    return;
  }

  currentImages.forEach(item => {
    const wrap = document.createElement('div');
    wrap.className = 'thumb' + (currentData.photo === item.path ? ' active' : '');
    wrap.title = item.name;

    const img = document.createElement('img');
    img.src = item.previewUrl || new URL(`${item.path}?v=${encodeURIComponent(item.mtime || '')}`, SITE_ROOT_URL).href;
    img.alt = item.name;
    wrap.append(img);

    if (currentData.photo === item.path) {
      const tag = document.createElement('span');
      tag.className = 'thumb-tag';
      tag.textContent = 'Active';
      wrap.append(tag);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'thumb-del';
    delBtn.textContent = '×';
    delBtn.title = `Delete ${item.name}`;
    delBtn.addEventListener('click', async e => {
      e.stopPropagation();
      await deleteImage(item);
    });
    wrap.append(delBtn);

    wrap.addEventListener('click', () => selectPhoto(item.path));
    gallery.append(wrap);
  });
}

async function loadFromLocal() {
  const res = await fetch(`${LOCAL_API_BASE}/state`, { cache: 'no-store' });
  if (!res.ok) return false;
  const payload = await res.json();
  mode = 'local';
  $('#modeBadge').textContent = 'LOCAL PORTAL';
  $('#ghCard').hidden = true;
  $('#regenBtn').hidden = false;
  currentImages = payload.images || [];
  populateForm(payload.data || DEFAULTS);
  renderGallery();
  setStatus('All saved');
  return true;
}

async function loadStaticFallback() {
  try {
    const res = await fetch(new URL(`src/data.json?t=${Date.now()}`, SITE_ROOT_URL).href, { cache: 'no-store' });
    if (res.ok) populateForm(await res.json());
    else populateForm(DEFAULTS);
  } catch {
    populateForm(DEFAULTS);
  }
  renderGallery();
}

async function loadFromGitHub(cfg) {
  if (!cfg.owner || !cfg.repo || !cfg.token) {
    await loadStaticFallback();
    setStatus('Connect GitHub', 'dirty');
    setGhMsg('Enter owner, repo, and token to edit & upload.');
    return;
  }

  setStatus('Loading...');
  setGhMsg('Connecting to GitHub...');
  try {
    const dataFile = await ghFetch(cfg, 'src/data.json', { query: `ref=${encodeURIComponent(cfg.branch)}` });
    dataSha = dataFile.sha;
    const parsedData = JSON.parse(base64ToUtf8(dataFile.content));

    let images = [];
    try {
      const list = await ghFetch(cfg, 'src/images', { query: `ref=${encodeURIComponent(cfg.branch)}` });
      if (Array.isArray(list)) {
        images = list
          .filter(entry => entry.type === 'file' && ALLOWED_EXTS.has(entry.name.split('.').pop().toLowerCase()))
          .map(entry => ({
            name: entry.name,
            path: `src/images/${entry.name}`,
            sha: entry.sha,
            previewUrl: entry.download_url
          }));
      }
    } catch (err) {
      if (err.status !== 404) throw err;
    }

    currentImages = images;
    populateForm(parsedData);
    renderGallery();
    saveGhConfig(cfg);
    setStatus('Connected');
    setGhMsg(`Connected to ${cfg.owner}/${cfg.repo} (${cfg.branch}).`);
  } catch (err) {
    setStatus('GitHub error', 'error');
    setGhMsg(err.message || 'Could not load from GitHub.', true);
  }
}

async function saveGitHubData(cfg, nextData) {
  const payload = JSON.stringify(nextData, null, 2) + '\n';
  const putAttempt = async sha => ghFetch(cfg, 'src/data.json', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'Update front page details via portal',
      content: utf8ToBase64(payload),
      sha: sha || undefined,
      branch: cfg.branch
    })
  });

  try {
    const res = await putAttempt(dataSha);
    dataSha = res.content?.sha || dataSha;
  } catch (err) {
    if (err.status === 409) {
      const latest = await ghFetch(cfg, 'src/data.json', { query: `ref=${encodeURIComponent(cfg.branch)}` });
      const res = await putAttempt(latest.sha);
      dataSha = res.content?.sha || latest.sha;
    } else {
      throw err;
    }
  }
}

async function saveData(overrideData = null) {
  const payload = overrideData || readForm();
  setStatus('Saving...');
  $('#saveBtn').disabled = true;

  try {
    if (mode === 'local') {
      const res = await fetch(`${LOCAL_API_BASE}/data`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error('Save failed');
      const out = await res.json();
      populateForm(out.data);
      renderGallery();
      setStatus('Saved');
      refreshPreview();
      return;
    }

    const cfg = readGhConfig();
    if (!cfg.owner || !cfg.repo || !cfg.token) {
      throw new Error('Connect your GitHub repository & token first.');
    }
    await saveGitHubData(cfg, payload);
    populateForm(payload);
    renderGallery();
    setStatus('Committed to GitHub');
    setGhMsg('Saved! GitHub Pages refreshes the public URL in ~30–60s.');
    refreshPreview();
  } catch (err) {
    setStatus('Save error', 'error');
    alert(err.message || 'Could not save changes.');
  } finally {
    $('#saveBtn').disabled = false;
  }
}

async function selectPhoto(photoPath) {
  const updated = readForm();
  updated.photo = photoPath;
  await saveData(updated);
}

async function deleteImage(item) {
  setStatus('Deleting...');
  try {
    if (mode === 'local') {
      const res = await fetch(`${LOCAL_API_BASE}/images/${encodeURIComponent(item.name)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      const out = await res.json();
      currentImages = out.images || [];
      populateForm(out.data);
      renderGallery();
      setStatus('Deleted');
      refreshPreview();
      return;
    }

    const cfg = readGhConfig();
    await ghFetch(cfg, item.path, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `Remove unused image ${item.name}`,
        sha: item.sha,
        branch: cfg.branch
      })
    });
    currentImages = currentImages.filter(x => x.name !== item.name);
    if (currentData.photo === item.path) {
      const next = { ...readForm(), photo: '' };
      await saveGitHubData(cfg, next);
      populateForm(next);
    }
    renderGallery();
    setStatus('Deleted from GitHub');
    refreshPreview();
  } catch (err) {
    setStatus('Delete error', 'error');
    alert(err.message || 'Could not delete image.');
  }
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function sanitizeImageFilename(name, mimeType) {
  const rawExt = (name.split('.').pop() || '').toLowerCase();
  const mimeMap = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
  const ext = ALLOWED_EXTS.has(rawExt) ? (rawExt === 'jpeg' ? 'jpg' : rawExt) : mimeMap[mimeType];
  if (!ext) return null;
  const stem = name.replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'photo';
  return `${stem}-${Date.now()}.${ext}`;
}

async function uploadFile(file) {
  if (!file) return;
  if (file.size > MAX_UPLOAD_BYTES) {
    showUploadMsg('File is larger than 5 MB.', true);
    return;
  }
  const safeName = sanitizeImageFilename(file.name, file.type);
  if (!safeName) {
    showUploadMsg('Unsupported image format. Use PNG, JPG, WEBP, or GIF.', true);
    return;
  }

  showUploadMsg(`Uploading ${file.name} to src/images/...`);
  try {
    const dataBase64 = await readFileAsBase64(file);

    if (mode === 'local') {
      const res = await fetch(`${LOCAL_API_BASE}/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64,
          setAsActive: true
        })
      });
      const out = await res.json();
      if (!res.ok) throw new Error(out.error || 'Upload failed');
      currentImages = out.images || [];
      populateForm(out.data);
      renderGallery();
      showUploadMsg(`Saved to ${out.path}`);
      setStatus('Saved');
      refreshPreview();
      return;
    }

    const cfg = readGhConfig();
    if (!cfg.owner || !cfg.repo || !cfg.token) {
      throw new Error('Connect your GitHub repository & token first.');
    }
    const relPath = `src/images/${safeName}`;
    const uploaded = await ghFetch(cfg, relPath, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `Upload portrait image ${safeName}`,
        content: dataBase64,
        branch: cfg.branch
      })
    });

    currentImages.unshift({
      name: safeName,
      path: relPath,
      sha: uploaded.content?.sha,
      previewUrl: uploaded.content?.download_url || `data:${file.type};base64,${dataBase64}`
    });

    const updated = { ...readForm(), photo: relPath };
    await saveGitHubData(cfg, updated);
    populateForm(updated);
    renderGallery();
    showUploadMsg(`Committed ${relPath} to GitHub! Public site updates in ~30–60s.`);
    setStatus('Committed to GitHub');
    refreshPreview();
  } catch (err) {
    showUploadMsg(err.message || 'Upload failed', true);
    setStatus('Upload error', 'error');
  }
}

async function copyText(text, btn) {
  const orig = btn.textContent;
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = orig; }, 1400);
  } catch {
    prompt('Copy this URL:', text);
  }
}

async function init() {
  const isLocalHost = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (isLocalHost) {
    try {
      if (await loadFromLocal()) return;
    } catch {
      // Fall through to GitHub API mode
    }
  }

  mode = 'github';
  $('#modeBadge').textContent = 'GITHUB PAGES PORTAL';
  $('#ghCard').hidden = false;
  $('#regenBtn').hidden = true;

  const cfg = detectGitHubDefaults();
  $('#ghOwner').value = cfg.owner;
  $('#ghRepo').value = cfg.repo;
  $('#ghBranch').value = cfg.branch;
  $('#ghToken').value = cfg.token;

  await loadFromGitHub(cfg);
}

$('#ghForm').addEventListener('submit', e => {
  e.preventDefault();
  loadFromGitHub(readGhConfig());
});

$('#ghClearBtn').addEventListener('click', () => {
  localStorage.removeItem(GH_CFG_STORAGE_KEY);
  $('#ghToken').value = '';
  setGhMsg('Saved token cleared from this browser.');
  setStatus('Token cleared', 'dirty');
});

$('#editorForm').addEventListener('input', () => setStatus('Unsaved changes', 'dirty'));
$('#editorForm').addEventListener('submit', e => {
  e.preventDefault();
  saveData();
});

$('#resetBtn').addEventListener('click', () => {
  if (!confirm('Reset text fields back to defaults? (Your uploaded images remain in src/images/.)')) return;
  saveData({ ...DEFAULTS, photo: currentData.photo || '' });
});

$('#clearPhotoBtn').addEventListener('click', () => selectPhoto(''));
$('#refreshPreviewBtn').addEventListener('click', refreshPreview);

$('#copyFrontBtn').addEventListener('click', e => copyText(SITE_ROOT_URL.href, e.currentTarget));
$('#copyPortalBtn').addEventListener('click', e => copyText(location.href.split('#')[0], e.currentTarget));

$('#regenBtn').addEventListener('click', async () => {
  if (mode !== 'local') return;
  if (!confirm('Generate a new unique portal link? Your old link will stop working immediately.')) return;
  const res = await fetch(`${LOCAL_API_BASE}/regenerate`, { method: 'POST' });
  if (!res.ok) return alert('Could not regenerate link.');
  const out = await res.json();
  location.href = new URL(out.urlPath.replace(/^\//, ''), SITE_ROOT_URL).href;
});

const fileInput = $('#fileInput');
const dropzone = $('#dropzone');

fileInput.addEventListener('change', e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (file) uploadFile(file);
});

['dragenter', 'dragover'].forEach(evt => {
  dropzone.addEventListener(evt, e => {
    e.preventDefault();
    dropzone.classList.add('over');
  });
});

['dragleave', 'drop'].forEach(evt => {
  dropzone.addEventListener(evt, e => {
    e.preventDefault();
    dropzone.classList.remove('over');
  });
});

dropzone.addEventListener('drop', e => {
  const file = e.dataTransfer?.files?.[0];
  if (file) uploadFile(file);
});

addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveData();
  }
});

init();

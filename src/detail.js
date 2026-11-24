import {
  configError,
  errorMessage,
  filterPublicContent,
  formatDate,
  signedFileUrl,
  supabase,
} from './supabase.js';

const typeLabels = {
  news: 'Aktualita',
  events: 'Událost',
  board: 'Úřední deska',
  gallery: 'Fotogalerie',
  pages: 'Stránka',
};
const sectionIds = {
  news: 'aktuality',
  events: 'kalendar',
  board: 'uredni-deska',
  gallery: 'fotogalerie',
  pages: 'stranky',
};
const params = new URLSearchParams(window.location.search);
const type = params.get('type');
const id = params.get('id');
const state = document.querySelector('#detail-state');
const article = document.querySelector('#detail-article');
const menuToggle = document.querySelector('.menu-toggle');
const primaryNav = document.querySelector('#primary-nav');
const photoViewer = document.querySelector('#photo-viewer');
const photoViewerImage = document.querySelector('#photo-viewer-image');
const photoViewerCaption = document.querySelector('#photo-viewer-caption');

if (document.querySelector('#current-year')) {
  document.querySelector('#current-year').textContent = String(new Date().getFullYear());
}

function closeMenu() {
  menuToggle?.setAttribute('aria-expanded', 'false');
  primaryNav?.classList.remove('is-open');
}

menuToggle?.addEventListener('click', () => {
  const isExpanded = menuToggle.getAttribute('aria-expanded') === 'true';
  menuToggle.setAttribute('aria-expanded', String(!isExpanded));
  primaryNav.classList.toggle('is-open', !isExpanded);
});
primaryNav?.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));

function showState(message, kind = 'info') {
  state.textContent = message;
  state.dataset.kind = kind;
  state.hidden = false;
  article.hidden = true;
}

function addMeta(label, value) {
  if (!value) return;
  const item = document.createElement('span');
  item.className = 'detail-meta-item';
  const name = document.createElement('strong');
  name.textContent = label;
  const content = document.createElement('span');
  content.textContent = value;
  item.append(name, content);
  document.querySelector('#detail-meta').append(item);
}

function showArticle() {
  state.hidden = true;
  article.hidden = false;
}

function setBackLink() {
  const section = sectionIds[type];
  document.querySelector('#detail-back').href = `index.html#${section}`;
  document.querySelector('#detail-back').textContent = type === 'pages'
    ? '← Zpět na další informace'
    : `← Zpět na ${typeLabels[type].toLocaleLowerCase('cs')}`;
}

function setPageTitle(title) {
  document.title = `${title} — ${typeLabels[type]} — Obec Řetůvka`;
  document.querySelector('#page-description').content = title;
}

function setCommonContent(item) {
  document.querySelector('#detail-kicker').textContent = typeLabels[type];
  document.querySelector('#detail-title').textContent = item.title;
  const summary = document.querySelector('#detail-summary');
  if (item.summary) {
    summary.textContent = item.summary;
    summary.hidden = false;
  }
  const body = document.querySelector('#detail-body');
  if (item.body) {
    body.textContent = item.body;
    body.hidden = false;
  }
  setPageTitle(item.title);
}

async function showImage(filePath, alt) {
  const url = await signedFileUrl(filePath);
  if (!url) return;
  const image = document.querySelector('#detail-cover');
  image.src = url;
  image.alt = alt;
  image.hidden = false;
}

async function renderNews(item) {
  addMeta('Rubrika', item.category);
  addMeta('Datum', formatDate(item.content_date));
  if (item.file_path) await showImage(item.file_path, item.title);
  setCommonContent(item);
}

function renderEvent(item) {
  addMeta('Datum', formatDate(item.content_date));
  addMeta('Čas', item.event_time?.slice(0, 5));
  addMeta('Místo', item.location);
  addMeta('Kategorie', item.category);
  setCommonContent(item);
}

async function renderBoardItem(item) {
  addMeta('Typ dokumentu', item.document_type || 'Dokument');
  addMeta('Vyvěšeno', formatDate(item.published_on));
  addMeta('Sejmuto', formatDate(item.remove_on));
  setCommonContent(item);
  if (!item.file_path) return;
  const url = await signedFileUrl(item.file_path);
  if (!url) return;
  const link = document.createElement('a');
  link.className = 'button detail-download';
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = 'Otevřít dokument PDF ↗';
  const attachment = document.querySelector('#detail-attachment');
  attachment.append(link);
  attachment.hidden = false;
}

async function renderAlbum(item) {
  addMeta('Datum alba', formatDate(item.content_date));
  setCommonContent(item);
  const { data: photos, error } = await supabase
    .from('gallery_photos')
    .select('id,file_path,caption,position')
    .eq('album_id', item.id)
    .order('position');
  if (error) throw error;

  const grid = document.querySelector('#detail-photos');
  if (!photos.length) {
    const empty = document.createElement('p');
    empty.className = 'detail-empty';
    empty.textContent = 'Toto album zatím neobsahuje žádné fotografie.';
    grid.append(empty);
    grid.hidden = false;
    return;
  }

  const tiles = await Promise.all(photos.map(async (photo) => {
    const url = await signedFileUrl(photo.file_path);
    if (!url) throw new Error('Fotografii se nepodařilo bezpečně otevřít.');
    const button = document.createElement('button');
    button.className = 'detail-photo';
    button.type = 'button';
    button.setAttribute('aria-label', `Zvětšit fotografii: ${photo.caption || item.title}`);
    const image = document.createElement('img');
    image.src = url;
    image.alt = photo.caption || item.title;
    image.loading = 'lazy';
    const caption = document.createElement('span');
    caption.textContent = photo.caption || 'Zvětšit fotografii';
    button.append(image, caption);
    button.addEventListener('click', () => {
      photoViewerImage.src = url;
      photoViewerImage.alt = photo.caption || item.title;
      photoViewerCaption.textContent = photo.caption || item.title;
      photoViewer.showModal();
    });
    return button;
  }));
  grid.replaceChildren(...tiles);
  grid.hidden = false;
}

async function loadDetail() {
  if (!supabase) {
    showState(`${configError} Detail obsahu nelze načíst.`, 'error');
    return;
  }
  const slug = params.get('slug');
  const validIdentifier = type === 'pages'
    ? /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug || '')
    : /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id || '');
  if (!Object.prototype.hasOwnProperty.call(typeLabels, type) || !validIdentifier) {
    showState('Požadovaný obsah nebyl nalezen.', 'not-found');
    return;
  }
  setBackLink();
  showState('Načítám obsah…');
  try {
    const query = supabase
      .from('content_items')
      .select('id,content_type,title,summary,body,category,content_date,event_time,location,document_type,published_on,remove_on,file_path')
      .eq('content_type', type);
    if (type === 'pages') query.eq('slug', slug);
    else query.eq('id', id);
    const { data: item, error } = await filterPublicContent(query).maybeSingle();
    if (error) throw error;
    if (!item) {
      showState('Tento obsah není dostupný. Mohl být odstraněn, archivován nebo již sejmut z úřední desky.', 'not-found');
      return;
    }

    if (type === 'news') await renderNews(item);
    if (type === 'events') renderEvent(item);
    if (type === 'board') await renderBoardItem(item);
    if (type === 'gallery') await renderAlbum(item);
    if (type === 'pages') setCommonContent(item);
    document.querySelector('#detail-meta').hidden = !document.querySelector('#detail-meta').childElementCount;
    showArticle();
  } catch (error) {
    showState(`Detail obsahu se nepodařilo načíst. ${errorMessage(error)}`, 'error');
  }
}

document.querySelector('#photo-viewer-close').addEventListener('click', () => photoViewer.close());
photoViewer.addEventListener('click', (event) => {
  if (event.target === photoViewer) photoViewer.close();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeMenu();
    if (photoViewer.open) photoViewer.close();
  }
});

loadDetail();

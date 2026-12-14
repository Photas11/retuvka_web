import {
  canManage,
  configError,
  errorMessage,
  escapeHtml,
  formatDate,
  publicationDateToday,
  publicPageUrl,
  roleLabel,
  signedFileUrl,
  slugify,
  statusLabels,
  supabase,
  typeLabels,
  uploadFile,
  validateFiles,
} from './supabase.js';

const statusNames = { ...statusLabels };
const viewLabels = {
  dashboard: 'Přehled',
  news: 'Aktuality',
  events: 'Události',
  board: 'Úřední deska',
  gallery: 'Fotogalerie',
  pages: 'Stránky',
  settings: 'Kontakty a nastavení',
};
const types = ['news', 'events', 'board', 'gallery', 'pages'];
const state = {
  user: null,
  profile: null,
  items: [],
  photos: [],
  settings: null,
  view: 'dashboard',
  editing: null,
  previewValues: null,
};

const shell = document.querySelector('.admin-shell');
const viewRoot = document.querySelector('#view-root');
const modal = document.querySelector('#modal-backdrop');
const modalBody = document.querySelector('#modal-body');
const modalFooter = document.querySelector('#modal-footer');
const notice = document.querySelector('.prototype-notice');
let toastTimer;

function showMessage(message, kind = 'error') {
  const box = document.querySelector('#runtime-status');
  if (!box) return;
  box.textContent = message;
  box.dataset.kind = kind;
  box.hidden = false;
}

function hideMessage() {
  const box = document.querySelector('#runtime-status');
  if (box) box.hidden = true;
}

function toast(message) {
  const box = document.querySelector('#toast');
  box.textContent = message;
  box.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => box.classList.remove('is-visible'), 4200);
}

function showLogin(message = '') {
  shell.hidden = true;
  let login = document.querySelector('#login-shell');
  if (!login) {
    login = document.createElement('main');
    login.id = 'login-shell';
    login.className = 'login-shell';
    login.innerHTML = `
      <a class="login-brand" href="index.html"><img src="assets/retuvka-logo.png" alt="Obec Řetůvka"></a>
      <section class="login-card">
        <p class="eyebrow">ADMINISTRACE OBCE</p>
        <h1>Přihlášení</h1>
        <p>Přístup je určen pouze pověřeným zaměstnancům obecního úřadu.</p>
        <div id="runtime-status" class="runtime-status" role="status" aria-live="polite" hidden></div>
        <form id="login-form" class="login-form">
          <label class="field">E-mail<input name="email" type="email" autocomplete="username" required></label>
          <label class="field">Heslo<input name="password" type="password" autocomplete="current-password" required></label>
          <button class="button" type="submit">Přihlásit se</button>
        </form>
        <p class="help-text">Účet zakládá správce v Supabase. Veřejná registrace je vypnutá.</p>
      </section>`;
    document.body.prepend(login);
    login.querySelector('#login-form').addEventListener('submit', signIn);
  }
  login.hidden = false;
  if (message) showMessage(message);
  else if (configError) showMessage(configError);
  else hideMessage();
}

async function signIn(event) {
  event.preventDefault();
  if (!supabase) return showMessage(configError);
  const form = new FormData(event.currentTarget);
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    const { error } = await supabase.auth.signInWithPassword({
      email: String(form.get('email')).trim(),
      password: String(form.get('password')),
    });
    if (error) throw error;
    await loadSession();
  } catch (error) {
    showMessage(errorMessage(error));
  } finally {
    button.disabled = false;
  }
}

function mapItem(row, today) {
  const scheduleReached = row.status === 'scheduled'
    && row.scheduled_on
    && row.scheduled_on <= today
    && (row.content_type !== 'board'
      || ((!row.published_on || row.published_on <= today)
        && (!row.remove_on || row.remove_on >= today)));
  return {
    id: row.id,
    type: row.content_type,
    title: row.title,
    summary: row.summary,
    body: row.body,
    category: row.category,
    status: scheduleReached ? 'published' : row.status,
    date: row.content_date,
    scheduledOn: row.scheduled_on,
    time: row.event_time?.slice(0, 5) || '',
    place: row.location,
    documentType: row.document_type,
    publishedOn: row.published_on,
    removeOn: row.remove_on,
    slug: row.slug,
    filePath: row.file_path,
    createdAt: row.created_at,
  };
}

async function loadData() {
  const [itemsResult, photosResult, settingsResult] = await Promise.all([
    supabase.from('content_items').select('*').order('content_date', { ascending: false }),
    supabase.from('gallery_photos').select('*').order('position'),
    supabase.from('site_settings').select('*').eq('id', 'public').maybeSingle(),
  ]);
  if (itemsResult.error) throw itemsResult.error;
  if (photosResult.error) throw photosResult.error;
  if (settingsResult.error) throw settingsResult.error;
  const today = publicationDateToday();
  state.items = itemsResult.data.map((row) => mapItem(row, today));
  state.photos = photosResult.data;
  state.settings = settingsResult.data;
  render();
}

async function loadSession() {
  if (!supabase) {
    showLogin(configError);
    return;
  }
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) throw error;
    if (!session) {
      showLogin();
      return;
    }
    state.user = session.user;
    const { data: profile, error: profileError } = await supabase
      .from('profiles').select('id,email,role').eq('id', session.user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile) {
      await supabase.auth.signOut();
      state.user = null;
      showLogin('Účet nemá přiřazenou roli. Požádejte správce webu o kontrolu účtu.');
      return;
    }
    state.profile = profile;
    const login = document.querySelector('#login-shell');
    if (login) login.hidden = true;
    shell.hidden = false;
    document.querySelector('#role-switch')?.closest('.role-control')?.remove();
    document.querySelector('#prototype-pill')?.replaceChildren('Připojeno');
    document.querySelector('#profile-button').textContent = profile.email.slice(0, 1).toLocaleUpperCase('cs');
    document.querySelector('#profile-button').setAttribute('aria-label', `Odhlásit ${profile.email}`);
    document.querySelector('#prototype-notice-copy').innerHTML = `<strong>CMS je připojené.</strong> Přihlášeno jako ${escapeHtml(profile.email)} · ${escapeHtml(roleLabel(profile.role))}.`;
    document.querySelectorAll('.nav-item').forEach((button) => {
      const type = button.dataset.view;
      if (types.includes(type)) button.hidden = !canManage(profile.role, type);
      if (type === 'settings') button.hidden = profile.role !== 'admin';
    });
    document.querySelector('#top-create').hidden = profile.role === 'board';
    await loadData();
  } catch (error) {
    state.user = null;
    state.profile = null;
    showLogin(`Přihlášení nebo načtení CMS selhalo: ${errorMessage(error)}`);
  }
}

function showError(error, prefix = 'Operace se nezdařila') {
  const message = `${prefix}: ${errorMessage(error)}`;
  const inline = modalBody.querySelector('#form-error');
  if (inline) {
    inline.textContent = message;
    inline.hidden = false;
  } else {
    toast(message);
  }
}

function statusPill(status) {
  return `<span class="status status-${escapeHtml(status)}">${escapeHtml(statusNames[status] || status)}</span>`;
}

function heading(kicker, title, description, button = '') {
  return `<div class="page-heading"><div><p class="eyebrow">${escapeHtml(kicker)}</p><h1>${escapeHtml(title)}</h1><p>${escapeHtml(description)}</p></div>${button}</div>`;
}

function dashboard() {
  const count = (type, status) => state.items.filter((item) => item.type === type && (!status || item.status === status)).length;
  const expiring = state.items.filter((item) => item.type === 'board' && item.status === 'published' && item.removeOn
    && (new Date(`${item.removeOn}T00:00:00`) - new Date(new Date().toDateString())) / 86400000 <= 10
    && item.removeOn >= new Date().toISOString().slice(0, 10));
  const quickActionIcons = { news: 'A', events: 'U', board: 'D', gallery: 'F', pages: 'S' };
  const quickActionLabels = { news: 'aktualitu', events: 'událost', board: 'dokument', gallery: 'fotogalerii', pages: 'stránku' };
  return `${heading('PŘEHLED WEBU', 'Dobrý den', 'Zde najdete přehled uloženého obsahu a nejbližších úkolů.')}
    <div class="stats-grid">
      <article class="stat-card"><span class="stat-icon">▤</span><div class="stat-copy"><span>Aktivní aktuality</span><strong>${count('news', 'published')}</strong></div></article>
      <article class="stat-card"><span class="stat-icon gold">▦</span><div class="stat-copy"><span>Události</span><strong>${count('events')}</strong></div></article>
      <article class="stat-card"><span class="stat-icon blue">▧</span><div class="stat-copy"><span>Na úřední desce</span><strong>${count('board', 'published')}</strong></div></article>
      <article class="stat-card"><span class="stat-icon rose">▧</span><div class="stat-copy"><span>Fotogalerie</span><strong>${count('gallery')}</strong></div></article>
    </div>
    <div class="dashboard-grid">
      <section class="panel"><div class="panel-header"><div><h2>Rychlé akce</h2><p>Začněte nejčastějším úkolem</p></div></div>
        <div class="panel-body"><div class="quick-actions">
          ${types.map((type) => `<button type="button" class="quick-action" data-new="${type}"${canManage(state.profile.role, type) ? '' : ' disabled'}><span class="quick-action-icon" aria-hidden="true">${quickActionIcons[type]}</span><span class="quick-action-copy"><strong>Přidat ${quickActionLabels[type]}</strong><small>${escapeHtml(viewLabels[type])}</small></span></button>`).join('')}
        </div></div>
      </section>
      <section class="panel"><div class="panel-header"><div><h2>Dokumenty ke kontrole</h2><p>Blížící se termín sejmutí</p></div><button type="button" class="text-button" data-go="board">Zobrazit desku →</button></div>
        <div class="panel-body"><div class="expiry-list">${expiring.length ? expiring.map((item) => `<div class="expiry-item"><span class="expiry-icon">!</span><div><strong>${escapeHtml(item.title)}</strong><small>Sejmout ${formatDate(item.removeOn)}</small></div><button type="button" data-action="edit" data-type="board" data-id="${item.id}"${canManage(state.profile.role, 'board') ? '' : ' disabled'}>Upravit</button></div>`).join('') : '<p class="help-text">Žádný dokument se v nejbližších dnech nesejme.</p>'}</div></div>
      </section>
      <section class="panel"><div class="panel-header"><div><h2>Poslední obsah</h2><p>Nejnovější záznamy v CMS</p></div><button type="button" class="text-button" data-go="news">Přejít na obsah →</button></div>
        <div class="panel-body"><div class="recent-list">${state.items.slice(0, 5).map((item) => `<div class="recent-row"><span class="recent-title">${escapeHtml(item.title)}</span><span class="recent-meta">${formatDate(item.date)}</span>${statusPill(item.status)}</div>`).join('') || '<p class="help-text">Zatím zde nejsou žádné záznamy.</p>'}</div></div>
      </section>
      <section class="panel"><div class="panel-header"><div><h2>Přihlášený účet</h2><p>Oprávnění vychází z role v databázi</p></div></div><div class="panel-body"><span class="status status-published">${escapeHtml(roleLabel(state.profile.role))}</span><p class="help-text">${escapeHtml(state.profile.email)}</p></div></section>
    </div>`;
}

function listView(type) {
  const labels = {
    news: ['Aktuality', 'Přidávejte a upravujte zprávy pro občany.', 'Hledat aktualitu…'],
    events: ['Události', 'Spravujte termíny a události v kalendáři.', 'Hledat událost…'],
    board: ['Úřední deska', 'Dokumenty, termíny vyvěšení a archiv.', 'Hledat dokument…'],
    gallery: ['Fotogalerie', 'Alba a fotografie z dění v obci.', 'Hledat galerii…'],
    pages: ['Stránky', 'Spravujte zveřejněné informační stránky a jejich adresy.', 'Hledat stránku…'],
  }[type];
  const rows = state.items.filter((item) => item.type === type);
  return `${heading(type === 'board' ? 'DOKUMENTY OBCE' : 'SPRÁVA OBSAHU', labels[0], labels[1],
    `<button type="button" class="button" data-new="${type}"><span class="plus">+</span>Přidat ${escapeHtml(typeLabels[type].toLocaleLowerCase('cs'))}</button>`)}
    <div class="filter-bar">
      <label class="search-field"><span aria-hidden="true">⌕</span><input id="list-search" type="search" placeholder="${labels[2]}" aria-label="${labels[2]}"></label>
      <select id="status-filter" aria-label="Filtrovat podle stavu"><option value="">Všechny stavy</option>${Object.entries(statusNames).map(([key, value]) => `<option value="${key}">${value}</option>`).join('')}</select>
      ${type === 'events' ? '<select id="category-filter" aria-label="Filtrovat podle kategorie"><option value="">Všechny kategorie</option><option>Společenské</option><option>Obec</option><option>Kultura</option><option>Sport</option></select>' : ''}
    </div>
    <div id="list-output"></div>
    <div class="list-caption"><span>Data jsou uložena v databázi Supabase.</span><span id="list-count"></span></div>`;
}

function settingsView() {
  const settings = state.settings || {};
  const profiles = state.profiles || [];
  return `${heading('NASTAVENÍ', 'Kontakty a nastavení', 'Spravujte údaje na veřejném webu a redakční role.', '<button type="submit" form="settings-form" class="button">Uložit nastavení</button>')}
    <section class="panel" style="margin-bottom:15px"><div class="panel-header"><div><h2>Kontakty obecního úřadu</h2><p>Vyplňujte až ověřené údaje.</p></div></div>
      <div class="panel-body"><form class="settings-form" id="settings-form">
        <h3 class="settings-section-heading">Obecní úřad</h3>
        ${settingsField('address', 'Adresa', settings.address || '')}
        ${settingsField('phone', 'Telefon', settings.phone || '', 'tel')}
        ${settingsField('email', 'E-mail', settings.email || '', 'email')}
        ${settingsField('office_hours', 'Úřední hodiny', settings.office_hours || '', 'textarea')}
        ${settingsField('ico', 'IČO', settings.ico || '')}
        ${settingsField('data_box_id', 'ID datové schránky', settings.data_box_id || '')}
        <h3 class="settings-section-heading">Starosta</h3>
        ${settingsField('mayor_name', 'Jméno starosty', settings.mayor_name || '')}
        ${settingsField('mayor_phone', 'Telefon', settings.mayor_phone || '', 'tel')}
        ${settingsField('mayor_email', 'E-mail', settings.mayor_email || '', 'email')}
        <h3 class="settings-section-heading">Místostarosta</h3>
        ${settingsField('deputy_mayor_name', 'Jméno místostarosty', settings.deputy_mayor_name || '')}
        ${settingsField('deputy_mayor_phone', 'Telefon', settings.deputy_mayor_phone || '', 'tel')}
        ${settingsField('deputy_mayor_email', 'E-mail', settings.deputy_mayor_email || '', 'email')}
        <h3 class="settings-section-heading">Účetní</h3>
        ${settingsField('accountant_name', 'Jméno účetní', settings.accountant_name || '')}
        ${settingsField('accountant_phone', 'Telefon', settings.accountant_phone || '', 'tel')}
        ${settingsField('accountant_email', 'E-mail', settings.accountant_email || '', 'email')}
        <h3 class="settings-section-heading">Oznámení</h3>
        ${settingsField('announcement', 'Důležité oznámení', settings.announcement || '', 'textarea')}
      </form></div>
    </section>
    <section class="panel"><div class="panel-header"><div><h2>Přístupové role</h2><p>Účty pozvěte v Supabase Auth; zde lze změnit jejich roli.</p></div></div>
      <div class="panel-body"><p class="help-text"><strong>Správce webu:</strong> veškerý obsah, kontakty a role.<br><strong>Redaktor:</strong> aktuality, události, galerie a stránky.<br><strong>Správce úřední desky:</strong> pouze dokumenty úřední desky.</p>
      <p class="help-text">První účet založte v Supabase Dashboard → Authentication → Users → Add user. Poté spusťte v SQL editoru: <code>update public.profiles set role = 'admin' where email = 'VÁŠ-E-MAIL';</code> Veřejná registrace je vypnutá. Správce může pozvat další uživatele a změnit jejich roli.</p>
      ${profiles.length ? `<div class="table-wrap"><table class="content-table"><thead><tr><th>E-mail</th><th>Role</th><th>Uložit</th></tr></thead><tbody>${profiles.map((profile) => `<tr><td>${escapeHtml(profile.email)}</td><td><select aria-label="Role pro ${escapeHtml(profile.email)}" data-profile-role="${profile.id}"${profile.id === state.user.id ? ' disabled' : ''}><option value="editor"${profile.role === 'editor' ? ' selected' : ''}>Redaktor</option><option value="board"${profile.role === 'board' ? ' selected' : ''}>Správce úřední desky</option><option value="admin"${profile.role === 'admin' ? ' selected' : ''}>Správce webu</option></select></td><td><button class="small-action" type="button" data-action="save-role" data-id="${profile.id}"${profile.id === state.user.id ? ' disabled' : ''}>Uložit roli</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="help-text">Přehled účtů se zobrazí správcům webu.</p>'}
      </div>
    </section>`;
}

function settingsField(name, label, value, type = 'text') {
  const control = type === 'textarea'
    ? `<textarea name="${name}">${escapeHtml(value)}</textarea>`
    : `<input name="${name}" type="${type}" value="${escapeHtml(value)}">`;
  return `<label class="field${type === 'textarea' ? ' field-full' : ''}">${label}${control}</label>`;
}

function render() {
  if (!state.profile) return;
  document.querySelector('#news-count').textContent = String(state.items.filter((item) => item.type === 'news' && item.status !== 'archived').length);
  document.querySelector('#board-count').textContent = String(state.items.filter((item) => item.type === 'board' && item.status === 'published').length);
  document.querySelector('#breadcrumb-current').textContent = viewLabels[state.view];
  viewRoot.innerHTML = state.view === 'dashboard' ? dashboard()
    : state.view === 'settings' ? settingsView()
      : listView(state.view);
  if (state.view !== 'dashboard' && state.view !== 'settings') refreshList();
}

function renderRows(type, records) {
  const columns = type === 'board'
    ? '<th>Dokument</th><th>Typ</th><th>Vyvěšeno</th><th>Sejmout</th><th>Stav</th><th>Akce</th>'
    : type === 'gallery'
      ? '<th>Album</th><th>Fotografie</th><th>Datum</th><th>Stav</th><th>Akce</th>'
      : type === 'pages'
        ? '<th>Název stránky</th><th>Slug</th><th>Stav</th><th>Akce</th>'
        : '<th>Název a popis</th><th>Kategorie</th><th>Datum</th><th>Stav</th><th>Akce</th>';
  const rows = records.map((item) => {
    const count = state.photos.filter((photo) => photo.album_id === item.id).length;
    const details = type === 'board'
      ? `<td>${escapeHtml(item.documentType || 'Dokument')}</td><td>${formatDate(item.publishedOn)}</td><td>${formatDate(item.removeOn)}</td>`
      : type === 'gallery'
        ? `<td>${count} fotografií</td><td>${formatDate(item.date)}</td>`
        : type === 'pages'
          ? `<td><code>${escapeHtml(item.slug || '—')}</code></td>`
          : `<td>${escapeHtml(item.category || '')}</td><td>${type === 'events' ? `${formatDate(item.date)}${item.time ? ` · ${escapeHtml(item.time)}` : ''}` : formatDate(item.date)}</td>`;
    return `<tr><td><span class="table-title">${escapeHtml(item.title)}</span><span class="table-subtitle">${escapeHtml(item.summary || item.place || item.filePath?.split('/').pop() || '—')}</span></td>${details}<td>${statusPill(item.status)}</td><td><div class="table-actions">
      ${item.filePath ? '<button class="small-action" type="button" data-action="file" data-id="' + item.id + '" data-type="' + type + '">Soubor</button>' : ''}
      ${type === 'gallery' && count ? `<button class="small-action" type="button" data-action="photos" data-id="${item.id}">Fotky</button>` : ''}
      ${type === 'pages' && item.slug && item.status === 'published' ? `<a class="small-action" href="${escapeHtml(publicPageUrl(item.slug))}" target="_blank" rel="noopener noreferrer">Otevřít</a>` : ''}
      <button class="small-action" type="button" data-action="preview" data-id="${item.id}" data-type="${type}">Náhled</button>
      <button class="small-action" type="button" data-action="edit" data-id="${item.id}" data-type="${type}">Upravit</button>
      <button class="small-action" type="button" data-action="status" data-id="${item.id}" data-type="${type}">${item.status === 'archived' ? 'Obnovit' : 'Archivovat'}</button>
      <button class="small-action" type="button" data-action="delete" data-id="${item.id}" data-type="${type}">Smazat</button>
    </div></td></tr>`;
  }).join('');
  if (!records.length) return '<div class="empty-state">Zatím zde nejsou žádné záznamy.</div>';
  return `<div class="table-wrap"><table class="content-table"><thead><tr>${columns}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

function refreshList() {
  const search = (document.querySelector('#list-search')?.value || '').trim().toLocaleLowerCase('cs');
  const status = document.querySelector('#status-filter')?.value || '';
  const category = document.querySelector('#category-filter')?.value || '';
  const source = state.items.filter((item) => item.type === state.view);
  const filtered = source.filter((item) => {
    const text = [item.title, item.summary, item.category, item.documentType, item.place, item.filePath].join(' ').toLocaleLowerCase('cs');
    return (!search || text.includes(search)) && (!status || item.status === status) && (!category || item.category === category);
  });
  const output = document.querySelector('#list-output');
  if (output) output.innerHTML = renderRows(state.view, filtered);
  const count = document.querySelector('#list-count');
  if (count) count.textContent = `${filtered.length} z ${source.length} záznamů`;
}

function field(name, label, value = '', options = {}) {
  const required = options.required !== false ? ' required' : '';
  const full = options.full ? ' field-full' : '';
  const labelText = `${escapeHtml(label)}${options.optional || options.required === false
    ? ' <span class="optional">(nepovinné)</span>'
    : ' <span class="required-mark" aria-hidden="true">*</span>'}`;
  if (options.select) {
    return `<label class="field${full}">${labelText}<select name="${name}"${required}>${options.select.map((option) => `<option value="${escapeHtml(option.value)}"${value === option.value ? ' selected' : ''}>${escapeHtml(option.label)}</option>`).join('')}</select></label>`;
  }
  if (options.textarea) return `<label class="field${full}">${labelText}<textarea name="${name}"${required}>${escapeHtml(value)}</textarea></label>`;
  if (options.file) return `<label class="field${full}">${labelText}<span class="file-drop"><input name="files" type="file" accept="${options.accept}"${options.multiple ? ' multiple' : ''}${options.multiple ? '' : ''}><strong>${escapeHtml(options.help)}</strong><small>Limit 10 MB na soubor</small></span></label>`;
  const placeholder = options.placeholder ? ` placeholder="${escapeHtml(options.placeholder)}"` : '';
  return `<label class="field${full}">${labelText}<input name="${name}" type="${options.type || 'text'}" value="${escapeHtml(value)}"${placeholder}${options.required === false ? '' : ' required'}></label>`;
}

const statusOptions = Object.entries(statusNames).map(([value, label]) => ({ value, label }));
function editorForm(type, item = {}, values = {}) {
  item = { ...item, ...values };
  const commonStatus = `${field('status', 'Stav', item.status || 'draft', { select: statusOptions })}<label class="field field-full scheduled-date" id="scheduled-date-field"${item.status === 'scheduled' ? '' : ' hidden'}><span>Datum zveřejnění <span class="required-mark" aria-hidden="true">*</span></span><input name="scheduled_on" type="date" value="${escapeHtml(item.scheduledOn || '')}"${item.status === 'scheduled' ? ' required' : ''}><small class="scheduled-date-help">Obsah se od tohoto dne zpřístupní veřejnosti při načtení webu.</small></label>`;
  const commonSummary = field('summary', 'Krátký úvod', item.summary || '', { full: true, textarea: true, required: false });
  let fields = '';
  if (type === 'news') fields = `${field('title', 'Titulek', item.title || '')}${field('category', 'Rubrika', item.category || 'Informace z obce', { select: ['Informace z obce', 'Pozvánka', 'Obec', 'Život v obci'].map((value) => ({ value, label: value })) })}${commonSummary}${field('body', 'Text aktuality', item.body || '', { full: true, textarea: true, required: false })}${field('date', 'Datum', item.date || new Date().toISOString().slice(0, 10), { type: 'date' })}${commonStatus}${field('file', 'Titulní obrázek', '', { file: true, optional: true, accept: 'image/jpeg,image/png,image/webp,image/gif', help: 'Vybrat obrázek' })}`;
  if (type === 'events') fields = `${field('title', 'Název události', item.title || '')}${field('category', 'Kategorie', item.category || 'Obec', { select: ['Obec', 'Společenské', 'Kultura', 'Sport', 'Děti'].map((value) => ({ value, label: value })) })}${field('date', 'Datum', item.date || new Date().toISOString().slice(0, 10), { type: 'date' })}${field('time', 'Čas', item.time || '17:00', { type: 'time', required: false })}${field('location', 'Místo konání', item.place || '', { full: true, required: false })}${commonSummary}${field('body', 'Popis události', item.body || '', { full: true, textarea: true, required: false })}${commonStatus}`;
  if (type === 'board') fields = `${field('title', 'Název dokumentu', item.title || '', { full: true })}${field('document_type', 'Typ dokumentu', item.documentType || 'Oznámení', { select: ['Oznámení', 'Veřejná vyhláška', 'Záměr obce', 'Rozpočet', 'Ostatní dokument'].map((value) => ({ value, label: value })) })}${field('published_on', 'Datum vyvěšení', item.publishedOn || new Date().toISOString().slice(0, 10), { type: 'date' })}${field('remove_on', 'Datum sejmutí', item.removeOn || '', { type: 'date', required: false })}${commonSummary}${commonStatus}${field('file', 'Dokument PDF', '', { file: true, full: true, optional: Boolean(item.filePath), accept: 'application/pdf,.pdf', help: item.filePath ? 'Nahradit PDF soubor' : 'Vybrat PDF soubor' })}`;
  if (type === 'gallery') fields = `${field('title', 'Název galerie', item.title || '')}${field('date', 'Datum galerie', item.date || new Date().toISOString().slice(0, 10), { type: 'date' })}${commonSummary}${commonStatus}${field('file', 'Fotografie', '', { file: true, full: true, multiple: true, optional: true, accept: 'image/jpeg,image/png,image/webp,image/gif', help: 'Vybrat jednu nebo více fotografií' })}`;
  if (type === 'pages') fields = `${field('title', 'Název stránky', item.title || '')}${field('slug', 'Adresa stránky (slug)', item.slug || '', { placeholder: 'např. kronika-obce', required: false })}${commonSummary}${field('body', 'Obsah stránky', item.body || '', { full: true, textarea: true, required: false })}${commonStatus}`;
  return `<form id="content-form" class="form-grid">${fields}<p id="form-error" class="runtime-status field-full" role="alert" hidden></p></form>`;
}

function openEditor(type, id = null, values = {}) {
  if (!canManage(state.profile.role, type)) {
    toast(`Role ${roleLabel(state.profile.role)} nemá oprávnění upravovat ${typeLabels[type]}.`);
    return;
  }
  const item = id ? state.items.find((entry) => entry.id === id) : null;
  state.editing = { type, item };
  document.querySelector('#modal-eyebrow').textContent = `${typeLabels[type].toLocaleUpperCase('cs')} · ${item ? 'ÚPRAVA' : 'NOVÝ ZÁZNAM'}`;
  document.querySelector('#modal-title').textContent = `${item ? 'Upravit' : 'Přidat'} ${typeLabels[type].toLocaleLowerCase('cs')}`;
  modalBody.innerHTML = editorForm(type, item || {}, values);
  const form = modalBody.querySelector('#content-form');
  form.addEventListener('submit', saveContent);
  const statusField = form.querySelector('[name="status"]');
  const scheduleDateField = form.querySelector('#scheduled-date-field');
  const scheduleDateInput = form.querySelector('[name="scheduled_on"]');
  const slugInput = form.querySelector('[name="slug"]');
  if (slugInput) {
    slugInput.addEventListener('blur', () => {
      slugInput.value = slugify(slugInput.value || form.elements.title.value);
    });
  }
  const updateScheduleDateField = () => {
    const scheduled = statusField.value === 'scheduled';
    scheduleDateField.hidden = !scheduled;
    scheduleDateInput.required = scheduled;
    if (!scheduled) scheduleDateInput.value = '';
  };
  statusField.addEventListener('change', updateScheduleDateField);
  updateScheduleDateField();
  modalFooter.innerHTML = `<button type="button" class="button button-quiet" data-modal-action="preview">Náhled</button><div>${item ? '<button type="button" class="button button-danger" data-modal-action="delete">Smazat</button>' : ''}<button type="button" class="button button-secondary" data-modal-action="close">Zrušit</button><button type="submit" form="content-form" class="button">Uložit</button></div>`;
  modal.hidden = false;
  document.body.classList.add('modal-open');
  modalBody.querySelector('input,textarea,select')?.focus();
}

function closeModal() {
  modal.hidden = true;
  document.body.classList.remove('modal-open');
  state.editing = null;
}

function formRow(type, formData, id) {
  return {
    id,
    content_type: type,
    title: String(formData.get('title') || '').trim(),
    summary: String(formData.get('summary') || '').trim(),
    body: String(formData.get('body') || '').trim(),
    category: String(formData.get('category') || ''),
    status: String(formData.get('status') || 'draft'),
    scheduled_on: String(formData.get('status') === 'scheduled' ? formData.get('scheduled_on') || '' : '') || null,
    content_date: String(formData.get('date') || formData.get('published_on') || new Date().toISOString().slice(0, 10)),
    event_time: formData.get('time') || null,
    location: String(formData.get('location') || ''),
    document_type: String(formData.get('document_type') || ''),
    published_on: formData.get('published_on') || null,
    remove_on: formData.get('remove_on') || null,
    slug: type === 'pages'
      ? slugify(formData.get('slug') || formData.get('title'))
      : null,
  };
}

async function saveContent(event) {
  event.preventDefault();
  const form = event.currentTarget;
  if (!form.reportValidity()) {
    const error = form.querySelector('#form-error');
    error.textContent = 'Zkontrolujte povinná pole označená hvězdičkou.';
    error.hidden = false;
    form.querySelector(':invalid')?.focus();
    return;
  }
  const submitButton = modalFooter.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  submitButton.textContent = 'Ukládám…';
  const { type, item } = state.editing;
  const recordId = item?.id || crypto.randomUUID();
  const files = Array.from(form.elements.files?.files || []);
  try {
    validateFiles(files, type);
    if (type === 'board' && !item?.filePath && files.length !== 1) {
      throw new Error('Před uložením dokumentu vyberte jedno PDF.');
    }
    if (type !== 'gallery' && files.length > 1) throw new Error('V tomto formuláři lze vybrat jen jeden soubor.');
    const formData = new FormData(form);
    const uploaded = [];
    for (const file of files) uploaded.push(await uploadFile(file, state.user.id, type, recordId));
    const row = formRow(type, formData, recordId);
    if (type === 'pages' && !row.slug) {
      throw new Error('Z názvu ani adresy stránky se nepodařilo vytvořit platný slug. Zadejte alespoň jedno písmeno nebo číslo.');
    }
    if (uploaded.length && type !== 'gallery') row.file_path = uploaded[0];
    if (!uploaded.length && item?.filePath) row.file_path = item.filePath;
    const result = item
      ? await supabase.from('content_items').update(row).eq('id', item.id).select().single()
      : await supabase.from('content_items').insert(row).select().single();
    if (result.error) {
      if (uploaded.length) {
        const cleanup = await supabase.storage.from('site-media').remove(uploaded);
        if (cleanup.error) throw new Error(`${errorMessage(result.error)} Nahrané soubory se navíc nepodařilo uklidit: ${errorMessage(cleanup.error)}`);
      }
      throw result.error;
    }
    if (type === 'gallery' && uploaded.length) {
      const { error } = await supabase.from('gallery_photos').insert(uploaded.map((filePath, position) => ({
        album_id: recordId, file_path: filePath, position,
      })));
      if (error) {
        if (!item) {
          const rollback = await supabase.from('content_items').delete().eq('id', recordId);
          if (rollback.error) throw new Error(`${errorMessage(error)} Zároveň se nepodařilo odstranit nově vytvořený záznam: ${errorMessage(rollback.error)}`);
        }
        const cleanup = await supabase.storage.from('site-media').remove(uploaded);
        if (cleanup.error) throw new Error(`${errorMessage(error)} Nahrané soubory se navíc nepodařilo uklidit: ${errorMessage(cleanup.error)}`);
        throw error;
      }
    }
    if (item?.filePath && uploaded.length && type !== 'gallery') {
      const { error: cleanupError } = await supabase.storage.from('site-media').remove([item.filePath]);
      if (cleanupError) {
        toast(`Záznam byl uložen, ale předchozí soubor se nepodařilo odstranit: ${errorMessage(cleanupError)}`);
      }
    }
    closeModal();
    await loadData();
    toast(`${typeLabels[type]} „${row.title}“ bylo uloženo.`);
  } catch (error) {
    showError(error, 'Uložení selhalo');
  } finally {
    if (submitButton.isConnected) {
      submitButton.disabled = false;
      submitButton.textContent = 'Uložit';
    }
  }
}

async function updateStatus(type, id) {
  const item = state.items.find((entry) => entry.id === id);
  if (!item) return;
  const status = item.status === 'archived' ? 'draft' : 'archived';
  try {
    const { error } = await supabase.from('content_items').update({ status }).eq('id', id);
    if (error) throw error;
    await loadData();
    toast(`Stav „${item.title}“ byl změněn na ${statusNames[status]}.`);
  } catch (error) {
    toast(`Změnu stavu se nepodařilo uložit: ${errorMessage(error)}`);
  }
}

async function deleteContent(type, id) {
  const item = state.items.find((entry) => entry.id === id);
  if (!item || !window.confirm(`Opravdu chcete trvale smazat „${item.title}“?`)) return;
  try {
    if (type === 'gallery') {
      const files = state.photos.filter((photo) => photo.album_id === id).map((photo) => photo.file_path);
      if (files.length) {
        const { error } = await supabase.storage.from('site-media').remove(files);
        if (error) throw error;
      }
    } else if (item.filePath) {
      const { error } = await supabase.storage.from('site-media').remove([item.filePath]);
      if (error) throw error;
    }
    const { error } = await supabase.from('content_items').delete().eq('id', id);
    if (error) throw error;
    await loadData();
    toast('Záznam byl smazán.');
  } catch (error) {
    toast(`Smazání se nepodařilo: ${errorMessage(error)}`);
  }
}

async function openFile(item) {
  try {
    const url = await signedFileUrl(item.filePath);
    if (!url) throw new Error('Záznam nemá přiložený soubor.');
    window.open(url, '_blank', 'noopener,noreferrer');
  } catch (error) {
    toast(`Soubor nelze otevřít: ${errorMessage(error)}`);
  }
}

async function saveSettings(event) {
  event.preventDefault();
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) {
    toast('Formulář nastavení není dostupný.');
    return;
  }
  try {
    const values = Object.fromEntries(new FormData(form).entries());
    const { error } = await supabase.from('site_settings').update(values).eq('id', 'public');
    if (error) throw error;
    await loadData();
    toast('Nastavení bylo uloženo.');
  } catch (error) {
    toast(`Uložení nastavení selhalo: ${errorMessage(error)}`);
  }
}

async function loadProfiles() {
  if (state.profile.role !== 'admin') {
    state.profiles = [];
    return;
  }
  const { data, error } = await supabase.from('profiles').select('id,email,role').order('email');
  if (error) throw error;
  state.profiles = data;
}

async function saveRole(id) {
  const select = document.querySelector(`[data-profile-role="${CSS.escape(id)}"]`);
  try {
    const { error } = await supabase.from('profiles').update({ role: select.value }).eq('id', id);
    if (error) throw error;
    await loadProfiles();
    render();
    toast('Role uživatele byla změněna.');
  } catch (error) {
    toast(`Změna role selhala: ${errorMessage(error)}`);
  }
}

async function showPhotos(albumId) {
  const photos = state.photos.filter((photo) => photo.album_id === albumId);
  try {
    const urls = await Promise.all(photos.map(async (photo) => ({
      photo,
      url: await signedFileUrl(photo.file_path),
    })));
    modalBody.innerHTML = `<div class="gallery-admin-grid">${urls.map(({ photo, url }) => `<figure class="album-card"><img src="${escapeHtml(url)}" alt="${escapeHtml(photo.caption || 'Fotografie z galerie')}" style="width:100%;height:150px;object-fit:cover"><figcaption class="album-body">${escapeHtml(photo.caption || 'Fotografie')}</figcaption></figure>`).join('')}</div>`;
    document.querySelector('#modal-eyebrow').textContent = 'FOTOGALERIE';
    document.querySelector('#modal-title').textContent = 'Fotografie v albu';
    modalFooter.innerHTML = '<div></div><button type="button" class="button button-secondary" data-modal-action="close">Zavřít</button>';
    modal.hidden = false;
  } catch (error) {
    toast(`Fotografie nelze načíst: ${errorMessage(error)}`);
  }
}

function setView(view) {
  state.view = view;
  document.querySelectorAll('.nav-item').forEach((button) => button.classList.toggle('is-active', button.dataset.view === view));
  document.querySelector('#admin-sidebar').classList.remove('is-open');
  document.querySelector('#sidebar-scrim').classList.remove('is-open');
  document.querySelector('#mobile-menu').setAttribute('aria-expanded', 'false');
  if (view === 'settings') {
    loadProfiles().then(render).catch((error) => toast(`Seznam rolí se nepodařilo načíst: ${errorMessage(error)}`));
  }
  render();
}

document.querySelectorAll('.nav-item').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
document.querySelector('#top-create').addEventListener('click', () => openEditor('news'));
document.querySelector('#profile-button').addEventListener('click', async () => {
  if (!window.confirm(`Odhlásit účet ${state.profile?.email || ''}?`)) return;
  const { error } = await supabase.auth.signOut();
  if (error) showError(error, 'Odhlášení selhalo');
  else {
    state.profile = null;
    state.user = null;
    showLogin();
  }
});
document.querySelector('#dismiss-notice').addEventListener('click', () => notice.remove());
document.querySelector('#mobile-menu').addEventListener('click', () => {
  const open = !document.querySelector('#admin-sidebar').classList.contains('is-open');
  document.querySelector('#admin-sidebar').classList.toggle('is-open', open);
  document.querySelector('#sidebar-scrim').classList.toggle('is-open', open);
  document.querySelector('#mobile-menu').setAttribute('aria-expanded', String(open));
});
document.querySelector('#sidebar-scrim').addEventListener('click', () => {
  document.querySelector('#admin-sidebar').classList.remove('is-open');
  document.querySelector('#sidebar-scrim').classList.remove('is-open');
});
document.querySelector('#modal-close').addEventListener('click', closeModal);
modal.addEventListener('click', (event) => { if (event.target === modal) closeModal(); });
modalFooter.addEventListener('click', (event) => {
  const action = event.target.closest('[data-modal-action]')?.dataset.modalAction;
  const editPreview = event.target.closest('[data-action="edit-preview"]');
  if (editPreview) {
    openEditor(editPreview.dataset.type, editPreview.dataset.id);
    return;
  }
  if (action === 'close') closeModal();
  if (action === 'delete' && state.editing) deleteContent(state.editing.type, state.editing.item.id).then(closeModal);
  if (action === 'preview') {
    const form = modalBody.querySelector('#content-form');
    if (!form?.reportValidity()) return;
    const data = Object.fromEntries(new FormData(form).entries());
    state.previewValues = data;
    document.querySelector('#modal-eyebrow').textContent = 'NÁHLED OBSAHU';
    document.querySelector('#modal-title').textContent = data.title || 'Náhled';
    modalBody.innerHTML = `<article class="preview-card"><p class="preview-meta">${escapeHtml(typeLabels[state.editing.type])} · ${escapeHtml(statusNames[data.status])}</p><h3>${escapeHtml(data.title)}</h3><p>${escapeHtml(data.summary || data.body || '')}</p><p>${formatDate(data.date || data.published_on)}</p></article>`;
    modalFooter.innerHTML = '<button type="button" class="button button-quiet" data-modal-action="back">← Zpět k úpravám</button><div><button type="button" class="button button-secondary" data-modal-action="close">Zavřít</button></div>';
  }
  if (action === 'back' && state.editing) {
    openEditor(state.editing.type, state.editing.item?.id, state.previewValues || {});
  }
});
viewRoot.addEventListener('input', (event) => { if (event.target.id === 'list-search') refreshList(); });
viewRoot.addEventListener('change', (event) => {
  if (event.target.matches('#status-filter,#category-filter')) refreshList();
});
viewRoot.addEventListener('submit', (event) => {
  if (event.target.id === 'settings-form') saveSettings(event);
});
viewRoot.addEventListener('click', (event) => {
  const target = event.target.closest('[data-new],[data-go],[data-action]');
  if (!target) return;
  if (target.dataset.new) openEditor(target.dataset.new);
  if (target.dataset.go) setView(target.dataset.go);
  if (target.dataset.action === 'edit') openEditor(target.dataset.type, target.dataset.id);
  if (target.dataset.action === 'status') updateStatus(target.dataset.type, target.dataset.id);
  if (target.dataset.action === 'delete') deleteContent(target.dataset.type, target.dataset.id);
  if (target.dataset.action === 'file') {
    const item = state.items.find((entry) => entry.id === target.dataset.id);
    if (item) openFile(item);
  }
  if (target.dataset.action === 'photos') showPhotos(target.dataset.id);
  if (target.dataset.action === 'preview') {
    const item = state.items.find((entry) => entry.id === target.dataset.id);
    if (!item) return;
    document.querySelector('#modal-eyebrow').textContent = 'NÁHLED OBSAHU';
    document.querySelector('#modal-title').textContent = item.title;
    modalBody.innerHTML = `<article class="preview-card"><p class="preview-meta">${escapeHtml(typeLabels[item.type])} · ${escapeHtml(statusNames[item.status])}</p><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.summary || item.body || '')}</p><p>${formatDate(item.date)}</p></article>`;
    modalFooter.innerHTML = `<button type="button" class="button button-secondary" data-modal-action="close">Zavřít</button><div><button type="button" class="button" data-modal-action="edit-preview" data-type="${item.type}" data-id="${item.id}">Upravit</button></div>`;
    modal.hidden = false;
  }
  if (target.dataset.action === 'save-role') saveRole(target.dataset.id);
  if (target.dataset.modalAction === 'edit-preview') {
    const { type, id } = target.dataset;
    openEditor(type, id);
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !modal.hidden) closeModal();
  if (event.key === 'Escape') {
    document.querySelector('#admin-sidebar').classList.remove('is-open');
    document.querySelector('#sidebar-scrim').classList.remove('is-open');
  }
});

if (supabase) {
  supabase.auth.onAuthStateChange(() => window.setTimeout(loadSession, 0));
}
loadSession();

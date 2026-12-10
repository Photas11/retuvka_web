import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const configError = !url || !key || url.includes('your-project')
  ? 'Chybí konfigurace Supabase. Zkopírujte .env.example do .env, doplňte URL projektu a veřejný anon/publishable klíč a znovu spusťte vývojový server.'
  : '';

export const supabase = configError ? null : createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const STORAGE_BUCKET = 'site-media';
export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

export function errorMessage(error) {
  if (!error) return 'Neznámá chyba.';
  if (error.code === 'Invalid login credentials') return 'E-mail nebo heslo není správné.';
  if (error.code === 'Failed to fetch' || (error.name === 'TypeError' && /fetch|network|load failed/i.test(error.message))) {
    return 'Supabase není dostupný. Zkontrolujte připojení a URL projektu.';
  }
  return error.message || 'Požadavek se nepodařilo dokončit.';
}

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export function formatDate(value) {
  if (!value) return '—';
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  return new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'long', year: 'numeric' })
    .format(new Date(year, month - 1, day));
}

export function publicationDateToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Prague',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const part = (type) => parts.find((entry) => entry.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function filterPublicContent(query) {
  const today = publicationDateToday();
  return query.or(`status.eq.published,and(status.eq.scheduled,scheduled_on.lte.${today})`);
}

export function roleLabel(role) {
  return ({
    admin: 'Správce webu',
    editor: 'Redaktor',
    board: 'Správce úřední desky',
  })[role] || 'Nepřiřazená role';
}

export const typeLabels = {
  news: 'Aktualita',
  events: 'Událost',
  board: 'Dokument',
  gallery: 'Galerie',
  pages: 'Stránka',
};

export function detailUrl(type, id) {
  const publicTypes = new Set(['news', 'events', 'board', 'gallery']);
  if (!publicTypes.has(type) || !id) {
    throw new Error('Pro detail obsahu chybí platný typ nebo identifikátor.');
  }
  const query = new URLSearchParams({ type, id });
  return `detail.html?${query.toString()}`;
}

export function publicPageUrl(slug) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug || '')) {
    throw new Error('Stránka nemá platný slug.');
  }
  return `detail.html?type=pages&slug=${encodeURIComponent(slug)}`;
}

export function slugify(value = '') {
  return String(value).normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export const statusLabels = {
  draft: 'Rozepsáno',
  scheduled: 'Naplánováno',
  published: 'Zveřejněno',
  archived: 'Archivováno',
};

export function canManage(role, type) {
  if (role === 'admin') return ['news', 'events', 'board', 'gallery', 'pages'].includes(type);
  if (role === 'editor') return ['news', 'events', 'gallery', 'pages'].includes(type);
  return role === 'board' && type === 'board';
}

export function validateFiles(files, type) {
  const allowed = type === 'board'
    ? new Set(['application/pdf'])
    : new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);

  for (const file of files) {
    if (!allowed.has(file.type)) {
      throw new Error(type === 'board'
        ? 'Úřední deska přijímá pouze soubory PDF.'
        : 'Vyberte obrázek JPG, PNG, WebP nebo GIF.');
    }
    if (file.size > MAX_FILE_SIZE) {
      throw new Error(`Soubor „${file.name}“ je větší než povolených 10 MB.`);
    }
  }
}

export async function signedFileUrl(path) {
  if (!supabase || !path) return null;
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export async function uploadFile(file, userId, type, recordId) {
  validateFiles([file], type);
  const cleanName = file.name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-100) || 'soubor';
  const path = `${userId}/${type}/${recordId}/${crypto.randomUUID()}-${cleanName}`;
  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(path, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

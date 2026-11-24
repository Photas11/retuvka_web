import {
  configError,
  detailUrl,
  escapeHtml,
  filterPublicContent,
  formatDate,
  publicPageUrl,
  signedFileUrl,
  supabase,
} from './supabase.js';

const monthNames = [
  'leden', 'únor', 'březen', 'duben', 'květen', 'červen',
  'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec',
];
const currentYear = document.querySelector('#current-year');
if (currentYear) currentYear.textContent = String(new Date().getFullYear());

const menuToggle = document.querySelector('.menu-toggle');
const primaryNav = document.querySelector('#primary-nav');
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
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeMenu();
});

const fallbackEvents = [
  { offset: 4, title: 'Ukázková událost v obci', type: 'Společenské' },
  { offset: 12, title: 'Setkání — ukázkový obsah', type: 'Obec' },
  { offset: 21, title: 'Akce pro občany — ukázka', type: 'Kultura' },
];
let events = fallbackEvents;
let visibleMonth = new Date();
visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
const monthTitle = document.querySelector('#month-title');
const calendarDays = document.querySelector('#calendar-days');
const calendarNote = document.querySelector('#calendar-note');
const upcomingEvents = document.querySelector('#upcoming-events');

function getEventDate(event, today = new Date()) {
  if (event.date) {
    const [year, month, day] = event.date.slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + event.offset);
}

function formatShortDate(date) {
  return `${date.getDate()}. ${monthNames[date.getMonth()].slice(0, 3)}`;
}

function renderUpcomingEvents() {
  const today = new Date();
  const upcoming = events.map((event) => ({ ...event, eventDate: getEventDate(event, today) }))
    .sort((a, b) => a.eventDate - b.eventDate)
    .slice(0, 4);
  upcomingEvents.replaceChildren(...upcoming.map((event) => {
    const item = document.createElement(event.id ? 'a' : 'article');
    item.className = 'event-item';
    if (event.id) item.href = detailUrl('events', event.id);
    const date = document.createElement('div');
    date.className = 'event-date';
    const day = document.createElement('strong');
    day.textContent = String(event.eventDate.getDate());
    const month = document.createElement('span');
    month.textContent = monthNames[event.eventDate.getMonth()].slice(0, 3);
    date.append(day, month);
    const details = document.createElement('div');
    const title = document.createElement('h4');
    title.textContent = event.title;
    const dateText = document.createElement('p');
    dateText.textContent = `${formatShortDate(event.eventDate)}${event.time ? ` · ${event.time}` : ' · čas a místo doplníme'}${event.place ? ` · ${event.place}` : ''}`;
    const type = document.createElement('span');
    type.className = 'event-type';
    type.textContent = event.type;
    details.append(title, dateText, type);
    item.append(date, details);
    return item;
  }));
  if (!upcoming.length) {
    const empty = document.createElement('p');
    empty.className = 'content-note';
    empty.textContent = 'Momentálně nejsou zveřejněné žádné nadcházející události.';
    upcomingEvents.append(empty);
  }
}

function renderCalendar() {
  if (!monthTitle || !calendarDays) return;
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;
  const today = new Date();
  const eventDates = new Map();
  events.forEach((event) => {
    const eventDate = getEventDate(event, today);
    if (eventDate.getFullYear() === year && eventDate.getMonth() === month) {
      eventDates.set(eventDate.getDate(), event);
    }
  });
  monthTitle.textContent = `${monthNames[month]} ${year}`;
  const cells = [];
  const totalCells = Math.ceil((startOffset + daysInMonth) / 7) * 7;
  for (let index = 0; index < totalCells; index += 1) {
    const dayNumber = index - startOffset + 1;
    const date = new Date(year, month, dayNumber);
    const isCurrentMonth = dayNumber > 0 && dayNumber <= daysInMonth;
    const isToday = isCurrentMonth && date.toDateString() === today.toDateString();
    const event = isCurrentMonth ? eventDates.get(dayNumber) : undefined;
    const eventTitle = event?.title;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'calendar-day';
    button.textContent = String(date.getDate());
    button.setAttribute('aria-label', `${date.getDate()}. ${monthNames[date.getMonth()]} ${date.getFullYear()}${eventTitle ? ` — ${eventTitle}` : ''}`);
    if (!isCurrentMonth) button.classList.add('is-outside');
    if (isToday) {
      button.classList.add('is-today');
      button.setAttribute('aria-current', 'date');
    }
    if (eventTitle) button.classList.add('has-event');
    button.addEventListener('click', () => {
      if (event?.id) {
        window.location.href = detailUrl('events', event.id);
        return;
      }
      calendarNote.textContent = eventTitle
        ? `${date.getDate()}. ${monthNames[month]}: ${eventTitle}${events === fallbackEvents ? '. Termín je pouze ukázkový.' : '.'}`
        : `Na ${date.getDate()}. ${monthNames[date.getMonth()]} zatím není zveřejněný program.`;
    });
    cells.push(button);
  }
  calendarDays.replaceChildren(...cells);
  calendarNote.textContent = events === fallbackEvents
    ? 'Vyberte den označený tečkou. Události jsou ukázkové.'
    : 'Vyberte den označený tečkou a zobrazte podrobnosti události.';
}

document.querySelector('#prev-month')?.addEventListener('click', () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
  renderCalendar();
});
document.querySelector('#next-month')?.addEventListener('click', () => {
  visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
  renderCalendar();
});

function connectionMessage(message) {
  const notice = document.querySelector('#connection-notice');
  notice.textContent = message;
  notice.hidden = false;
}

function setNews(items) {
  const grid = document.querySelector('.news-grid');
  if (!items.length) {
    grid.innerHTML = '<p class="content-note">Momentálně nejsou zveřejněné žádné aktuality.</p>';
    return;
  }
  grid.replaceChildren(...items.slice(0, 3).map((item, index) => {
    const article = document.createElement('article');
    article.className = `news-card${index === 0 ? ' news-card-featured' : ''}`;
    const art = document.createElement('div');
    art.className = `news-illustration news-illustration-${['one', 'two', 'three'][index]}`;
    art.setAttribute('aria-hidden', 'true');
    const glyph = document.createElement('span');
    glyph.textContent = ['Ř', '+', '✳'][index];
    const decoration = document.createElement('i');
    art.append(glyph, decoration);
    const content = document.createElement('div');
    content.className = 'news-card-content';
    const meta = document.createElement('p');
    meta.className = 'news-meta';
    meta.textContent = `${item.category || 'Aktualita'} · ${formatDate(item.content_date)}`;
    const title = document.createElement('h3');
    const titleLink = document.createElement('a');
    titleLink.href = detailUrl('news', item.id);
    titleLink.textContent = item.title;
    title.append(titleLink);
    const summary = document.createElement('p');
    summary.textContent = item.summary || '';
    const readMore = document.createElement('a');
    readMore.className = 'text-link';
    readMore.href = detailUrl('news', item.id);
    readMore.textContent = 'Číst celou aktualitu →';
    content.append(meta, title, summary, readMore);
    if (item.file_path) {
      signedFileUrl(item.file_path).then((url) => {
        if (!url) return;
        const image = document.createElement('img');
        image.src = url;
        image.alt = '';
        image.loading = 'lazy';
        image.className = 'public-content-image';
        article.insertBefore(image, content);
      }).catch(() => {
        connectionMessage('U fotografie aktuality se nepodařilo načíst soubor.');
      });
    }
    article.append(art, content);
    return article;
  }));
}

async function setBoard(items) {
  const list = document.querySelector('.board-list');
  if (!items.length) {
    list.innerHTML = '<p class="content-note">Momentálně nejsou vyvěšeny žádné dokumenty.</p>';
    return;
  }
  const articles = await Promise.all(items.slice(0, 5).map(async (item) => {
    const article = document.createElement('article');
    article.className = 'board-item';
    article.innerHTML = `<span class="file-icon" aria-hidden="true">▤</span><div class="board-copy"><span class="tag">${escapeHtml(item.document_type || 'Dokument')}</span><h3><a href="${escapeHtml(detailUrl('board', item.id))}">${escapeHtml(item.title)}</a></h3><p>Vyvěšeno: ${escapeHtml(formatDate(item.published_on))} · Sejmuto: ${escapeHtml(formatDate(item.remove_on))}</p></div>`;
    if (item.file_path) {
      const link = document.createElement('a');
      link.className = 'download-link';
      link.textContent = 'PDF ↗';
      link.setAttribute('aria-label', `Otevřít dokument ${item.title}`);
      link.href = await signedFileUrl(item.file_path);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      article.append(link);
    }
    return article;
  }));
  list.replaceChildren(...articles);
}

async function setGallery(albums, photos) {
  const grid = document.querySelector('.gallery-grid');
  if (!albums.length) {
    grid.innerHTML = '<p class="content-note">Zatím nebyly publikovány žádné galerie.</p>';
    return;
  }
  const tiles = await Promise.all(albums.slice(0, 3).map(async (album, index) => {
    const photo = photos.find((entry) => entry.album_id === album.id);
    const tile = document.createElement('a');
    tile.className = `gallery-tile${index === 0 ? ' gallery-large' : ''}`;
    tile.href = detailUrl('gallery', album.id);
    const art = document.createElement('span');
    art.className = `gallery-art gallery-art-${['one', 'two', 'three'][index]}`;
    if (photo) {
      const url = await signedFileUrl(photo.file_path);
      if (url) art.style.backgroundImage = `url("${url}")`;
    }
    const label = document.createElement('span');
    label.className = 'gallery-label';
    label.textContent = album.title;
    const subtitle = document.createElement('small');
    subtitle.textContent = 'Fotogalerie';
    label.append(subtitle);
    const arrow = document.createElement('span');
    arrow.className = 'gallery-open';
    arrow.textContent = '↗';
    arrow.setAttribute('aria-hidden', 'true');
    tile.append(art, label, arrow);
    return tile;
  }));
  grid.replaceChildren(...tiles);
}

function setContacts(settings) {
  const card = document.querySelector('.office-card');
  if (!card || !settings) return;
  card.querySelector('h3').textContent = settings.office_name || 'Obecní úřad Řetůvka';
  card.querySelector('.office-address span').textContent = settings.address || 'Údaje doplní obecní úřad';
  const contactValues = card.querySelectorAll('.office-details > span');
  contactValues[0].lastChild.textContent = settings.phone || 'Telefon doplní úřad';
  contactValues[1].lastChild.textContent = settings.email || 'E-mail doplní úřad';
  card.querySelector('.office-hours strong').textContent = settings.office_hours || 'Úřední hodiny doplní úřad';
}

function setAnnouncement(settings) {
  const notice = document.querySelector('.section-notice');
  if (settings?.announcement) {
    notice.querySelector('.notice-inner p').textContent = settings.announcement;
    notice.hidden = false;
  } else {
    notice.hidden = true;
  }
}

function setPublicPage(page) {
  if (!page) return;
  const section = document.querySelector('#obec');
  if (!section) return;
  if (page.title) section.querySelector('h2').textContent = page.title;
  if (page.summary || page.body) section.querySelector('.intro-text').textContent = page.summary || page.body;
}

function setPages(pages) {
  const grid = document.querySelector('#page-links');
  const publicPages = pages.filter((page) => page.slug);
  if (!publicPages.length) {
    grid.innerHTML = '<p class="content-note">Další informační stránky zatím nejsou zveřejněny.</p>';
    return;
  }
  grid.replaceChildren(...publicPages.map((page) => {
    const link = document.createElement('a');
    link.className = 'page-card';
    link.href = publicPageUrl(page.slug);
    const title = document.createElement('h3');
    title.textContent = page.title;
    link.append(title);
    if (page.summary) {
      const summary = document.createElement('p');
      summary.textContent = page.summary;
      link.append(summary);
    }
    const readMore = document.createElement('span');
    readMore.className = 'page-card-link';
    readMore.textContent = 'Otevřít stránku →';
    link.append(readMore);
    return link;
  }));
}

async function loadPublishedContent() {
  if (!supabase) {
    connectionMessage(`${configError} Zatím se zobrazuje pouze zástupný obsah prototypu.`);
    return;
  }
  try {
    const [news, eventsResult, board, albums, photos, pages, settings] = await Promise.all([
      filterPublicContent(supabase.from('content_items').select('id,title,summary,category,content_date,file_path').eq('content_type', 'news')).order('content_date', { ascending: false }),
      filterPublicContent(supabase.from('content_items').select('id,title,summary,category,content_date,event_time,location').eq('content_type', 'events')).gte('content_date', new Date().toISOString().slice(0, 10)).order('content_date'),
      filterPublicContent(supabase.from('content_items').select('id,title,document_type,published_on,remove_on,file_path').eq('content_type', 'board')).order('published_on', { ascending: false }),
      filterPublicContent(supabase.from('content_items').select('id,title,content_date,summary').eq('content_type', 'gallery')).order('content_date', { ascending: false }),
      supabase.from('gallery_photos').select('id,album_id,file_path,position').order('position'),
      filterPublicContent(supabase.from('content_items').select('id,title,summary,body,slug').eq('content_type', 'pages')).order('title'),
      supabase.from('site_settings').select('*').eq('id', 'public').maybeSingle(),
    ]);
    for (const result of [news, eventsResult, board, albums, photos, pages, settings]) {
      if (result.error) throw result.error;
    }
    await setBoard(board.data);
    await setGallery(albums.data, photos.data);
    setNews(news.data);
    setContacts(settings.data);
    setAnnouncement(settings.data);
    setPublicPage(pages.data.find((page) => page.slug === 'obec'));
    setPages(pages.data);
    events = eventsResult.data.map((event) => ({
      id: event.id,
      date: event.content_date,
      title: event.title,
      type: event.category || 'Obec',
      time: event.event_time?.slice(0, 5) || '',
      place: event.location || '',
    }));
    renderCalendar();
    renderUpcomingEvents();
    connectionMessage('Zobrazuje se obsah načtený z CMS.');
    document.querySelector('#connection-notice').dataset.kind = 'success';
  } catch (error) {
    connectionMessage(`Obsah z CMS se nepodařilo načíst. ${error.message || 'Zkontrolujte připojení Supabase.'} Zobrazený obsah zůstává pouze ukázkový.`);
  }
}

renderCalendar();
renderUpcomingEvents();
loadPublishedContent();

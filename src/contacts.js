import { configError, errorMessage, supabase } from './supabase.js';
import { setupPublicNavigation } from './public-navigation.js';

const closeMenu = setupPublicNavigation();
const status = document.querySelector('#contacts-status');
const currentYear = document.querySelector('#current-year');

if (currentYear) currentYear.textContent = String(new Date().getFullYear());

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeMenu();
});

function showStatus(message, kind = 'info') {
  status.textContent = message;
  status.dataset.kind = kind;
  status.hidden = false;
}

function setContactValue(element, settings) {
  const value = String(settings[element.dataset.setting] || '').trim();
  element.textContent = value || 'Údaj zatím není vyplněn.';

  if (!element.dataset.link || !value) {
    element.removeAttribute('href');
    return;
  }

  if (element.dataset.link === 'tel') {
    const phone = value.replace(/[^\d+]/g, '');
    if (/^\+?\d+$/.test(phone)) element.href = `tel:${phone}`;
    else element.removeAttribute('href');
    return;
  }

  if (element.dataset.link === 'mailto' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    element.href = `mailto:${value}`;
  } else {
    element.removeAttribute('href');
  }
}

async function loadContacts() {
  if (!supabase) {
    showStatus(configError, 'error');
    return;
  }

  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('*')
      .eq('id', 'public')
      .maybeSingle();
    if (error) throw error;
    if (!data) {
      showStatus('Kontaktní údaje obce zatím nejsou nastaveny.');
      return;
    }

    document.querySelectorAll('[data-setting]').forEach((element) => setContactValue(element, data));

    const hasContactData = [
      'address',
      'phone',
      'email',
      'office_hours',
      'mayor_name',
      'mayor_phone',
      'mayor_email',
      'deputy_mayor_name',
      'deputy_mayor_phone',
      'deputy_mayor_email',
      'accountant_name',
      'accountant_phone',
      'accountant_email',
      'ico',
      'data_box_id',
    ].some((key) => String(data[key] || '').trim());

    if (!hasContactData) showStatus('Kontaktní údaje obce zatím nejsou vyplněny.');
  } catch (error) {
    showStatus(`Kontaktní údaje se nepodařilo načíst. ${errorMessage(error)}`, 'error');
  }
}

loadContacts();

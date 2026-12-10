export function setupPublicNavigation() {
  const menuToggle = document.querySelector('.menu-toggle');
  const primaryNav = document.querySelector('#primary-nav');
  const closeMenu = () => {
    menuToggle?.setAttribute('aria-expanded', 'false');
    primaryNav?.classList.remove('is-open');
  };

  menuToggle?.addEventListener('click', () => {
    const isExpanded = menuToggle.getAttribute('aria-expanded') === 'true';
    menuToggle.setAttribute('aria-expanded', String(!isExpanded));
    primaryNav?.classList.toggle('is-open', !isExpanded);
  });
  primaryNav?.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));

  return closeMenu;
}

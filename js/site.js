/* Site behaviour: image lightbox and case-study scroll-spy.
   Everything here is progressive enhancement; links and content work without it. */
(() => {
  'use strict';

  /* ---------- lightbox ---------- */
  const triggers = document.querySelectorAll('a[data-lightbox]');
  if (triggers.length && typeof HTMLDialogElement === 'function') {
    const dlg = document.createElement('dialog');
    dlg.className = 'lightbox';
    dlg.setAttribute('aria-label', 'Enlarged image');
    dlg.innerHTML = '<button type="button" class="lb-close">Close<span class="sr-only"> image</span> (Esc)</button>' +
      '<figure><div class="lb-img"><img alt=""></div><figcaption></figcaption></figure>';
    document.body.appendChild(dlg);
    const img = dlg.querySelector('img'), cap = dlg.querySelector('figcaption'), box = dlg.querySelector('.lb-img');
    let opener = null;

    triggers.forEach((a) => a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // let "open in new tab" work
      e.preventDefault();
      const thumb = a.querySelector('img');
      opener = a;
      img.src = a.getAttribute('href');
      img.alt = thumb ? thumb.alt : '';
      box.className = 'lb-img ' + (a.dataset.panel || '');
      const fc = a.closest('figure') && a.closest('figure').querySelector('figcaption');
      cap.textContent = fc ? fc.textContent : '';
      dlg.showModal();
      dlg.querySelector('.lb-close').focus();
    }));
    dlg.querySelector('.lb-close').addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); }); // backdrop click
    dlg.addEventListener('close', () => { if (opener) opener.focus(); img.removeAttribute('src'); });
  }

  /* ---------- scroll-spy for the sticky section list ---------- */
  const tocLinks = [...document.querySelectorAll('.toc a')];
  if (tocLinks.length && 'IntersectionObserver' in window) {
    const set = (id) => tocLinks.forEach((a) => {
      const on = a.getAttribute('href') === '#' + id;
      a.classList.toggle('act', on);
      if (on) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current');
    });
    const so = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) set(e.target.id); }),
      { rootMargin: '-35% 0px -60% 0px' });
    tocLinks.forEach((a) => { const s = document.querySelector(a.getAttribute('href')); if (s) so.observe(s); });
  }
})();

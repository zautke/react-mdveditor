/**
 * Script text injected into the sandboxed preview iframes (srcdoc). A srcdoc document
 * resolves `#fragment` links against the parent's URL, so a click on one loaded the
 * whole app inside the preview: the preview went blank and the console filled with
 * CORS errors. In-page links scroll to their target instead.
 */
export const IN_PAGE_ANCHOR_SCRIPT = `
    document.addEventListener('click', (event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
      if (!link) return;
      event.preventDefault();
      const name = decodeURIComponent(link.getAttribute('href').slice(1));
      const target = name ? (document.getElementById(name) || document.getElementsByName(name)[0]) : document.body;
      if (target) target.scrollIntoView({ behavior: 'smooth' });
    });
`
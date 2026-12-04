/* Small page behaviours for the landing pages. No network calls, tracking or storage. */
(() => {
  'use strict';
  // Campaign labels follow the visitor to our other pages in the page address only (nothing is stored),
  // so a request or order sent after a detour still names the campaign that brought the visitor.
  const campaignQuery = new URLSearchParams(location.search);
  const campaign = ['utm_source', 'utm_medium', 'utm_campaign'].filter((k) => /^[a-z0-9_. -]{1,100}$/i.test(campaignQuery.get(k) || ''));
  const withCampaign = (href) => {
    const u = new URL(href, location.origin);
    campaign.forEach((k) => { if (!u.searchParams.has(k)) u.searchParams.set(k, campaignQuery.get(k)); });
    return u.pathname + u.search + u.hash;
  };
  if (campaign.length) document.querySelectorAll('a[href^="/"]:not([href^="//"]):not([download])').forEach((a) => {
    if (/\.[a-z0-9]{2,5}$/i.test(new URL(a.getAttribute('href'), location.origin).pathname)) return; // files, not pages
    a.setAttribute('href', withCampaign(a.getAttribute('href')));
  });
  // The addresses shown in our ads (jebnengineering.com/pool-plans/...) are labels, not pages, so the host
  // serves the not-found page for them. Someone who types one goes on to the page that ad leads to, labels kept.
  const displayPaths = document.querySelector('[data-display-paths]');
  const shownPath = location.pathname.match(/^\/pool-plans\/([a-z0-9-]+)\/?$/);
  if (displayPaths && shownPath) {
    let paths = {};
    try { paths = JSON.parse(displayPaths.dataset.displayPaths || '{}'); } catch (e) { paths = {}; }
    const to = Object.prototype.hasOwnProperty.call(paths, shownPath[1]) ? paths[shownPath[1]] : '';
    if (/^\/[a-z0-9/-]*\/$/.test(to)) location.replace(to + location.search);
  }
  const form = document.querySelector('[data-search-enquiry]');
  if (form) {
    // Files chosen on the order page: { file, kind, type }. Filled only when uploads are switched on.
    const picked = [];
    // Order page answers (fields marked data-detail) go into the message as "Label: answer" lines,
    // so the receiving script needs no new fields for them.
    const lines = () => {
      const out = Array.from(form.querySelectorAll('[data-detail]'))
        .map((el) => [el.dataset.detail, el.value.replace(/\s+/g, ' ').trim()])
        .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`);
      if (picked.length) out.push('Files attached: ' + picked.map((item) => `${item.file.name.replace(/[\u0000-\u001f\u007f]/g, ' ')} (${item.kind === 'survey' ? 'survey' : 'other'})`).join(', '));
      return out;
    };
    // Keep optional notes useful to the existing receipt-based enquiry receiver.
    const sync = () => {
      const notes = form.elements.project_notes.value.trim();
      form.elements.message.value = form.dataset.messageLead
        ? [form.dataset.messageLead, ...lines(), `Project details: ${notes || 'None given.'}`].join('\n')
        : `${form.dataset.searchEnquiry} quote request.\nProject details: ${notes || 'Please help me confirm the drawing scope.'}`;
    };
    form.addEventListener('input', sync, true);
    form.addEventListener('change', sync, true);
    // Email: one tap adds a common ending to what the visitor typed before the @.
    const emailEnds = form.querySelector('[data-email-ends]');
    if (emailEnds && form.elements.email) {
      emailEnds.hidden = false;
      emailEnds.addEventListener('click', (event) => {
        const button = event.target.closest('[data-email-end]');
        if (!button) return;
        const box = form.elements.email;
        // Only an unfinished address is completed: text with no spaces before the @, and after it nothing yet
        // or the start of this ending ("pat@out" + @outlook.com). A name, or a domain already typed, stays as it is.
        const [local, ...rest] = box.value.trim().split('@');
        const typedEnd = rest.length ? '@' + rest.join('@') : '';
        if (local && !/\s/.test(local) && button.dataset.emailEnd.toLowerCase().startsWith(typedEnd.toLowerCase())) {
          box.value = local + button.dataset.emailEnd;
          box.dispatchEvent(new Event('input', { bubbles: true }));
        }
        box.focus();
      });
    }
    // Order tabs: one panel at a time; arrow keys move between tabs.
    const tabs = Array.from(form.querySelectorAll('[role="tab"]'));
    const show = (tab, focus) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => show(t, true));   // focus goes to the chosen tab, so the arrow keys work after a click too
      t.addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        const to = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : step ? (i + step + tabs.length) % tabs.length : -1;
        if (to >= 0) { event.preventDefault(); show(tabs[to], true); }
      });
    });
    form.addEventListener('click', (event) => {
      const next = event.target.closest('[data-tab-next]');
      const tab = next && document.getElementById(next.dataset.tabNext);
      if (tab) show(tab, true);
    });
    // A mouse press (or tap) on an email ending, a tab or a Next button leaves the focus where it is until the click.
    // Leaving a box can show a note under it (an email error, a state's permit link) that moves these buttons down
    // while the button is still held, and the press is lost. Their click handlers move the focus themselves.
    const keepFocus = '[data-email-end], [role="tab"], [data-tab-next]';
    form.addEventListener('mousedown', (event) => {
      if (event.target.closest && event.target.closest(keepFocus)) event.preventDefault();
    });
    const brand = form.querySelector('#order-brand');
    const brandOther = form.querySelector('[data-brand-other]');
    const brandSync = () => {
      if (!brand || !brandOther) return;
      brandOther.hidden = brand.value !== 'Other';
      if (brandOther.hidden) brandOther.querySelector('input').value = '';
    };
    if (brand) brand.addEventListener('change', () => { brandSync(); sync(); });
    // File attachments. Checked here first; the receiving script checks them again.
    const MAX_TOTAL = 10 * 1024 * 1024;
    const MAX_FILES = 6;
    const errorBox = form.querySelector('[data-upload-error]');
    const say = (text) => { if (errorBox) { errorBox.textContent = text; errorBox.hidden = !text; } };
    const fileType = (file) => {
      const n = file.name.toLowerCase();
      if (file.type === 'application/pdf' || /\.pdf$/.test(n)) return 'application/pdf';
      if (file.type === 'image/jpeg' || /\.jpe?g$/.test(n)) return 'image/jpeg';
      if (file.type === 'image/png' || /\.png$/.test(n)) return 'image/png';
      return '';
    };
    const mb = (n) => (n < 1048576 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
    const render = () => {
      form.querySelectorAll('[data-upload-list]').forEach((list) => {
        list.textContent = '';
        picked.filter((item) => item.kind === list.dataset.uploadList).forEach((item) => {
          const li = document.createElement('li');
          const name = document.createElement('span');
          name.textContent = `${item.file.name} · ${mb(item.file.size)}`;
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.textContent = 'Remove';
          remove.setAttribute('aria-label', `Remove ${item.file.name}`);
          remove.addEventListener('click', () => { picked.splice(picked.indexOf(item), 1); say(''); render(); sync(); });
          li.append(name, ' ', remove);
          list.append(li);
        });
      });
    };
    const add = (input) => {
      const problems = [];
      Array.from(input.files || []).forEach((file) => {
        const type = fileType(file);
        const total = picked.reduce((sum, item) => sum + item.file.size, 0);
        if (!type) problems.push(`${file.name}: please use PDF, JPG or PNG.`);
        else if (!file.size) problems.push(`${file.name}: this file is empty.`);
        else if (picked.length >= MAX_FILES) problems.push(`${file.name}: up to ${MAX_FILES} files can be attached.`);
        else if (total + file.size > MAX_TOTAL) problems.push(`${file.name}: attachments are limited to 10 MB in all. Email larger files after you order.`);
        else picked.push({ file, kind: input.dataset.upload, type });
      });
      input.value = '';
      say(problems.join(' '));
      render();
      sync();
    };
    // The settings (site-config.js) load after this script; uploads start once they are there.
    let uploadsOn = false;
    const startUploads = () => {
      if (uploadsOn || (window.JEBN_CONFIG || {}).fileUploads !== true) return; // the receiving script does not take files yet
      uploadsOn = true;
      form.querySelectorAll('[data-upload-box]').forEach((box) => { box.hidden = false; });
      form.querySelectorAll('[data-upload-off]').forEach((note) => { note.hidden = true; });
      form.querySelectorAll('input[data-upload]').forEach((input) => input.addEventListener('change', () => add(input)));
      form.jebnUploads = () => picked.map((item) => ({ file: item.file, kind: item.kind, type: item.type }));
    };
    if (form.querySelector('[data-upload-box]')) {
      if (window.JEBN_CONFIG) startUploads();
      else document.addEventListener('DOMContentLoaded', startUploads, { once: true });
    }
    form.addEventListener('reset', () => {
      picked.length = 0;
      say('');
      render();
      if (tabs[0]) show(tabs[0], false);
      queueMicrotask(brandSync);
    });
    // The enquiry receiver refuses control characters (and tabs in one-line fields); send spaces instead.
    const clean = () => {
      form.querySelectorAll('input[type="text"]').forEach((el) => { const v = el.value.replace(/[\u0000-\u001f\u007f]/g, ' '); if (v !== el.value) el.value = v; });
      const notes = form.elements.project_notes;
      const v = notes.value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ');
      if (v !== notes.value) notes.value = v;
    };
    form.addEventListener('submit', clean, true);
    form.addEventListener('submit', sync, true);
    form.addEventListener('reset', () => queueMicrotask(sync));
    sync();
    // Order page: Enter in a one-line field moves to the next field instead of placing the order early.
    if (form.dataset.messageLead) {
      form.addEventListener('keydown', (event) => {
        const el = event.target;
        if (event.key !== 'Enter' || event.isComposing || !(el instanceof HTMLInputElement)) return;
        const order = Array.from(form.querySelectorAll('input:not([type=hidden]):not([tabindex="-1"]), select, textarea, button[type=submit]'))
          .filter((x) => !x.disabled && x.getClientRects().length);
        const next = order[order.indexOf(el) + 1];
        if (next) { event.preventDefault(); next.focus(); }
      });
    }
    // A likely typo in a common email domain: offer the fix; the visitor decides.
    // The hint stays in the page as an empty live region (so screen readers announce it when it fills),
    // the email box points to it, and the order is held once while a fix is on offer, so the confirmation,
    // the VOID set and the final files do not go to a mistyped address.
    if (form.elements.email) {
      const fixes = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gmail.cm': 'gmail.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com', 'yahoo.con': 'yahoo.com', 'hotmial.com': 'hotmail.com', 'hotmail.con': 'hotmail.com', 'outlok.com': 'outlook.com', 'outlook.con': 'outlook.com', 'iclod.com': 'icloud.com', 'icloud.con': 'icloud.com', 'aol.con': 'aol.com', 'comcast.ner': 'comcast.net' };
      const box = form.elements.email;
      const hint = document.createElement('p');
      hint.className = 'field-hint email-fix';
      hint.id = `${box.id || 'email'}-fix`;
      hint.setAttribute('aria-live', 'polite');
      box.after(hint);
      const status = form.querySelector('[data-form-status]');
      let held = '';
      let heldAt = 0;            // when the order was held: the second half of a double-click is not a decision
      let statusBefore = null;   // the status line's own text while it shows the email question
      const suggestion = () => {
        const [local, domain = ''] = box.value.trim().split('@');
        const fix = fixes[domain.toLowerCase()];
        return fix && local ? `${local}@${fix}` : '';
      };
      const check = () => {
        const better = suggestion();
        const ids = (box.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== hint.id);
        if (better) ids.push(hint.id);
        box.setAttribute('aria-describedby', ids.join(' '));
        if (!better && status && statusBefore !== null) { status.textContent = statusBefore; statusBefore = null; }
        if ((hint.dataset.shown || '') === better) return;   // same text: not announced again
        hint.dataset.shown = better;
        hint.textContent = '';
        if (!better) return;
        const use = document.createElement('button');
        use.type = 'button';
        use.textContent = better;
        use.addEventListener('click', () => { box.value = better; box.dispatchEvent(new Event('input', { bubbles: true })); check(); box.focus(); });
        hint.append('Did you mean ', use, '?');
      };
      // A press on a button in this form (the order button, for one) takes the focus from the email box.
      // A hint shown at that moment pushes the button down, away from the pointer, and the press is lost;
      // the order button shows the hint itself when it holds the order. An email ending, a tab or a Next button
      // keeps the focus in the box during the press (keepFocus above), so leaving the box later is checked as usual.
      let pressing = false;
      form.addEventListener('pointerdown', (event) => { pressing = Boolean(event.target.closest && event.target.closest('button') && !event.target.closest(keepFocus)); }, true);
      box.addEventListener('focus', () => { pressing = false; });
      box.addEventListener('blur', () => { if (pressing) { pressing = false; return; } check(); });
      box.addEventListener('input', () => { if (hint.dataset.shown) check(); });
      form.addEventListener('submit', (event) => {
        check();
        const typed = box.value.trim();
        if (!hint.dataset.shown) return;                     // nothing on offer
        if (held === typed && Date.now() - heldAt > 1000) return;   // a second, separate press keeps the address as typed
        if (held !== typed) { held = typed; heldAt = Date.now(); }
        event.preventDefault();
        event.stopImmediatePropagation();                   // the order is not sent this time
        const label = (form.querySelector('[type="submit"]')?.textContent || 'the button').trim();
        if (status) { if (statusBefore === null) statusBefore = status.textContent; status.textContent = `Check your email address: did you mean ${hint.dataset.shown}? Tap it to use it, or press ${label} again to keep ${typed}.`; }
        hint.querySelector('button').focus();
      }, true);
      form.addEventListener('reset', () => { held = ''; queueMicrotask(check); });   // values clear after the reset event
    }
    // Order page: once the location names a state, link that state's permit notes (where a seal is needed) so the visitor can check before paying.
    const loc = form.elements.location;
    const stateHint = form.querySelector('[data-state-notes]');
    if (loc && stateHint && loc.dataset.statePages) {
      const pages = JSON.parse(loc.dataset.statePages);   // { "FL": ["Florida", "/states/florida/#stamp", true], "SC": ["South Carolina", "/states/south-carolina/#local", false], ... }
      const findState = (raw) => {
        const text = raw.replace(/\b([A-Za-z])\.\s?([A-Za-z])\./g, '$1$2')                                      // "N.C." -> "NC"
          .replace(/(?:^|[\s,]+)(?:USA?|United States(?: of America)?)\.?\s*$/i, '');                       // "Miami, FL, USA" -> "Miami, FL"
        if (/(?:^|[\s,])(?:DC|District of Columbia)\s*$/i.test(text)) return '';                             // Washington, DC is not Washington State
        // A two-letter code at the end counts after a comma or in capitals ("Ocala, fl", "Phoenix AZ 85004"),
        // not "Hillsborough Co" (county) or a word such as "in".
        const tail = text.match(/(,\s*|\s)([A-Za-z]{2})\.?(?:\s+\d{5}(?:-\d{4})?)?\s*$/);
        if (tail && (tail[1].includes(',') || tail[2] === tail[2].toUpperCase()) && pages[tail[2].toUpperCase()]) return tail[2].toUpperCase();
        const low = text.toLowerCase();
        let best = null;
        for (const [abbr, [name]] of Object.entries(pages)) {
          if (!name) continue;
          const n = name.toLowerCase(), i = low.lastIndexOf(n), end = i + n.length;
          if (i < 0 || /[a-z]/.test(low[i - 1] || '') || /[a-z]/.test(low[end] || '')) continue;
          if (!best || end > best.end || (end === best.end && n.length > best.len)) best = { abbr, end, len: n.length };
        }
        return best ? best.abbr : '';
      };
      const showStateNotes = () => {
        const page = pages[findState(loc.value)];
        stateHint.textContent = '';
        stateHint.hidden = !(page && page[1]);
        if (stateHint.hidden) return;
        const [name, href, sealAnswer] = page;
        const a = document.createElement('a');
        a.href = href; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = sealAnswer ? `${name}: where a seal is needed` : `${name} permit notes by city`;
        stateHint.append('Before you pay, check what your permit office asks for, including any seal: ', a, ' (opens in a new tab; your order stays here).');
      };
      let pause = 0;   // update when typing pauses, so half-typed text ("Riverview, Hi") does not flash another state's link
      loc.addEventListener('input', () => { clearTimeout(pause); pause = setTimeout(showStateNotes, 600); });
      loc.addEventListener('change', () => { clearTimeout(pause); showStateNotes(); });
      form.addEventListener('reset', () => queueMicrotask(showStateNotes));
      showStateNotes();
    }
    // The shared form script writes its own button and status wording. Keep the US wording.
    // An order page (data-received-text) says the order is placed and payment comes next, not that a quote request arrived.
    const words = [...(form.dataset.receivedText ? [['Thank you. Your enquiry has been received. Your reference and next steps are below.', form.dataset.receivedText], ['Thank you. Your enquiry has been received. We’ll reply by email.', form.dataset.receivedText]] : []), ['Send enquiry', form.dataset.submitLabel || 'Get my quote'], ['Enquiry submitted', form.dataset.sentLabel || 'Quote request sent'], ['enquiries', 'requests'], ['Enquiries', 'Requests'], ['enquiry', 'request'], ['Enquiry', 'Request']];
    const relabel = () => {
      form.querySelectorAll('button, [data-form-status]').forEach((el) => {
        let text = el.textContent;
        for (const [from, to] of words) text = text.split(from).join(to);
        if (text !== el.textContent) el.textContent = text;
      });
    };
    new MutationObserver(relabel).observe(form, { childList: true, subtree: true, characterData: true });
    document.addEventListener('DOMContentLoaded', relabel);
    relabel();
    // Order page: when the order cannot be sent online, the way to order by email sits right under the message
    // (the email link under the button is a screen and a half further down) and says how payment then works.
    if (form.dataset.receivedText) {
      const status = form.querySelector('[data-form-status]');
      const draft = form.querySelector('[data-email-draft]');
      if (status && draft) {
        const backup = document.createElement('p');
        backup.className = 'order-backup';
        backup.hidden = true;
        const link = document.createElement('a');
        link.textContent = 'Email this order to us instead →';
        link.addEventListener('click', () => { link.href = draft.href; });
        backup.append(link, ' The email carries what you typed. We reply with your order reference and the link to pay the $299 advance.');
        status.after(backup);
        const update = () => {
          backup.hidden = status.dataset.state !== 'error';
          if (!backup.hidden) link.href = draft.href;
        };
        new MutationObserver(update).observe(status, { attributes: true, attributeFilter: ['data-state'] });
        update();
      }
    }
  }
  // State picker: go to the chosen state page.
  const jump = document.querySelector('[data-state-jump]');
  if (jump) jump.addEventListener('change', () => { if (jump.value) window.location.href = withCampaign(jump.value); });
  // Lists that are folded on phones are open on wide screens.
  if (window.matchMedia('(min-width: 761px)').matches) {
    document.querySelectorAll('details[data-open-wide]').forEach((d) => { d.open = true; });
    document.documentElement.classList.add('wide-open');
  }
  // A link to a folded block opens it first.
  const openTarget = (hash) => {
    if (!hash || hash.length < 2) return;
    let target = null;
    try { target = document.getElementById(decodeURIComponent(hash.slice(1))); } catch (e) { return; }
    const fold = target && target.closest('details');
    if (fold && !fold.open) fold.open = true;
  };
  document.addEventListener('click', (event) => {
    const link = event.target.closest && event.target.closest('a[href^="#"]');
    if (!link) return;
    const hash = link.getAttribute('href');
    openTarget(hash);
    // After an order the address ends in #order-REF (assets/site.js), so a reload still shows the payment step.
    // An in-page link then scrolls to its target without replacing that ending.
    if (event.defaultPrevented || hash.length < 2 || !/^#order-[A-Z0-9]{8}$/.test(window.location.hash)) return;
    let target = null;
    try { target = document.getElementById(decodeURIComponent(hash.slice(1))); } catch (e) { return; }
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ block: 'start' });   // same jump as the browser's own: the page's CSS sets the scroll behaviour
    if (target.hasAttribute('tabindex')) target.focus({ preventScroll: true });
  });
  window.addEventListener('hashchange', () => openTarget(window.location.hash));
  openTarget(window.location.hash);
  // Phone quote bar: show it only while the quote form is off screen.
  const bar = document.querySelector('[data-sticky-cta]');
  const panel = document.getElementById('contact');
  const consent = document.getElementById('privacy-choices');
  if (bar && consent && 'ResizeObserver' in window) {
    new ResizeObserver(() => document.documentElement.style.setProperty('--consent-h', consent.offsetHeight + 'px')).observe(consent);
  }
  if (bar && panel && 'IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      bar.hidden = entries[0].isIntersecting || Boolean(panel.querySelector('[data-next-steps]:not([hidden])'));
    }, { rootMargin: '0px 0px -10% 0px' }).observe(panel);
  }
})();

// Standalone visitor view. It only renders the five supplied examples.
(() => {
  'use strict';

  function element(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  // Small original line drawings, rendered locally and independent of the catalog.
  const drawings = {
    library: '<path d="M15 91h142M25 91V22h22v69m-22-58h22M25 78h22m6 13V11h19v80m-19-66h19M53 31h19M56 80h13m10 11V35h17v56"/><path class="wash" d="m99 26 20-7 24 64-20 7z"/><path d="m104 39 20-7m-4 44 18-7"/>',
    cosmic: '<circle cx="85" cy="51" r="32" class="wash"/><ellipse cx="85" cy="51" rx="73" ry="12" transform="rotate(-23 85 51)"/><path d="M27 11v18m-9-9h18M132 65v24m-12-12h24M110 9v8m-4-4h8"/><circle cx="62" cy="70" r="3"/>',
    screen: '<rect x="19" y="13" width="133" height="76" rx="7"/><path d="M37 13v76m97-76v76M20 29h17M20 44h17M20 59h17M20 74h17m97-45h18m-18 15h18m-18 15h18m-18 15h18"/><path class="wash" d="M74 31v40l32-20z"/>',
    steam: '<path class="wash" d="M54 20h62c18 0 23 23 31 52 5 21-9 28-24 15l-17-17H64L47 87C32 100 18 93 23 72 31 43 36 20 54 20Z"/><path d="M54 35v22M43 46h22m15 11h10"/><circle cx="115" cy="39" r="4"/><circle cx="126" cy="50" r="4"/>',
    studio: '<circle cx="78" cy="51" r="43"/><circle cx="78" cy="51" r="35"/><circle cx="78" cy="51" r="18" class="wash"/><circle cx="78" cy="51" r="3"/><path d="M142 27v31l-20 25m-2-7-6 8 8 6 6-8z"/><circle cx="142" cy="21" r="6"/>',
    'studio-guitar': '<path class="wash" d="M69 39C52 32 49 43 37 43 6 44 12 71 28 86S69 95 72 78c2-13 22-12 22-27l-5-10-12-4z"/><circle cx="61" cy="61" r="10"/><path d="m37 65 13 17m0-11 71-48m-68 52 71-48m-6-9 23-11 7 9-19 17zM98 34l6 8m-18 0 6 8m38-39-3-5m15 19 3 5"/>',
    'studio-hifi': '<rect x="22" y="8" width="61" height="87" rx="5"/><circle cx="52" cy="29" r="9"/><circle cx="52" cy="66" r="21" class="wash"/><circle cx="52" cy="66" r="7"/><path d="M99 42v18m10-31v44m10-59v74m10-53v32m10-40v48m10-34v20"/>',
    sport: '<rect x="12" y="10" width="146" height="82" rx="41"/><rect x="21" y="19" width="128" height="64" rx="32"/><rect x="30" y="28" width="110" height="46" rx="23"/><rect x="39" y="37" width="92" height="28" rx="14" class="wash"/><path d="M59 10v27m54 28v27M81 51h12m-6-6 6 6-6 6"/>',
    training: '<path d="M11 47h9v9h-9zm41 0h66v9H52zm98 0h9v9h-9z"/><rect x="20" y="25" width="12" height="53" rx="3"/><rect x="138" y="25" width="12" height="53" rx="3"/><rect class="wash" x="33" y="14" width="19" height="75" rx="4"/><rect class="wash" x="118" y="14" width="19" height="75" rx="4"/>',
    arsenal: '<rect x="16" y="9" width="138" height="85" rx="4"/><circle cx="85" cy="51.5" r="18" class="wash"/><path d="M85 9v85M16 27h27v49H16m138 0h-27V27h27M16 39h12v25H16m138 0h-12V39h12"/>',
    market: '<path d="M15 90h140M29 74V46m27 14V24m28 53V42m28 16V18m28 32V9"/><path class="wash" d="M22 55h14v12H22zM49 33h14v19H49zM77 49h14v21H77zM105 26h14v23h-14zm28-9h14v24h-14z"/>',
    family: '<path d="M17 84h136m-126 0-5 10m121-10 5 10"/><rect x="33" y="12" width="104" height="72" rx="3"/><circle cx="103" cy="34" r="10" class="wash"/><path class="wash" d="m33 67 34-33 26 29 16-12 28 21v12H33z"/>',
    study: '<rect class="wash" x="31" y="9" width="81" height="86" rx="5"/><path d="M44 9v86M23 26h15M23 43h15M23 60h15M23 77h15m18-49h40M56 42h30M56 56h36M56 70h22m46 3 10-62 13 2-10 62-9 15zM124 73l13 2m-6-51 13 2"/>'
  };

  window.renderDashboardPreview = function renderDashboardPreview(config) {
    const {id, title, category, description, home, privateUrl, theme, kicker, rows} = config;
    const root = document.getElementById('preview');
    root.dataset.theme = theme;
    root.dataset.board = id;
    const nav = element('nav');
    const back = element('a', 'back', '← 看板导航');
    back.href = home;
    nav.append(back, element('span', 'mode', '访客预览 · 5 项'));

    const header = element('header');
    const art = element('div', 'art');
    art.setAttribute('aria-hidden', 'true');
    const drawing = [id, theme, 'study'].find(key => Object.hasOwn(drawings, key));
    art.innerHTML = '<svg viewBox="0 0 170 104" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + drawings[drawing] + '</svg>';
    header.append(art, element('p', 'category', category), element('h1', '', title),
      element('p', 'description', description));

    const actions = element('div', 'actions');
    const login = element('button', '', 'Google 登录查看全部');
    login.type = 'button';
    login.id = 'preview-login';
    actions.append(login);
    if (privateUrl) {
      const link = element('a', '', '私有版 · 使用 ChatGPT 登录 ↗');
      link.id = 'preview-private';
      if (id === 'maoku') link.textContent = 'ChatGPT 登录查看完整手账 ↗';
      link.href = privateUrl;
      link.rel = 'noreferrer';
      link.referrerPolicy = 'no-referrer';
      actions.append(link);
    }
    const status = element('p');
    status.id = 'preview-status';
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    header.append(actions, status);

    const samples = element('section');
    const head = element('div', 'list-head');
    head.append(element('h2', '', kicker), element('span', '', '只读样例'));
    const list = element('ol');
    rows.slice(0, 5).forEach(([name, detail, tag], i) => {
      const row = element('li');
      const index = element('span', 'number', '0' + (i + 1));
      index.setAttribute('aria-hidden', 'true');
      const copy = element('div', 'copy');
      copy.append(element('h3', '', name), element('p', '', detail));
      row.append(index, copy);
      if (tag) row.append(element('span', 'tag', tag));
      list.append(row);
    });
    samples.append(head, list);
    root.replaceChildren(nav, header, samples);
    return {login, status};
  };
})();

(() => {
  'use strict';
  const sync = window.GaryNotionSync;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const stamp = () => new Date(Date.now() + 8*3600000).toISOString().slice(0,16).replace('T',' ');

  const KIND_CONFIG = {
    books: {
      singleField: false,
      divider: '',
      placeholder: '读到哪一句，你停了一下？',
      commentLabel: '一句话简评',
    },
    steam: {
      singleField: true,
      divider: '【游玩感受】',
      placeholder: '这一局，哪个瞬间让你记住了它？',
      commentLabel: '评论',
    },
    series: {
      singleField: true,
      divider: '【观剧感受】',
      placeholder: '这一集或这一段，哪个瞬间最打动你？',
      commentLabel: '一句话短评',
    },
    music: {
      singleField: false,
      divider: '',
      placeholder: '哪一段编曲、现场或音色打动了你？',
      commentLabel: '喜好理由',
    },
  };

  function unpack(rec, cfg) {
    let comment = rec.reason ?? rec.note ?? '';
    let history = rec.review || '';
    if (cfg.singleField) {
      const escaped = cfg.divider.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?:^|\\n)${escaped}(?:\\n|$)`);
      const at = comment.search(re);
      history = at < 0 ? '' : comment.slice(at).trim().slice(cfg.divider.length).trim();
      if (at >= 0) comment = comment.slice(0, at).trim();
    }
    return { comment, history };
  }

  function patchFor(rec, cfg, comment, note, rating, time) {
    const old = unpack(rec, cfg);
    const patch = {};
    if (cfg.singleField && comment.includes(cfg.divider)) {
      throw Error(`请从评论中移除保留的 ${cfg.divider} 分隔行。`);
    }
    const history = [old.history, note && '〔'+time+'〕\n'+note].filter(Boolean).join('\n\n');
    if (cfg.singleField && (note || comment !== old.comment)) {
      patch.reason = [comment, history && cfg.divider+'\n'+history].filter(Boolean).join('\n\n');
    } else if (!cfg.singleField) {
      if (comment !== old.comment) patch.reason = comment;
      if (note) patch.review = history;
    }
    if ((patch.reason||'').length > 4000 || (patch.review||'').length > 12000) {
      throw Error(cfg.singleField ? '评论和历史感受合计超过 4000 字，请缩短本次内容。' : '评论上限 4000 字，感受合计上限 12000 字。');
    }
    if (rating !== (rec.rating ?? null)) patch.rating = rating;
    return patch;
  }

  function mount(kind, items) {
    const cfg = KIND_CONFIG[kind] || KIND_CONFIG.books;
    const dialog = document.createElement('dialog');
    dialog.className = 'gj-panel';
    dialog.setAttribute('aria-label', '我的随手记');
    document.body.append(dialog);
    const root = document.getElementById('gj-bar');
    const modes = ['我的感想', '待评价', '最近记录'];
    if (root) {
      root.innerHTML = modes.map((t, i) => '<button type="button" data-jmode="'+i+'">'+t+'</button>').join('');
    }
    const $ = s => dialog.querySelector(s);
    let busy = false, mode = -1, query = '';
    const message = s => { const out = $('output'); if (out) out.textContent = s; };
    const frame = (title, body) => {
      dialog.innerHTML = '<header><strong>'+esc(title)+'</strong><button type="button" data-exit>关闭</button></header>'+body+'<output role="status"></output>';
      dialog.scrollTop = 0;
      if (!dialog.open) dialog.showModal();
    };
    const rows = () => items().map(item => {
      const { comment, history } = unpack(item.rec || {}, cfg);
      const dates = [...history.matchAll(/〔(\d{4}-\d\d-\d\d \d\d:\d\d)〕/g)];
      const date = dates.at(-1)?.[1];
      return {
        ...item,
        comment,
        history,
        date,
        time: Date.parse(date ? date.replace(' ', 'T')+'+08:00' : item.rec?.updated) || 0,
      };
    });

    function list() {
      frame(modes[mode], '<input type="search" aria-label="搜索随手记" placeholder="搜索作品、评论或感受"><section></section>');
      const input = $('input');
      input.value = query;
      function filter() {
        query = input.value;
        const found = rows().filter(r => (mode === 1 ? r.done && !r.history && !r.comment : r.history || r.comment)
          && [r.title, r.comment, r.history].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
        if (mode === 2) found.sort((a, b) => b.time - a.time);
        $('section').innerHTML = found.map(r => '<button class="gj-row" data-note="'+esc(r.id)+'"><b>'+esc(r.title)+'</b><small>'+
          esc(r.date || (mode === 1 ? '补一条评论' : (r.rec?.updated || '').slice(0, 10)))+'</small><span>'+
          esc([r.comment, r.history.slice(-160)].filter(Boolean).join('\n'))+'</span></button>').join('') || '<p>暂无符合条件的作品</p>';
        message('共 '+found.length+' 项'+(mode === 2 ? ' · 按最近感受排序，旧记录使用作品更新时间' : ''));
      }
      input.oninput = filter;
      filter();
    }

    function edit(id) {
      const item = rows().find(x => x.id === id);
      if (!item) return;
      const { rec, comment, history, title } = item;
      frame(title, `<form>
        <label>个人评分 · 10 分制<input type="number" name="score" min="0" max="10" step="0.01" placeholder="暂不评分" value="${esc(rec.rating ?? '')}"></label>
        <label>${esc(cfg.commentLabel)}<textarea name="comment" rows="2" placeholder="一句话评价这部作品">${esc(comment)}</textarea></label>
        <label>追加感受<textarea name="note" rows="4" placeholder="${esc(cfg.placeholder)}"></textarea></label>
        <small>保存时自动标注北京时间，保留此前的感受。</small>
        <footer>${mode >= 0 ? '<button type="button" data-back>返回列表</button>' : ''}<button class="gj-save">保存并同步</button></footer>
        ${history ? '<details open><summary>之前的感受</summary><p>'+esc(history)+'</p></details>' : ''}
      </form>`);
      const form = $('form'), f = form.elements;
      f.note.focus({ preventScroll: true });
      form.onsubmit = async e => {
        e.preventDefault();
        if (busy) return;
        busy = true;
        const buttons = dialog.querySelectorAll('button,textarea,input');
        buttons.forEach(b => b.disabled = true);
        try {
          const score = f.score.value === '' ? null : Number(f.score.value);
          const note = f.note.value.trim(), commentNow = f.comment.value.trim();
          const patch = patchFor(rec, cfg, commentNow, note, score, stamp());
          if (!Object.keys(patch).length) return message('还没有改动。');
          message('正在核对 Notion 最新记录…');
          const live = await sync.freshJournal({ id, pageId: item.pageId || rec.pageId || '' });
          const lookup = data => data.records?.[id]
            || Object.values(data.records || {}).find(x => item.pageId && x.pageId === item.pageId)
            || data.extraBooks?.find(b => b.id === id || (item.pageId && b.notionId === item.pageId))?.initialRecord
            || data.extraTracks?.find(b => b.id === id || (item.pageId && b.notionId === item.pageId))?.initialRecord;
          const current = lookup(live);
          if (!current) throw Error('未匹配到 Notion 条目，请先同步作品。');
          for (const key of Object.keys(patch)) {
            if ((current[key] ?? '') !== (rec[key] ?? '')) {
              await sync.pullLive({ fresh: true });
              throw Error('另一端已更新。请复制草稿，再重新打开随手记。');
            }
          }
          message('正在写入 Notion…');
          await sync.writeJournal({ id, pageId: current.pageId, patch });
          Object.assign(rec, patch);
          f.note.value = '';
          const refreshed = await sync.pullLive({ fresh: true });
          if (!refreshed || Object.keys(patch).some(k => (lookup(refreshed)?.[k] ?? '') !== (patch[k] ?? ''))) {
            form.hidden = true;
            return message('Notion 已接收，请稍后刷新看板。');
          }
          edit(id);
          message('已保存到 Notion');
        } catch (err) {
          message(err.message || '保存失败，草稿仍在。');
        } finally {
          busy = false;
          buttons.forEach(b => b.disabled = false);
        }
      };
    }

    dialog.oncancel = e => { if (busy) e.preventDefault(); };
    document.addEventListener('click', async e => {
      const button = e.target.closest('[data-note],[data-jmode],.gj-panel [data-exit],.gj-panel [data-back]');
      if (!button || busy) return;
      if (button.hasAttribute('data-exit')) return dialog.close();
      if (button.hasAttribute('data-back')) return list();
      if (!dialog.contains(button)) { mode = -1; query = ''; }
      if (!sync.isSignedIn()) {
        frame('私人随手记', '<p>登录后即可查看和填写，内容仅通过登录后的 Notion 接口同步，不公开展示。</p><button class="gj-save" data-login>使用 Google 登录</button>');
        $('[data-login]').onclick = async () => { dialog.close(); await sync.signIn(); };
        return;
      }
      if (!sync.journalReady()) {
        frame('私人随手记', '<p>正在读取 Notion…</p>');
        if (!await sync.pullLive({ fresh: true })) return message('请等待同步完成后重试。');
        if (!dialog.open) return;
      }
      if (button.dataset.jmode !== undefined) { mode = Number(button.dataset.jmode); list(); }
      else edit(button.dataset.note);
    });
  }
  window.GaryJournal = { mount };
})();

// The homepage and every Pages entry use the same Google session. Personal
// data is always authorized again by the server on each authenticated request.
(() => {
  'use strict';
  const raw = document.getElementById('preview-config');
  const board = raw && JSON.parse(raw.textContent);
  const {login, status} = board ? window.renderDashboardPreview(board) : {
    login: document.getElementById('home-login'), status: document.getElementById('home-status')
  };
  const client = window.GaryNotionSync;
  const journal = board?.id === 'maoku';
  const label = journal ? '用 Google 登录导出旧版记录' : board ? 'Google 登录查看全部' : 'Google 登录';
  let opening = false, mounted = false, action = 'login', generation = 0;
  function show(message, button, nextAction) {
    status.textContent = message;
    login.textContent = button || label;
    login.disabled = nextAction === 'wait';
    action = nextAction;
  }
  const retry = () => show('暂时无法验证账号，请检查网络后重试。','重新连接','reload');
  const lock = () => {
    document.documentElement.style.visibility = 'hidden';
    location.reload();
  };

  // Day-one records live on the old origin. Never send them across an
  // origin boundary. Offer a local backup only to the verified owner.
  function openJournal() {
    let old;
    try { old = JSON.parse(localStorage.getItem('maoku-board-local-v1')); } catch {
      show('此浏览器的旧记录暂时无法读取。可直接打开私有手账。','重试','reload');
      return;
    }
    const keys=['played','starred','notes'];
    if (keys.some(k => Object.keys(old?.[k] || {}).length)) {
      show('本机有旧记录。下载后可在私有手账的「本机记录」里导入合并。','导出旧版星标和随记','backup');
    } else {
      const url=new URL(board.privateUrl);
      if (['#ideas','#stories','#gallery'].includes(location.hash)) url.hash=location.hash;
      location.replace(url.href);
    }
  }
  function exportJournal() {
    if (!client.isSignedIn()) return;
    try {
      const {played,starred,notes}=JSON.parse(localStorage.getItem('maoku-board-local-v1'));
      const blob=new Blob([JSON.stringify({played,starred,notes})],{type:'application/json'});
      const link=document.createElement('a');
      link.download='maoku-local-notes.json';
      link.href=URL.createObjectURL(blob);link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),1000);
    } catch { show('无法导出，请检查浏览器的本地存储。','重试','reload'); }
  }

  // This file contains only a static, same-origin copy of the original UI.
  // Pin the exact bytes during publication, never interpolate data or a URL
  // parameter into the document. Preserve relative paths, deep links and the
  // original order of parser-blocking, defer and module scripts.
  async function openBoard() {
    if (opening || mounted) return;
    opening = true;
    const attempt = ++generation;
    show('正在打开完整看板…','已登录','wait');
    try {
      const response = await fetch('./layout.json', {
        credentials:'omit', redirect:'error', mode:'same-origin', cache:'no-store',
        integrity:board.integrity, signal:AbortSignal.timeout(18000)
      });
      if (!response.ok) throw Error('Missing layout');
      const layout = await response.json();
      if (layout.id !== board.id || typeof layout.html !== 'string') throw Error('Wrong layout');
      if (attempt !== generation || !client.isSignedIn()) return;
      mounted = true;
      document.open();
      document.write(layout.html);
      document.close();
      // Never redisplay an authenticated view restored from browser history.
      addEventListener('pagehide', event => {
        if (event.persisted) document.documentElement.style.visibility='hidden';
      });
      addEventListener('pageshow', event => { if (event.persisted) lock(); });
    } catch {
      if (attempt === generation) show('完整页面暂时无法打开，请刷新重试。','重新加载','reload');
    } finally { opening = false; }
  }
  function auth(state) {
    if (state.authorized && client.isSignedIn()) {
      if (journal) return openJournal();
      if (board) return void openBoard();
      show('已登录 · 完整看板','退出登录','logout');
      return;
    }
    if (mounted) return lock();
    generation++;
    if (state.denied) {
      show('这个账号没有访问权限。','退出并切换账号','logout');
    } else if (state.error) {
      if (state.signedIn) retry();
      else show(state.error,label,'login');
    } else if (!state.ready || state.signedIn) {
      show('正在验证账号…',label,'wait');
    } else {
      show(board ? '' : '访客预览 · 每个看板 5 项',label,'login');
    }
  }
  login.onclick = async () => {
    if (action === 'backup') return exportJournal();
    if (action === 'reload') return location.reload();
    if (action === 'wait') return;
    const next = action;
    show(next === 'login' ? '请在弹窗中选择账号…' : '正在退出…',label,'wait');
    try {
      if (next === 'logout') {
        await client.signOut();
        if (client.isSignedIn()) retry();
      } else if (!await client.signIn() && action === 'wait') {
        show(client.lastError() || '登录已取消。',label,'login');
      }
    } catch { retry(); }
  };
  show('正在检查登录状态…',label,'wait');
  const deadline = setTimeout(() => { if (!mounted && action === 'wait') retry(); }, 12000);
  if (!client?.connectAccess) return retry();
  client.connectAccess(state => {
    if (state.ready && (!state.signedIn || state.authorized || state.error || state.denied)) clearTimeout(deadline);
    auth(state);
  }).then(service => { if (!service) retry(); }).catch(retry);
})();

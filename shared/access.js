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
  const label = board ? 'Google 登录查看全部' : 'Google 登录';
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

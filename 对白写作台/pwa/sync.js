'use strict';

(() => {
  const desk = window.dialogueDesk;
  const get = id => document.getElementById(id);
  const metadataKey = 'dialogue-desk-sync-v1';
  const draftKey = 'dialogue-desk-20261115-v1';
  const authDialog = get('sync-auth');
  let stored = readMetadata();
  let account = '';
  let conflict = null;
  let inProgress = false;
  let appApplying = false;
  let otherTab = false;
  let setup = false;
  let timer;
  let lastContent = serialize(desk.getDraft());

  function readMetadata() {
    try {
      const value = JSON.parse(localStorage.getItem(metadataKey));
      if (typeof value?.account === 'string' && Number.isSafeInteger(value.revision) && value.revision >= 0) {
        return { account: value.account, revision: value.revision, dirty: value.dirty === true };
      }
    } catch {}
    return { account: '', revision: 0, dirty: false };
  }

  function remember(next) {
    stored = next;
    try { localStorage.setItem(metadataKey, JSON.stringify(stored)); }
    catch { setStatus('浏览器无法保存同步状态，请保留一份备份。'); }
  }

  function serialize(draft) {
    return draft ? JSON.stringify({ version: draft.version, scenes: draft.scenes, speakers: draft.speakers ?? [] }) : '';
  }

  function setStatus(message) {
    const control = get('sync-status');
    control.hidden = false;
    if (control.textContent !== message) control.textContent = message;
  }

  async function api(path, method = 'GET', value) {
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 12000);
    try {
      const options = { method, cache: 'no-store', signal: controller.signal };
      if (value !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(value);
      }
      const response = await fetch('/api/' + path, options);
      let body;
      try { body = await response.json(); }
      catch { throw new Error('server'); }
      return { status: response.status, body };
    } finally {
      clearTimeout(deadline);
    }
  }

  function gate(enabled) {
    document.querySelector('.layout').hidden = enabled;
    const header = document.querySelector('.header .toolbar');
    header.inert = enabled;
    get('sync-account').hidden = !account;
    if (!enabled && authDialog.open) authDialog.close();
    if (enabled || account) window.dispatchEvent(new Event('dialogue-session-changed'));
  }

  function askForLogin(needsSetup) {
    account = '';
    setup = needsSetup;
    get('sync-auth-heading').textContent = setup ? '首次设置写作台' : '登录写作台';
    get('sync-code-label').hidden = !setup;
    get('sync-code').required = setup;
    get('sync-password').autocomplete = setup ? 'new-password' : 'current-password';
    get('sync-auth-submit').textContent = setup ? '设置密码并登录' : '登录';
    const hint = get('sync-auth-hint');
    hint.textContent = setup ? '输入首次设置码，给手机和电脑设一个共用的写作台密码。至少 12 个字符。' : '';
    hint.hidden = !setup;
    get('sync-auth-error').textContent = '';
    gate(true);
    if (!authDialog.open) authDialog.showModal();
  }

  function unlocked(id) {
    if (stored.account && stored.account !== id) {
      desk.exportDraft('原账户本机草稿.json');
      remember({ account: id, revision: 0, dirty: false });
      useDraft(null);
    } else if (!stored.account) {
      remember({ ...stored, account: id });
    }
    account = id;
    gate(false);
  }

  function changed() {
    if (appApplying) return;
    const content = serialize(desk.getDraft());
    if (content === lastContent) return;
    lastContent = content;
    remember({ ...stored, dirty: true });
    if (otherTab || conflict) return;
    setStatus('有改动待同步');
    queue();
  }

  function useDraft(draft) {
    appApplying = true;
    try {
      desk.resetDraft(draft);
      lastContent = serialize(desk.getDraft());
    } finally {
      appApplying = false;
    }
  }

  function queue(delay = 650) {
    clearTimeout(timer);
    timer = setTimeout(refresh, delay);
  }

  function showConflict(remote) {
    conflict = remote;
    get('sync-conflict').hidden = !remote;
    if (remote) setStatus('有两份草稿待核对');
  }

  function acceptRemote(remote) {
    if (remote.draft) useDraft(remote.draft);
    remember({ account, revision: remote.revision, dirty: false });
    showConflict(null);
    setStatus('已与服务器同步');
  }

  async function push() {
    const draft = desk.getDraft();
    const sent = serialize(draft);
    const result = await api('draft', 'PUT', { revision: stored.revision, draft });
    if (otherTab) return;
    if (result.status === 401) { askForLogin(false); return; }
    if (result.status === 409) {
      if (serialize(result.body.draft) === serialize(desk.getDraft())) acceptRemote(result.body);
      else showConflict(result.body);
      return;
    }
    if (result.status === 413) {
      setStatus('草稿超过服务器的同步大小，请先导出备份。');
      return;
    }
    if (result.status !== 200) throw new Error('save');
    const changedDuringSave = sent !== serialize(desk.getDraft());
    remember({ account, revision: result.body.revision, dirty: changedDuringSave });
    setStatus(changedDuringSave ? '有改动待同步' : '已与服务器同步');
    if (changedDuringSave) queue();
  }

  async function refresh() {
    if (!account || inProgress || conflict || otherTab) return;
    if (!navigator.onLine) {
      setStatus(stored.dirty ? '暂时连不上服务器，改动会先保存在本机。' : '离线写作，联网后同步。');
      return;
    }
    inProgress = true;
    try {
      if (stored.dirty) { await push(); return; }
      const result = await api('draft');
      if (otherTab) return;
      if (result.status === 401) { askForLogin(false); return; }
      if (result.status !== 200) throw new Error('load');
      const remote = result.body;
      if (remote.revision !== stored.revision) {
        if (stored.dirty && serialize(remote.draft) !== serialize(desk.getDraft())) showConflict(remote);
        else acceptRemote(remote);
      } else if (!stored.dirty) {
        setStatus('已与服务器同步');
      }
    } catch {
      setStatus('暂时连不上服务器，改动会先保存在本机。');
    } finally {
      inProgress = false;
    }
  }

  function useServerVersion() {
    if (!conflict || otherTab) return;
    desk.exportDraft('同步冲突-本机稿.json');
    acceptRemote(conflict);
  }

  function useLocalVersion() {
    if (!conflict || otherTab) return;
    if (!confirm('用本机稿作为继续写作的版本？服务器上的上一版会留存。')) return;
    remember({ account, revision: conflict.revision, dirty: true });
    showConflict(null);
    queue(0);
  }

  async function login(event) {
    event.preventDefault();
    const submit = get('sync-auth-submit');
    submit.disabled = true;
    const error = get('sync-auth-error');
    error.textContent = '';
    try {
      const result = await api(setup ? 'setup' : 'login', 'POST', {
        code: get('sync-code').value.trim(), password: get('sync-password').value
      });
      if (result.status === 200) {
        get('sync-auth-form').reset();
        unlocked(result.body.account);
        await refresh();
      } else if (result.status === 429) {
        error.textContent = '尝试次数太多，请稍后再试。';
      } else if (result.body.error === 'already_set_up') {
        askForLogin(false);
      } else {
        error.textContent = setup ? '设置码已失效，或密码长度不符合要求。' : '密码不正确。';
      }
    } catch {
      error.textContent = '服务器暂时无法连接，请重试。';
    } finally {
      submit.disabled = false;
    }
  }

  async function logout() {
    if (stored.dirty || conflict || inProgress) {
      setStatus('请先等草稿同步或处理版本冲突。');
      return;
    }
    try {
      const result = await api('logout', 'POST', {});
      if (result.status !== 200) throw new Error('logout');
      account = '';
      remember({ account: '', revision: 0, dirty: false });
      useDraft(null);
      askForLogin(false);
    } catch {
      setStatus('服务器暂时无法连接，请重试退出。');
    }
  }

  async function start() {
    gate(true);
    try {
      const result = await api('session');
      if (result.status !== 200) throw new Error('session');
      if (!result.body.account) { askForLogin(result.body.needsSetup); return; }
      unlocked(result.body.account);
      await refresh();
    } catch {
      if (stored.account) {
        unlocked(stored.account);
        setStatus('离线写作，联网后同步。');
      } else {
        askForLogin(false);
        get('sync-auth-error').textContent = '请联网后首次登录。';
      }
    }
  }

  window.dialogueSync = { changed };
  authDialog.addEventListener('cancel', event => event.preventDefault());
  get('sync-auth-form').addEventListener('submit', login);
  get('sync-account').addEventListener('click', logout);
  get('sync-use-server').addEventListener('click', useServerVersion);
  get('sync-use-local').addEventListener('click', useLocalVersion);
  window.addEventListener('storage', event => {
    if (event.key !== draftKey) return;
    try {
      if (serialize(JSON.parse(event.newValue)) === lastContent) return;
    } catch {}
    otherTab = true;
    setStatus('另一个标签页在写这份稿。需要时先备份本机稿，再重新打开。');
  });
  window.addEventListener('online', () => account ? refresh() : start());
  window.addEventListener('offline', () => { if (account) refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && account) refresh(); });
  setInterval(() => { if (!document.hidden && account) refresh(); }, 10000);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.error);
  start();
})();

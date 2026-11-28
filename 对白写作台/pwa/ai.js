'use strict';

(() => {
  const desk = window.dialogueDesk;
  const get = id => document.getElementById(id);
  const panel = get('ai-panel');
  const notes = get('ai-notes');
  const sessions = new Map();
  const issues = {
    ai_not_configured: '服务器还没配置 DeepSeek，场景想法还在。',
    provider_key: 'DeepSeek 未接受服务器密钥。',
    provider_access: 'DeepSeek 拒绝了这次请求，请检查账户或模型权限。',
    provider_limit: 'DeepSeek 的账户余额或调用次数暂时受限。',
    provider_unavailable: '暂时连不上 DeepSeek，可以用原来的想法重试。',
    incomplete_scene: 'AI 这次没返回完整场景，可以再生成一次。',
    generating: '另一台设备正在生成，等它完成后再试。',
    invalid_notes: '请先写下场景想法，或把太长的笔记分成两场。'
  };
  let configured = false;
  let currentId = '';

  function getSession(id) {
    if (!sessions.has(id)) {
      let draft = '';
      try { draft = sessionStorage.getItem('dialogue-ai-notes:' + id) || ''; }
      catch {}
      sessions.set(id, { notes: draft, busy: false, message: '', candidate: null, undo: null });
    }
    return sessions.get(id);
  }

  function preview(blocks) {
    return blocks.map(block => {
      if (block.kind === 'animation') return '【动画】\n' + block.note;
      if (block.kind === 'text') return block.value;
      const options = block.options.map((option, index) => `${'ABC'[index]}　${option}${index === block.correct ? '（正确）' : ''}`);
      return ['【三选一】', ...options, '选错提示：' + block.error, '选对后', block.success].join('\n');
    }).join('\n\n');
  }

  function render() {
    const scene = desk.aiScene();
    const session = getSession(scene.id);
    if (scene.id !== currentId) notes.value = session.notes;
    currentId = scene.id;
    panel.hidden = !configured;
    get('ai-generate').disabled = session.busy;
    notes.readOnly = session.busy;
    get('ai-status').textContent = session.message;
    get('ai-result').hidden = !session.candidate;
    get('ai-preview').textContent = session.candidate ? preview(session.candidate) : '';
    get('ai-insert').textContent = scene.blank ? '填入这场' : '追加到这场';
    get('ai-undo').hidden = !session.undo;
  }

  function insert(id, session, onlyBlank) {
    let change;
    try { change = desk.insertAI(id, session.candidate, onlyBlank); }
    catch { change = null; }
    if (!change) return false;
    session.candidate = null;
    session.undo = change;
    session.message = onlyBlank ? '初稿已填入，可以直接改。' : '初稿已加入场景。';
    render();
    return true;
  }

  async function generate(event) {
    event.preventDefault();
    const target = desk.aiScene();
    const session = getSession(target.id);
    if (session.busy || !session.notes.trim()) return;
    session.busy = true;
    session.message = 'DeepSeek 正在起草这场…';
    render();
    const controller = new AbortController();
    const deadline = setTimeout(() => controller.abort(), 78000);
    try {
      const response = await fetch('/api/ai/scene', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ title: target.title, location: target.location, speakers: target.speakers, notes: session.notes })
      });
      const result = await response.json();
      if (!response.ok) {
        session.message = issues[result.error] || '生成请求未完成，原稿仍在。';
        return;
      }
      session.candidate = result.blocks;
      session.message = '先看这一版，满意后再填入场景。';
      if (target.blank && desk.aiScene().id === target.id) insert(target.id, session, true);
    } catch {
      session.message = '暂时无法生成，你写的场景想法和原稿都还在。';
    } finally {
      clearTimeout(deadline);
      session.busy = false;
      render();
    }
  }

  async function checkAvailable() {
    try {
      const res = await fetch('/api/ai/config', { cache: 'no-store' });
      if (res.ok) configured = (await res.json()).configured === true;
      else if (res.status === 401) configured = false;
    } catch {}
    render();
  }

  notes.addEventListener('input', () => {
    const id = desk.aiScene().id;
    getSession(id).notes = notes.value;
    try { sessionStorage.setItem('dialogue-ai-notes:' + id, notes.value); }
    catch {}
  });
  get('ai-form').addEventListener('submit', generate);
  get('ai-insert').addEventListener('click', () => {
    const { id } = desk.aiScene();
    const session = getSession(id);
    if (!insert(id, session, false)) {
      session.message = '当前场景已经更新，初稿仍在这里。请检查同步状态后再试。';
      render();
    }
  });
  get('ai-undo').addEventListener('click', () => {
    const session = getSession(desk.aiScene().id);
    if (!session.undo) return;
    if (desk.undoAI(session.undo)) {
      session.message = '已撤销这次填入。场景想法仍在。';
    } else {
      session.message = '填入后已有新改动，请在编辑器里修改相应段落。';
    }
    session.undo = null;
    render();
  });
  window.addEventListener('dialogue-scene-rendered', render);
  window.addEventListener('dialogue-session-changed', checkAvailable);
  window.addEventListener('online', checkAvailable);
  checkAvailable();
})();

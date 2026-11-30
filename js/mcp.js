import * as motion from '/js/motion.js?v=50';
import { initThemeToggle, initStars } from '/js/common.js?v=50';

const $ = (id) => document.getElementById(id);
const toast = $('toast');

async function rpc(method, id) {
  const res = await fetch('/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params: method === 'initialize' ? { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'kalkandam-mcp-page', version: '1' } } : {} }),
  });
  if (!res.ok) throw new Error(res.status);
  const { result, error } = await res.json();
  if (error) throw new Error(error.message);
  return result;
}

async function checkServer() {
  const status = $('mcp-status');
  try {
    const { serverInfo } = await rpc('initialize', 1);
    const { tools } = await rpc('tools/list', 2);
    status.dataset.state = 'up';
    $('mcp-status-text').textContent = `Online · ${serverInfo.name} ${serverInfo.version} · ${tools.length} tools`;
    $('mcp-tools').replaceChildren(...tools.map((tool) => {
      const li = document.createElement('li');
      const name = document.createElement('code');
      name.translate = false;
      name.textContent = tool.name;
      const about = document.createElement('span');
      about.textContent = tool.description.split(/(?<=\.)\s/)[0];
      li.append(name, about);
      return li;
    }));
  } catch {
    status.dataset.state = 'down';
    $('mcp-status-text').textContent = 'Couldn’t reach the server. Try again in a minute.';
  }
}

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($(button.dataset.copy).textContent);
      button.classList.add('copied');
      motion.pulse(button);
      setTimeout(() => button.classList.remove('copied'), 1600);
      motion.toast(toast, 'Copied');
    } catch {
      motion.toast(toast, 'Couldn’t copy. Select the text and copy it yourself.');
    }
  });
}

checkServer();
motion.pressFeedback();
initThemeToggle(motion);
initStars(motion);

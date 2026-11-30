import * as motion from './motion.js?v=18';
import { initThemeToggle, trackVisit } from './common.js?v=18';

initThemeToggle(motion);
trackVisit();

const say = (message) => motion.toast(document.getElementById('toast'), message);

for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const text = document.getElementById(button.dataset.copy).textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
      say('Copied');
      setTimeout(() => { button.textContent = 'Copy'; }, 1500);
    } catch {
      say('Copy failed. Select the text and copy it.');
    }
  });
}

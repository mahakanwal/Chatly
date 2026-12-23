// Keep launch in the original tap event. Some in-app browsers ignore app links.
const copy = document.getElementById('copy');
const code = document.getElementById('code');
const result = document.getElementById('result');
document.getElementById('launch').addEventListener('click', () => {
  document.getElementById('help').hidden = false;
});
copy.hidden = false;
copy.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(code.textContent);
    result.textContent = 'Invite code copied';
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(code);
    result.textContent = 'Press and hold the code to copy it.';
  }
});

// What the chosen amount covers of the card, worded as the app's coversLabel(); the price is on the form.
(() => {
  const form = document.querySelector('#chip-in form'), out = form && form.querySelector('[data-covers]');
  if (!form || !out) return;
  const price = +form.dataset.price;
  const say = () => {
    const pick = form.querySelector('input[name="amount"]:checked')?.value;
    const n = pick === 'other' ? parseFloat(form.querySelector('#f-other').value) : +pick;
    if (!(n > 0)) { out.textContent = 'Write an amount to see what it covers.'; return; }
    const amt = '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));
    const what = n >= price ? 'the whole card' : `${Math.max(0.1, Math.round((n / price) * 1000) / 10)}% of the card`;
    out.innerHTML = `<span class="t-mono">${amt}</span> covers ${what}.`;
  };
  form.addEventListener('input', say);
})();

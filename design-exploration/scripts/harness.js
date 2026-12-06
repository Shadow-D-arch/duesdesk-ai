(function initHarness() {
  const stage = document.getElementById('stage');
  const picker = document.querySelector('.proto-picker');
  const highlight = picker.querySelector('.proto-picker-highlight');
  const items = [...picker.querySelectorAll('.proto-picker-item:not(.proto-picker-replay)')];
  const replay = picker.querySelector('.proto-picker-replay');

  const variants = [
    window.DuesDeskConcepts?.emeraldEvidence,
    window.DuesDeskConcepts?.auraIntelligence,
    window.DuesDeskConcepts?.financialInvestigation,
  ];

  let current = 0;
  let activeCleanup = null;

  function moveHighlight() {
    const el = items[current];
    if (!el) return;
    highlight.style.width = el.offsetWidth + 'px';
    highlight.style.transform = `translateX(${el.offsetLeft}px)`;
  }

  function mount(index) {
    if (typeof activeCleanup === 'function') {
      activeCleanup();
      activeCleanup = null;
    }

    stage.innerHTML = '';
    const factory = variants[index];
    if (typeof factory !== 'function') return;

    requestAnimationFrame(() => {
      activeCleanup = factory(stage);
    });
  }

  function setActive(index) {
    if (index < 0 || index >= variants.length) return;
    current = index;
    items.forEach((el, j) => {
      el.toggleAttribute('data-active', j === index);
      if (j === index) el.setAttribute('aria-current', 'true');
      else el.removeAttribute('aria-current');
    });
    moveHighlight();

    try {
      const url = new URL(window.location.href);
      url.searchParams.set('v', String(index + 1));
      window.history.replaceState(null, '', url);
    } catch {
      // Ignore history update failure under sandboxed protocols
    }

    mount(index);
  }

  items.forEach((el, i) => el.addEventListener('click', () => setActive(i)));
  replay?.addEventListener('click', () => mount(current));
  window.addEventListener('resize', moveHighlight);

  document.addEventListener('keydown', (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const num = Number.parseInt(e.key, 10);
    if (num >= 1 && num <= variants.length) {
      setActive(num - 1);
    } else if (e.key === 'ArrowRight') {
      setActive((current + 1) % variants.length);
    } else if (e.key === 'ArrowLeft') {
      setActive((current - 1 + variants.length) % variants.length);
    } else if (e.key === 'r' || e.key === 'R') {
      mount(current);
    }
  });

  const requested = Number.parseInt(new URLSearchParams(window.location.search).get('v') || '', 10);
  setActive(requested >= 1 && requested <= variants.length ? requested - 1 : 0);

  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      picker.setAttribute('data-ready', '');
      moveHighlight();
    })
  );
})();

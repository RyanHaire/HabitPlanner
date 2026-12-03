(() => {
  const tabList = document.querySelector('.sidebar [role="tablist"]');
  const tabs = Array.from(tabList.querySelectorAll('[role="tab"]'));

  function activate(selected) {
    for (const tab of tabs) {
      const active = tab === selected;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (event) => {
      let next;
      switch (event.key) {
        case 'ArrowDown':
          next = (index + 1) % tabs.length;
          break;
        case 'ArrowUp':
          next = (index + tabs.length - 1) % tabs.length;
          break;
        case 'Home':
          next = 0;
          break;
        case 'End':
          next = tabs.length - 1;
          break;
        default:
          return;
      }
      event.preventDefault();
      activate(tabs[next]);
      tabs[next].focus();
    });
  });
})();

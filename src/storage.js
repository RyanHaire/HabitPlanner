const appData = (() => {
  let ready = false;

  function initialize() {
    if (ready) return;
    if (window.habitDatabase.needsImport()) {
      const entries = {};
      for (const key of ['habit-plan.habits', 'habit-plan.project', 'habit-plan.projects', 'habit-plan.timer']) {
        entries[key] = localStorage.getItem(key);
      }
      window.habitDatabase.importLegacy(entries);
    }
    ready = true;
  }

  return {
    getItem(key) {
      initialize();
      return window.habitDatabase.getItem(key);
    },
    setItem(key, value) {
      initialize();
      window.habitDatabase.setItem(key, value);
    },
  };
})();

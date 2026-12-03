(() => {
  const storageKey = 'habit-plan.timer';
  const form = document.querySelector('#timer-form');
  const select = document.querySelector('#timer-target');
  const mode = document.querySelector('#timer-mode');
  const duration = document.querySelector('#timer-duration');
  const minutes = document.querySelector('#timer-minutes');
  const start = document.querySelector('#timer-start');
  const stop = document.querySelector('#timer-stop');
  const countdown = document.querySelector('#timer-countdown');
  const status = document.querySelector('#timer-status');
  const totalsList = document.querySelector('#timer-totals');
  const empty = document.querySelector('#timer-empty');
  const timeDialog = document.querySelector('#habit-time-dialog');
  const timeForm = document.querySelector('#habit-time-form');
  const timeDate = document.querySelector('#habit-time-date');
  const timeHours = document.querySelector('#habit-time-hours');
  const timeMinutes = document.querySelector('#habit-time-minutes');
  const timeStatus = document.querySelector('#habit-time-status');
  const groups = { Habits: [], Projects: [] };
  let state = { active: null, totals: {}, manualTime: {} };
  let manualTarget;
  let audio;
  let pendingAlert = false;

  try {
    state = { ...state, ...JSON.parse(localStorage.getItem(storageKey)) };
  } catch {
    status.textContent = 'Could not load saved timer data.';
  }

  function save(next, feedback = status) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      state = next;
      return true;
    } catch {
      feedback.textContent = 'Could not save time. Try again.';
      return false;
    }
  }

  function formatTime(seconds) {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor(seconds / 60) % 60;
    const secs = String(seconds % 60).padStart(2, '0');
    return hours ? `${hours}:${String(mins).padStart(2, '0')}:${secs}` : `${String(mins).padStart(2, '0')}:${secs}`;
  }

  function addOption(parent, value, label) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    parent.append(option);
  }

  function removeLoggedTime({ key, label, parents = [] }) {
    if (!window.confirm(`Remove all saved time for "${label}"?`)) return;

    const elapsed = state.totals[key] ?? 0;
    const totals = { ...state.totals };
    delete totals[key];
    for (const parent of parents) {
      totals[parent] = Math.max(0, (totals[parent] ?? 0) - elapsed);
    }
    const manualTime = { ...state.manualTime };
    delete manualTime[key];

    if (!save({ ...state, totals, manualTime })) return;
    renderTargets();
    status.textContent = `Removed saved time for ${label}.`;
    status.focus();
  }

  function renderTargets() {
    const selected = state.active?.target.key ?? select.value;
    const targets = Object.values(groups).flat();
    select.replaceChildren();
    addOption(select, '', 'Choose a habit, project, milestone, or task');
    for (const [label, entries] of Object.entries(groups)) {
      if (!entries.length) continue;
      const group = document.createElement('optgroup');
      group.label = label;
      for (const target of entries) addOption(group, target.key, target.label);
      select.append(group);
    }
    if (state.active && !targets.some((target) => target.key === selected)) {
      addOption(select, selected, state.active.target.label);
    }
    select.value = Array.from(select.options).some((option) => option.value === selected) ? selected : '';

    empty.hidden = targets.length > 0;
    totalsList.replaceChildren();
    for (const target of targets) {
      const { key, label, parents } = target;
      const row = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = key.startsWith('habit/') ? `Habit › ${label}` : label;
      const total = document.createElement('strong');
      const manualMinutes = Object.values(state.manualTime[key] ?? {}).reduce((sum, value) => sum + value, 0);
      const elapsed = (state.totals[key] ?? 0) + manualMinutes * 60000;
      total.textContent = formatTime(Math.floor(elapsed / 1000));
      const actions = document.createElement('div');
      actions.className = 'timer-total-actions';
      actions.append(total);
      if (elapsed > 0 && (key.startsWith('habit/') || parents?.length === 2)) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Remove time';
        remove.setAttribute('aria-label', `Remove time for ${label}`);
        remove.addEventListener('click', () => removeLoggedTime(target));
        actions.append(remove);
      }
      row.append(name, actions);
      totalsList.append(row);
    }
    updateControls();
  }

  function updateControls() {
    const stopwatch = mode.value === 'stopwatch';
    select.disabled = Boolean(state.active);
    mode.disabled = Boolean(state.active);
    duration.hidden = stopwatch;
    minutes.disabled = stopwatch || Boolean(state.active);
    start.disabled = Boolean(state.active) || !select.value;
    start.textContent = stopwatch ? 'Start stopwatch' : 'Start timer';
    stop.disabled = !state.active;
    countdown.setAttribute('aria-label', stopwatch ? 'Elapsed time' : 'Time remaining');
  }

  function playAlert() {
    if (!audio || audio.state !== 'running') return;
    pendingAlert = false;
    for (const [index, frequency] of [660, 880, 990].entries()) {
      const at = audio.currentTime + index * 0.24;
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = frequency;
      volume.gain.setValueAtTime(0.16, at);
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
      tone.connect(volume).connect(audio.destination);
      tone.start(at);
      tone.stop(at + 0.23);
    }
  }

  function enableAudio() {
    audio ??= new AudioContext();
    audio.resume().then(() => {
      if (pendingAlert) playAlert();
    }).catch(() => {});
  }

  function finish(now, completed) {
    const { target, startedAt, endsAt } = state.active;
    const elapsed = Math.max(0, Math.min(now, endsAt ?? now) - startedAt);
    const totals = { ...state.totals };
    for (const key of [target.key, ...(target.parents ?? [])]) {
      totals[key] = (totals[key] ?? 0) + elapsed;
    }
    if (!save({ ...state, active: null, totals })) return;
    const logged = formatTime(Math.floor(elapsed / 1000));
    countdown.textContent = endsAt === null ? logged : '00:00';
    status.textContent = completed
      ? `Time’s up! Saved ${logged} for ${target.label}.`
      : `Saved ${logged} for ${target.label}.`;
    renderTargets();
    if (completed) {
      pendingAlert = true;
      playAlert();
    }
  }

  function tick() {
    if (!state.active) return;
    const now = Date.now();
    const { startedAt, endsAt } = state.active;
    if (endsAt === null) {
      countdown.textContent = formatTime(Math.max(0, Math.floor((now - startedAt) / 1000)));
      return;
    }
    const remaining = endsAt - now;
    countdown.textContent = formatTime(Math.max(0, Math.ceil(remaining / 1000)));
    if (remaining <= 0) finish(now, true);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (state.active || !form.reportValidity()) return;
    const target = Object.values(groups).flat().find((entry) => entry.key === select.value);
    if (!target) return;
    const startedAt = Date.now();
    const endsAt = mode.value === 'stopwatch' ? null : startedAt + minutes.valueAsNumber * 60000;
    const active = { target, startedAt, endsAt };
    if (!save({ ...state, active })) return;
    if (endsAt !== null) enableAudio();
    status.textContent = `Timing ${target.label}.`;
    updateControls();
    tick();
  });

  stop.addEventListener('click', () => {
    if (!state.active) return;
    const now = Date.now();
    const { endsAt } = state.active;
    finish(now, endsAt !== null && now >= endsAt);
  });
  window.addEventListener('start-target-timer', ({ detail: key }) => {
    document.querySelector('#timer-tab').click();
    if (state.active) {
      status.textContent = `Already timing ${state.active.target.label}. Stop that session to start another.`;
      stop.focus();
      return;
    }
    select.value = key;
    applyTargetPreset();
    if (!select.value) {
      select.focus();
      return;
    }
    form.requestSubmit();
    if (state.active) stop.focus();
  });
  function resetPreview() {
    updateControls();
    countdown.textContent = mode.value === 'stopwatch' || !minutes.validity.valid
      ? '00:00'
      : formatTime(minutes.valueAsNumber * 60);
    status.textContent = '';
  }

  function applyTargetPreset() {
    const preset = groups.Habits.find((habit) => habit.key === select.value)?.timerPreset;
    if (!preset) {
      updateControls();
      return;
    }
    mode.value = preset === 'stopwatch' ? 'stopwatch' : 'countdown';
    if (mode.value === 'countdown') minutes.value = preset;
    resetPreview();
  }

  select.addEventListener('change', applyTargetPreset);
  mode.addEventListener('change', resetPreview);
  minutes.addEventListener('input', () => {
    if (!state.active && minutes.validity.valid) {
      countdown.textContent = formatTime(minutes.valueAsNumber * 60);
    }
  });

  function loadManualTime() {
    const saved = state.manualTime[manualTarget.key]?.[timeDate.value] ?? 0;
    timeHours.value = Math.floor(saved / 60);
    timeMinutes.value = saved % 60;
    timeStatus.textContent = '';
  }

  window.addEventListener('log-habit-time', ({ detail }) => {
    manualTarget = detail;
    document.querySelector('#habit-time-name').textContent = detail.label;
    timeDate.max = new Date().toLocaleDateString('en-CA');
    timeDate.value = timeDate.max;
    loadManualTime();
    timeDialog.showModal();
  });
  timeDate.addEventListener('change', loadManualTime);
  document.querySelector('#cancel-habit-time').addEventListener('click', () => timeDialog.close());
  timeForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!timeForm.reportValidity()) return;
    const total = timeHours.valueAsNumber * 60 + timeMinutes.valueAsNumber;
    if (total > 1440) {
      timeStatus.textContent = 'Enter 24 hours or less for a single date.';
      return;
    }
    const { key, label } = manualTarget;
    const entries = { ...state.manualTime[key] };
    if (total) entries[timeDate.value] = total;
    else delete entries[timeDate.value];
    const manualTime = { ...state.manualTime, [key]: entries };
    if (!save({ ...state, manualTime }, timeStatus)) return;
    renderTargets();
    timeDialog.close();
    document.querySelector('#habit-time-feedback').textContent =
      `Saved ${formatTime(total * 60)} of manual time for ${label} on ${timeDate.value}.`;
  });

  window.addEventListener('habit-timer-targets', ({ detail }) => {
    groups.Habits = detail;
    renderTargets();
  });
  window.addEventListener('project-timer-targets', ({ detail }) => {
    groups.Projects = detail;
    renderTargets();
  });
  window.addEventListener('pointerdown', () => {
    if ((state.active && state.active.endsAt !== null) || pendingAlert) enableAudio();
  });
  window.addEventListener('keydown', () => {
    if ((state.active && state.active.endsAt !== null) || pendingAlert) enableAudio();
  });
  if (state.active) {
    if (state.active.endsAt === null) {
      mode.value = 'stopwatch';
    } else {
      mode.value = 'countdown';
      minutes.value = (state.active.endsAt - state.active.startedAt) / 60000;
      enableAudio();
    }
    status.textContent = `Timing ${state.active.target.label}.`;
  }
  renderTargets();
  tick();
  setInterval(tick, 250);
})();

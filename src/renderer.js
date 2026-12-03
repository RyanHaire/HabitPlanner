const storageKey = 'habit-plan.habits';
const form = document.querySelector('#habit-form');
const input = document.querySelector('#habit-name');
const priorityField = document.querySelector('#habit-priority');
const list = document.querySelector('#habits');
const upcomingList = document.querySelector('#upcoming-habits');
const error = document.querySelector('#error');
const editDialog = document.querySelector('#edit-habit-dialog');
const editName = document.querySelector('#edit-habit-name');
const editTimerPreset = document.querySelector('#edit-habit-timer-preset');
const editStatus = document.querySelector('#edit-habit-status');
const priorityOrder = Array.from(priorityField.options, (option) => option.value);

function habitPriority(habit) {
  return priorityOrder.includes(habit.priority) ? habit.priority : 'normal';
}

function sortByPriority(entries) {
  return entries.toSorted((first, second) =>
    priorityOrder.indexOf(habitPriority(first)) - priorityOrder.indexOf(habitPriority(second)),
  );
}

let habits = [];
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  habits = sortByPriority(saved.map((habit, index) => ({ ...habit, id: habit.id ?? `saved-${index}` })));
} catch {
  error.textContent = 'Saved habits could not be loaded.';
}

function dateKey(date) {
  return date.toLocaleDateString('en-CA');
}

const dayLength = 86400000;

function dayNumber(key) {
  return Date.parse(key) / dayLength;
}

function nextScheduledDay(habit, today) {
  if (!habit.startDate) return today;
  const start = dayNumber(habit.startDate);
  if (today <= start) return start;
  return today + (today - start) % 2;
}

function currentStreak(habit, today, nextDay) {
  const days = new Set(habit.completedOn.map(dayNumber));
  const interval = habit.startDate ? 2 : 1;
  const firstDay = habit.startDate ? dayNumber(habit.startDate) : -Infinity;
  let day = nextDay;
  if (day > today || !days.has(day)) day -= interval;
  let streak = 0;
  while (day <= today && day >= firstDay && days.has(day)) {
    streak += 1;
    day -= interval;
  }
  return streak;
}

function scheduleFields(frequencyId, dateId, fieldsId) {
  const frequency = document.getElementById(frequencyId);
  const date = document.getElementById(dateId);
  const fields = document.getElementById(fieldsId);
  function sync() {
    const alternate = frequency.value === 'alternate';
    fields.hidden = !alternate;
    date.disabled = !alternate;
    if (alternate && !date.value) date.value = dateKey(new Date());
  }
  frequency.addEventListener('change', sync);
  return { frequency, date, sync, startDate: () => frequency.value === 'alternate' ? date.value : null };
}

const newSchedule = scheduleFields('habit-frequency', 'habit-start', 'habit-start-fields');
const editSchedule = scheduleFields('edit-habit-frequency', 'edit-habit-start', 'edit-habit-start-fields');
let editingHabitId;

document.querySelector('#cancel-habit-edit').addEventListener('click', () => editDialog.close());
document.querySelector('#edit-habit-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = editName.value.trim();
  if (!name) {
    editStatus.textContent = 'Enter a habit name.';
    editName.focus();
    return;
  }
  const updated = habits.map((habit) =>
    habit.id === editingHabitId
      ? { ...habit, name, startDate: editSchedule.startDate(), timerPreset: editTimerPreset.value }
      : habit,
  );
  if (!save(updated)) {
    editStatus.textContent = error.textContent;
    return;
  }
  editDialog.close();
  document.getElementById(`edit-${editingHabitId}`)?.focus();
});

function publishHabitTargets() {
  const targets = habits.map(({ id, name, timerPreset }) => ({ key: `habit/${id}`, label: name, timerPreset }));
  window.dispatchEvent(new CustomEvent('habit-timer-targets', { detail: targets }));
}

function save(nextHabits) {
  const sorted = sortByPriority(nextHabits);
  try {
    localStorage.setItem(storageKey, JSON.stringify(sorted));
  } catch {
    error.textContent = 'Could not save your changes.';
    render();
    return false;
  }
  habits = sorted;
  publishHabitTargets();
  error.textContent = '';
  render();
  return true;
}

function render() {
  const now = new Date();
  const today = dateKey(now);
  const todayNumber = dayNumber(today);
  document.querySelector('#date').textContent = now.toLocaleDateString(undefined, {
    weekday: 'long', month: 'long', day: 'numeric',
  });
  const due = habits.filter((habit) => nextScheduledDay(habit, todayNumber) === todayNumber);
  const count = due.filter((habit) => habit.completedOn.includes(today)).length;
  document.querySelector('#progress').textContent = count + ' of ' + due.length + ' complete today';
  const empty = document.querySelector('#empty');
  empty.hidden = due.length > 0;
  empty.textContent = habits.length ? 'No habits scheduled for today.' : 'Add a habit to start tracking.';
  document.querySelector('#upcoming-habits-section').hidden = due.length === habits.length;
  list.replaceChildren();
  upcomingList.replaceChildren();

  for (const habit of habits) {
    const nextDay = nextScheduledDay(habit, todayNumber);
    const isDue = nextDay === todayNumber;
    const item = document.createElement('li');
    const schedule = document.createElement('span');
    schedule.className = 'habit-frequency';
    schedule.textContent = habit.startDate ? 'Every other day' : 'Every day';
    const scheduleRow = document.createElement('div');
    scheduleRow.className = 'habit-frequency-row';
    scheduleRow.append(schedule);
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = habit.completedOn.includes(today);
    checkbox.addEventListener('change', () => {
      const day = dateKey(new Date());
      if (day !== today) {
        displayedDay = render();
        return;
      }
      const completedOn = checkbox.checked
        ? [...new Set([...habit.completedOn, day])]
        : habit.completedOn.filter((date) => date !== day);
      const index = due.indexOf(habit);
      save(habits.map((entry) => entry === habit ? { ...habit, completedOn } : entry));
      list.children[index]?.querySelector('input').focus();
    });
    const name = document.createElement('span');
    name.textContent = habit.name;
    if (isDue) {
      label.append(checkbox, name);
    } else {
      const next = document.createElement('small');
      const date = new Date(nextDay * dayLength);
      next.textContent = 'Next: ' + date.toLocaleDateString(undefined, {
        weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC',
      });
      name.append(next);
    }

    const days = currentStreak(habit, todayNumber, nextDay);
    const streak = document.createElement('span');
    const description = `Current streak: ${days} ${days === 1 ? 'scheduled day' : 'scheduled days'}`;
    streak.className = 'habit-streak';
    streak.setAttribute('role', 'img');
    streak.setAttribute('aria-label', description);
    streak.title = description;
    streak.textContent = `\u{1F525} ${days}`;

    const priority = priorityField.cloneNode(true);
    priority.removeAttribute('id');
    priority.setAttribute('aria-label', 'Priority for ' + habit.name);
    priority.value = habitPriority(habit);
    priority.addEventListener('change', () => {
      const updated = { ...habit, priority: priority.value };
      save(habits.map((entry) => entry === habit ? updated : entry));
      document.getElementById(`priority-${habit.id}`)?.focus();
    });
    priority.id = `priority-${habit.id}`;

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.id = `edit-${habit.id}`;
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', 'Edit ' + habit.name);
    edit.addEventListener('click', () => {
      editingHabitId = habit.id;
      editName.value = habit.name;
      editTimerPreset.value = habit.timerPreset ?? '';
      editSchedule.frequency.value = habit.startDate ? 'alternate' : 'daily';
      editSchedule.date.value = habit.startDate ?? '';
      editSchedule.sync();
      editStatus.textContent = '';
      editDialog.showModal();
      editName.select();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + habit.name);
    remove.addEventListener('click', () => {
      if (window.confirm('Remove "' + habit.name + '" and its completion history?')) {
        if (save(habits.filter((entry) => entry !== habit))) input.focus();
      }
    });

    const actions = document.createElement('div');
    actions.className = 'habit-actions';
    const logTime = document.createElement('button');
    logTime.type = 'button';
    logTime.textContent = 'Log time';
    logTime.setAttribute('aria-label', 'Log time for ' + habit.name);
    logTime.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('log-habit-time', {
        detail: { key: `habit/${habit.id}`, label: habit.name },
      }));
    });
    const startTimer = document.createElement('button');
    startTimer.type = 'button';
    startTimer.textContent = 'Start timer';
    startTimer.setAttribute('aria-label', 'Start timer for ' + habit.name);
    startTimer.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('start-target-timer', { detail: `habit/${habit.id}` }));
    });
    actions.append(streak, priority, edit, startTimer, logTime, remove);
    item.append(scheduleRow, isDue ? label : name, actions);
    (isDue ? list : upcomingList).append(item);
  }
  return today;
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const name = input.value.trim();
  if (!name) {
    input.focus();
    return;
  }
  const habit = {
    id: crypto.randomUUID(), name, priority: priorityField.value,
    startDate: newSchedule.startDate(), completedOn: [],
  };
  if (save([...habits, habit])) {
    form.reset();
    newSchedule.sync();
  }
  input.focus();
});

let displayedDay = render();
publishHabitTargets();
function refreshDate() {
  if (displayedDay !== dateKey(new Date())) displayedDay = render();
}
window.addEventListener('focus', refreshDate);
setInterval(refreshDate, 1000);

(() => {
  const storageKey = 'habit-plan.projects';
  const home = document.querySelector('#projects-home');
  const detailsView = document.querySelector('#project-details');
  const folders = document.querySelector('#project-folders');
  const createForm = document.querySelector('#create-project-form');
  const newNameField = document.querySelector('#new-project-name');
  const title = document.querySelector('#project-title');
  const form = document.querySelector('#project-form');
  const nameField = document.querySelector('#project-name');
  const goalField = document.querySelector('#project-goal');
  const dateField = document.querySelector('#project-date');
  const milestoneForm = document.querySelector('#milestone-form');
  const milestoneField = document.querySelector('#milestone-name');
  const list = document.querySelector('#milestones');
  const progress = document.querySelector('#project-progress');
  const status = document.querySelector('#project-status');
  const renameDialog = document.querySelector('#rename-milestone-dialog');
  const renameField = document.querySelector('#rename-milestone-name');
  const renameStatus = document.querySelector('#rename-milestone-status');
  let projects = [];
  let plan = null;
  let renameIndex;

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === null) {
      const previousPlan = JSON.parse(localStorage.getItem('habit-plan.project'));
      if (previousPlan) projects = [previousPlan];
    } else {
      projects = JSON.parse(saved);
    }
    projects = projects.map((project, projectIndex) => ({
      ...project,
      id: project.id ?? `saved-${projectIndex}`,
      milestones: project.milestones.map((milestone, milestoneIndex) => ({
        ...milestone,
        id: milestone.id ?? `saved-${milestoneIndex}`,
        tasks: (milestone.tasks ?? []).map((task, taskIndex) => ({
          ...task,
          id: task.id ?? `saved-${taskIndex}`,
        })),
      })),
    }));
  } catch {
    projects = [];
    status.textContent = 'Could not load saved projects.';
  }

  function publishProjectTargets() {
    const targets = [];
    for (const project of projects) {
      const key = `project/${project.id}`;
      targets.push({ key, label: project.name });
      for (const milestone of project.milestones) {
        const milestoneKey = `${key}/${milestone.id}`;
        const label = `${project.name} › ${milestone.name}`;
        targets.push({ key: milestoneKey, label, parents: [key] });
        for (const task of milestone.tasks ?? []) {
          targets.push({
            key: `${milestoneKey}/${task.id}`,
            label: `${label} › ${task.name}`,
            parents: [key, milestoneKey],
          });
        }
      }
    }
    window.dispatchEvent(new CustomEvent('project-timer-targets', { detail: targets }));
  }

  function saveProjects(nextProjects, message) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextProjects));
    } catch {
      status.textContent = 'Could not save your changes.';
      return false;
    }
    projects = nextProjects;
    publishProjectTargets();
    status.textContent = message;
    return true;
  }

  function save(nextPlan, message) {
    const updated = projects.map((project) => project === plan ? nextPlan : project);
    if (!saveProjects(updated, message)) return false;
    plan = nextPlan;
    return true;
  }

  function renderFolders() {
    document.querySelector('#projects-empty').hidden = projects.length > 0;
    folders.replaceChildren();
    return projects.map((project) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'project-folder';
      const icon = document.createElement('span');
      icon.className = 'sidebar-icon projects-icon';
      icon.setAttribute('aria-hidden', 'true');
      button.append(icon, document.createTextNode(project.name));
      button.addEventListener('click', () => openProject(project));
      item.append(button);
      folders.append(item);
      return button;
    });
  }

  function openProject(project) {
    plan = project;
    title.textContent = plan.name;
    nameField.value = plan.name;
    goalField.value = plan.goal;
    dateField.value = plan.targetDate;
    milestoneForm.reset();
    status.textContent = '';
    renderMilestones([]);
    home.hidden = true;
    detailsView.hidden = false;
    title.focus();
  }

  createForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = newNameField.value.trim();
    if (!name) {
      newNameField.focus();
      return;
    }
    const project = { id: crypto.randomUUID(), name, goal: '', targetDate: '', milestones: [] };
    if (saveProjects([...projects, project], 'Project created.')) {
      createForm.reset();
      renderFolders().at(-1).focus();
    }
  });

  document.querySelector('#start-project-timer').addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('start-target-timer', { detail: `project/${plan.id}` }));
  });

  document.querySelector('#back-to-projects').addEventListener('click', () => {
    const index = projects.indexOf(plan);
    plan = null;
    detailsView.hidden = true;
    home.hidden = false;
    status.textContent = '';
    renderFolders()[index]?.focus();
  });

  function milestoneOpenStates() {
    return Array.from(list.children, (item) => item.querySelector('details').open);
  }

  document.querySelector('#cancel-milestone-rename').addEventListener('click', () => renameDialog.close());
  document.querySelector('#rename-milestone-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = renameField.value.trim();
    if (!name) {
      renameStatus.textContent = 'Enter a milestone name.';
      renameField.focus();
      return;
    }
    const milestones = plan.milestones.slice();
    milestones[renameIndex] = { ...milestones[renameIndex], name };
    if (!save({ ...plan, milestones }, 'Milestone renamed.')) {
      renameStatus.textContent = status.textContent;
      return;
    }
    renameDialog.close();
    renderMilestones();
    list.children[renameIndex].querySelector('.rename-milestone').focus();
  });

  function renderMilestones(openMilestones = milestoneOpenStates()) {
    document.querySelector('#project-milestones').hidden = !plan;
    if (!plan) return;

    const completed = plan.milestones.filter((milestone) => milestone.done).length;
    progress.textContent = plan.milestones.length
      ? `${completed} of ${plan.milestones.length} milestones complete`
      : 'Add a milestone to break your goal into steps.';
    list.replaceChildren();

    plan.milestones.forEach((milestone, index) => {
      const item = document.createElement('li');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = milestone.done;
      checkbox.setAttribute('aria-label', `Complete milestone ${milestone.name}`);
      checkbox.addEventListener('change', () => {
        const milestones = plan.milestones.slice();
        milestones[index] = { ...milestones[index], done: checkbox.checked };
        if (save({ ...plan, milestones }, '')) {
          renderMilestones();
          list.children[index].querySelector('input').focus();
        } else {
          checkbox.checked = milestone.done;
        }
      });

      const details = document.createElement('details');
      details.open = Boolean(openMilestones[index]);
      const title = document.createElement('summary');
      title.textContent = milestone.name;
      details.append(title);
      addTaskControls(details, index);

      const rename = document.createElement('button');
      rename.type = 'button';
      rename.className = 'rename-milestone';
      rename.textContent = 'Rename';
      rename.setAttribute('aria-label', `Rename milestone ${milestone.name}`);
      rename.addEventListener('click', () => {
        renameIndex = index;
        renameField.value = milestone.name;
        renameStatus.textContent = '';
        renameDialog.showModal();
        renameField.select();
      });

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', `Remove milestone ${milestone.name}`);
      remove.addEventListener('click', () => {
        if (!window.confirm(`Remove milestone "${milestone.name}" and all of its tasks?`)) return;
        const milestones = plan.milestones.filter((_, position) => position !== index);
        if (save({ ...plan, milestones }, 'Milestone removed.')) {
          const openMilestones = milestoneOpenStates();
          openMilestones.splice(index, 1);
          renderMilestones(openMilestones);
          milestoneField.focus();
        }
      });
      const actions = document.createElement('div');
      actions.className = 'milestone-actions';
      actions.append(rename, remove);
      item.append(checkbox, details, actions);
      list.append(item);
    });
  }

  function addTaskControls(details, milestoneIndex) {
    const template = document.querySelector('#milestone-tasks');
    details.append(template.content.cloneNode(true));
    const taskList = details.querySelector('.task-list');
    const taskProgress = details.querySelector('.task-progress');
    const taskForm = details.querySelector('form');
    const taskField = taskForm.querySelector('input');

    function saveTasks(tasks, message) {
      const milestones = plan.milestones.slice();
      milestones[milestoneIndex] = { ...milestones[milestoneIndex], tasks };
      if (!save({ ...plan, milestones }, message)) return false;
      renderTasks();
      return true;
    }

    function renderTasks() {
      const tasks = plan.milestones[milestoneIndex].tasks ?? [];
      const completed = tasks.filter((task) => task.done).length;
      taskProgress.textContent = `${completed} of ${tasks.length} tasks complete`;
      taskList.replaceChildren();

      tasks.forEach((task, index) => {
        const item = document.createElement('li');
        const label = document.createElement('label');
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = task.done;
        checkbox.addEventListener('change', () => {
          const updated = tasks.slice();
          updated[index] = { ...task, done: checkbox.checked };
          if (saveTasks(updated, '')) {
            taskList.children[index].querySelector('input').focus();
          } else {
            checkbox.checked = task.done;
          }
        });
        label.append(checkbox, document.createTextNode(task.name));

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.setAttribute('aria-label', `Remove task ${task.name}`);
        remove.addEventListener('click', () => {
          if (!window.confirm(`Remove task "${task.name}"?`)) return;
          const updated = tasks.filter((_, position) => position !== index);
          if (saveTasks(updated, 'Task removed.')) taskField.focus();
        });
        item.append(label, remove);
        taskList.append(item);
      });
    }

    taskForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = taskField.value.trim();
      if (!name) {
        taskField.focus();
        return;
      }
      const tasks = plan.milestones[milestoneIndex].tasks ?? [];
      const task = { id: crypto.randomUUID(), name, done: false };
      if (saveTasks([...tasks, task], 'Task added.')) taskForm.reset();
      taskField.focus();
    });

    renderTasks();
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = nameField.value.trim();
    const goal = goalField.value.trim();
    if (!name) {
      status.textContent = 'Enter a project name.';
      nameField.focus();
      return;
    }
    if (save({
      ...plan,
      name,
      goal,
      targetDate: dateField.value,
    }, 'Project plan saved.')) title.textContent = plan.name;
  });

  milestoneForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = milestoneField.value.trim();
    if (!plan || !name) {
      status.textContent = 'Enter a milestone name.';
      milestoneField.focus();
      return;
    }
    const milestones = [...plan.milestones, { id: crypto.randomUUID(), name, done: false }];
    if (save({ ...plan, milestones }, 'Milestone added.')) {
      milestoneForm.reset();
      renderMilestones();
      milestoneField.focus();
    }
  });

  renderFolders();
  publishProjectTargets();
})();

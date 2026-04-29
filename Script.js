/**
 * FocusFlow – Smart Productivity Dashboard
 * Vanilla JS (ES6+) | Modular Architecture
 * ─────────────────────────────────────────
 * Modules:
 *   Storage   – LocalStorage CRUD
 *   Tasks     – Task model & operations
 *   UI        – DOM rendering
 *   Charts    – Chart.js integration
 *   Stats     – Productivity calculations
 *   Streak    – Daily streak tracking
 *   Clock     – Live clock
 *   Search    – Real-time filtering
 *   DragDrop  – Drag-and-drop reordering
 *   Notify    – Toast + Browser notifications
 *   Shortcuts – Keyboard shortcuts
 *   Export    – JSON / CSV export
 */

'use strict';

/* ═══════════════════════════════════════════
   STORAGE MODULE
   ═══════════════════════════════════════════ */
const Storage = (() => {
  const KEYS = {
    TASKS:  'ff_tasks',
    THEME:  'ff_theme',
    STREAK: 'ff_streak',
    LAST_ACTIVE: 'ff_last_active',
  };

  const get = (key) => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  };

  const set = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (e) { console.warn('Storage write failed:', e); }
  };

  const loadTasks    = ()       => get(KEYS.TASKS) || [];
  const saveTasks    = (tasks)  => set(KEYS.TASKS, tasks);
  const loadTheme    = ()       => get(KEYS.THEME) || 'dark';
  const saveTheme    = (t)      => set(KEYS.THEME, t);
  const loadStreak   = ()       => get(KEYS.STREAK) || { count: 0, lastDate: null };
  const saveStreak   = (s)      => set(KEYS.STREAK, s);
  const loadLastActive = ()     => get(KEYS.LAST_ACTIVE);
  const saveLastActive = (d)    => set(KEYS.LAST_ACTIVE, d);

  return { loadTasks, saveTasks, loadTheme, saveTheme, loadStreak, saveStreak, loadLastActive, saveLastActive };
})();


/* ═══════════════════════════════════════════
   TASKS MODULE
   ═══════════════════════════════════════════ */
const Tasks = (() => {
  let _tasks = Storage.loadTasks();

  /** Generate unique ID */
  const generateId = () => `task_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  /** Return a copy of all tasks */
  const getAll = () => [..._tasks];

  /** Add a new task */
  const addTask = ({ title, priority, category, deadline, notes }) => {
    const task = {
      id:        generateId(),
      title:     title.trim(),
      priority,
      category,
      deadline:  deadline || null,
      notes:     notes.trim(),
      completed: false,
      createdAt: new Date().toISOString(),
      order:     _tasks.length,
    };
    _tasks.push(task);
    Storage.saveTasks(_tasks);
    return task;
  };

  /** Delete a task by id */
  const deleteTask = (id) => {
    _tasks = _tasks.filter(t => t.id !== id);
    Storage.saveTasks(_tasks);
  };

  /** Update an existing task */
  const updateTask = (id, updates) => {
    const idx = _tasks.findIndex(t => t.id === id);
    if (idx === -1) return null;
    _tasks[idx] = { ..._tasks[idx], ...updates };
    Storage.saveTasks(_tasks);
    return _tasks[idx];
  };

  /** Toggle completion */
  const toggleComplete = (id) => {
    const task = _tasks.find(t => t.id === id);
    if (!task) return null;
    task.completed = !task.completed;
    task.completedAt = task.completed ? new Date().toISOString() : null;
    Storage.saveTasks(_tasks);
    return task;
  };

  /** Check if a task is overdue */
  const isOverdue = (task) => {
    if (!task.deadline || task.completed) return false;
    const deadline = new Date(task.deadline);
    deadline.setHours(23, 59, 59, 999);
    return deadline < new Date();
  };

  /** Check if deadline is within 24 hours */
  const isDueSoon = (task) => {
    if (!task.deadline || task.completed) return false;
    const deadline = new Date(task.deadline);
    deadline.setHours(23, 59, 59, 999);
    const diff = deadline - new Date();
    return diff > 0 && diff < 86400000; // 24h
  };

  /** Reorder by drag-drop */
  const reorder = (fromId, toId) => {
    const fromIdx = _tasks.findIndex(t => t.id === fromId);
    const toIdx   = _tasks.findIndex(t => t.id === toId);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;
    const [removed] = _tasks.splice(fromIdx, 1);
    _tasks.splice(toIdx, 0, removed);
    Storage.saveTasks(_tasks);
  };

  /** Get task by id */
  const getById = (id) => _tasks.find(t => t.id === id) || null;

  return { getAll, addTask, deleteTask, updateTask, toggleComplete, isOverdue, isDueSoon, reorder, getById };
})();


/* ═══════════════════════════════════════════
   STATS MODULE
   ═══════════════════════════════════════════ */
const Stats = (() => {
  const compute = (tasks) => {
    const total     = tasks.length;
    const completed = tasks.filter(t => t.completed).length;
    const pending   = total - completed;
    const score     = total === 0 ? 0 : Math.round((completed / total) * 100);

    const byCategory = {
      work:     tasks.filter(t => t.category === 'work').length,
      study:    tasks.filter(t => t.category === 'study').length,
      personal: tasks.filter(t => t.category === 'personal').length,
    };

    const overdue = tasks.filter(t => Tasks.isOverdue(t)).length;

    return { total, completed, pending, score, byCategory, overdue };
  };

  return { compute };
})();


/* ═══════════════════════════════════════════
   STREAK MODULE
   ═══════════════════════════════════════════ */
const Streak = (() => {
  const today = () => new Date().toISOString().split('T')[0];

  const update = () => {
    const streak = Storage.loadStreak();
    const t = today();
    const last = Storage.loadLastActive();

    if (last === t) return streak.count; // Already counted today

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yStr = yesterday.toISOString().split('T')[0];

    if (last === yStr) {
      // Consecutive day
      streak.count += 1;
    } else if (last !== t) {
      // Streak broken (unless first ever)
      streak.count = last ? 1 : 1;
    }

    streak.lastDate = t;
    Storage.saveStreak(streak);
    Storage.saveLastActive(t);
    return streak.count;
  };

  const get = () => {
    const streak = Storage.loadStreak();
    return streak.count || 0;
  };

  return { update, get };
})();


/* ═══════════════════════════════════════════
   NOTIFY MODULE
   ═══════════════════════════════════════════ */
const Notify = (() => {
  const toastStack = document.getElementById('toastStack');
  let toastCount = 0;

  /** Show an in-app toast */
  const toast = (message, type = 'info') => {
    if (toastCount > 4) return; // max stack
    toastCount++;

    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.innerHTML = `<span class="toast-dot"></span><span>${message}</span>`;
    toastStack.appendChild(el);

    setTimeout(() => {
      el.classList.add('hiding');
      el.addEventListener('animationend', () => { el.remove(); toastCount--; });
    }, 3200);
  };

  /** Request browser notification permission */
  const requestPermission = async () => {
    if ('Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
  };

  /** Fire a browser notification */
  const push = (title, body) => {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(title, { body, icon: '' });
    }
  };

  return { toast, requestPermission, push };
})();


/* ═══════════════════════════════════════════
   CHARTS MODULE
   ═══════════════════════════════════════════ */
const Charts = (() => {
  let doughnutChart = null;
  let barChart = null;

  const isDark = () => document.documentElement.getAttribute('data-theme') === 'dark';

  const colors = () => ({
    accent:   '#6366f1',
    pending:  isDark() ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)',
    text:     isDark() ? 'rgba(240,240,245,0.5)'  : 'rgba(15,15,20,0.45)',
    grid:     isDark() ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)',
    green:    '#22c55e',
    amber:    '#f59e0b',
    blue:     '#3b82f6',
    purple:   '#a855f7',
  });

  const initDoughnut = (stats) => {
    const ctx = document.getElementById('doughnutChart').getContext('2d');
    const c = colors();

    if (doughnutChart) doughnutChart.destroy();

    doughnutChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Completed', 'Pending'],
        datasets: [{
          data: [stats.completed, stats.pending],
          backgroundColor: [c.accent, c.pending],
          borderWidth: 0,
          hoverOffset: 4,
        }],
      },
      options: {
        cutout: '72%',
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isDark() ? '#16161f' : '#ffffff',
            borderColor: isDark() ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
            borderWidth: 1,
            titleColor: c.text,
            bodyColor: isDark() ? '#f0f0f5' : '#0f0f14',
            padding: 10,
            cornerRadius: 8,
          },
        },
        animation: { duration: 600, easing: 'easeInOutQuart' },
      },
    });
  };

  const initBar = (stats) => {
    const ctx = document.getElementById('barChart').getContext('2d');
    const c = colors();

    if (barChart) barChart.destroy();

    barChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ['Work', 'Study', 'Personal'],
        datasets: [{
          data: [stats.byCategory.work, stats.byCategory.study, stats.byCategory.personal],
          backgroundColor: [c.blue, c.purple, c.accent],
          borderRadius: 6,
          borderSkipped: false,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isDark() ? '#16161f' : '#ffffff',
            borderColor: isDark() ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
            borderWidth: 1,
            titleColor: c.text,
            bodyColor: isDark() ? '#f0f0f5' : '#0f0f14',
            padding: 10,
            cornerRadius: 8,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: { color: c.text, font: { family: "'DM Sans'", size: 12 } },
          },
          y: {
            beginAtZero: true,
            grid: { color: c.grid, drawBorder: false },
            border: { display: false },
            ticks: {
              color: c.text,
              font: { family: "'DM Mono'", size: 11 },
              stepSize: 1,
              precision: 0,
            },
          },
        },
        animation: { duration: 600 },
      },
    });
  };

  const update = (stats) => {
    if (!doughnutChart) {
      initDoughnut(stats);
    } else {
      doughnutChart.data.datasets[0].data = [stats.completed, stats.pending];
      doughnutChart.update('active');
    }

    if (!barChart) {
      initBar(stats);
    } else {
      barChart.data.datasets[0].data = [
        stats.byCategory.work,
        stats.byCategory.study,
        stats.byCategory.personal,
      ];
      barChart.update('active');
    }

    // Update center label
    document.getElementById('chartCenterPct').textContent = stats.score + '%';
  };

  const rebuild = (stats) => {
    initDoughnut(stats);
    initBar(stats);
    document.getElementById('chartCenterPct').textContent = stats.score + '%';
  };

  return { update, rebuild };
})();


/* ═══════════════════════════════════════════
   DRAG & DROP MODULE
   ═══════════════════════════════════════════ */
const DragDrop = (() => {
  let dragId  = null;
  let targetId = null;

  const init = () => {
    const list = document.getElementById('taskList');

    list.addEventListener('dragstart', (e) => {
      const item = e.target.closest('.task-item');
      if (!item) return;
      dragId = item.dataset.id;
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    list.addEventListener('dragend', (e) => {
      const item = e.target.closest('.task-item');
      if (item) item.classList.remove('dragging');
      document.querySelectorAll('.drag-target').forEach(el => el.classList.remove('drag-target'));
      list.classList.remove('drag-over');
      dragId = null; targetId = null;
    });

    list.addEventListener('dragover', (e) => {
      e.preventDefault();
      const item = e.target.closest('.task-item');
      document.querySelectorAll('.drag-target').forEach(el => el.classList.remove('drag-target'));
      if (item && item.dataset.id !== dragId) {
        item.classList.add('drag-target');
        targetId = item.dataset.id;
      }
      list.classList.add('drag-over');
    });

    list.addEventListener('dragleave', (e) => {
      if (!list.contains(e.relatedTarget)) {
        list.classList.remove('drag-over');
      }
    });

    list.addEventListener('drop', (e) => {
      e.preventDefault();
      list.classList.remove('drag-over');
      if (dragId && targetId && dragId !== targetId) {
        Tasks.reorder(dragId, targetId);
        UI.renderTasks();
      }
    });
  };

  return { init };
})();


/* ═══════════════════════════════════════════
   EXPORT MODULE
   ═══════════════════════════════════════════ */
const Export = (() => {
  const asJSON = () => {
    const tasks = Tasks.getAll();
    const blob  = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
    download(blob, 'focusflow-tasks.json');
  };

  const asCSV = () => {
    const tasks = Tasks.getAll();
    const headers = ['ID','Title','Priority','Category','Deadline','Completed','Notes','Created At'];
    const rows = tasks.map(t => [
      t.id, `"${t.title.replace(/"/g,'""')}"`, t.priority, t.category,
      t.deadline || '', t.completed, `"${(t.notes || '').replace(/"/g,'""')}"`, t.createdAt,
    ]);
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    download(blob, 'focusflow-tasks.csv');
  };

  const download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a   = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return { asJSON, asCSV };
})();


/* ═══════════════════════════════════════════
   UI MODULE (Main Renderer)
   ═══════════════════════════════════════════ */
const UI = (() => {
  // ── State ──────────────────────────────────
  let currentFilter   = 'all';
  let currentPriority = '';
  let searchQuery     = '';

  // ── Helpers ────────────────────────────────
  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const priorityLabel = (p) => ({ high: 'High', medium: 'Med', low: 'Low' }[p] || p);
  const categoryLabel = (c) => ({ work: '💼 Work', study: '📚 Study', personal: '👤 Personal' }[c] || c);

  // ── Render task list ────────────────────────
  const renderTasks = () => {
    const taskList   = document.getElementById('taskList');
    const emptyState = document.getElementById('emptyState');
    let tasks = Tasks.getAll();

    // Apply nav filter
    if (currentFilter === 'completed') {
      tasks = tasks.filter(t => t.completed);
    } else if (currentFilter === 'pending') {
      tasks = tasks.filter(t => !t.completed);
    } else if (['high','medium','low'].includes(currentFilter)) {
      tasks = tasks.filter(t => t.priority === currentFilter);
    } else if (['work','study','personal'].includes(currentFilter)) {
      tasks = tasks.filter(t => t.category === currentFilter);
    }

    // Apply chip filter
    if (currentPriority) tasks = tasks.filter(t => t.priority === currentPriority);

    // Apply search
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      tasks = tasks.filter(t =>
        t.title.toLowerCase().includes(q) ||
        (t.notes && t.notes.toLowerCase().includes(q)) ||
        t.category.toLowerCase().includes(q) ||
        t.priority.toLowerCase().includes(q)
      );
    }

    taskList.innerHTML = '';

    if (tasks.length === 0) {
      emptyState.style.display = 'flex';
    } else {
      emptyState.style.display = 'none';
      tasks.forEach((task, i) => {
        const item = createTaskItem(task);
        item.style.animationDelay = `${i * 0.04}s`;
        taskList.appendChild(item);
      });
    }
  };

  // ── Create task DOM element ─────────────────
  const createTaskItem = (task) => {
    const overdue = Tasks.isOverdue(task);
    const item = document.createElement('div');
    item.className = `task-item${task.completed ? ' completed' : ''}${overdue ? ' overdue' : ''}`;
    item.dataset.id = task.id;
    item.draggable = true;

    item.innerHTML = `
      <button class="task-checkbox${task.completed ? ' checked' : ''}" 
              data-id="${task.id}" 
              aria-label="${task.completed ? 'Mark incomplete' : 'Mark complete'}"
              title="${task.completed ? 'Mark incomplete' : 'Mark complete'}"></button>
      <div class="task-content">
        <div class="task-title">${escapeHTML(task.title)}</div>
        <div class="task-meta">
          <span class="task-badge badge-${task.priority}">${priorityLabel(task.priority)}</span>
          <span class="task-badge badge-${task.category}">${categoryLabel(task.category)}</span>
          ${task.deadline ? `
            <span class="task-deadline">
              <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
                <circle cx="5.5" cy="5.5" r="4.5" stroke="currentColor" stroke-width="1.2"/>
                <path d="M5.5 3V5.5L7 7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
              </svg>
              ${formatDate(task.deadline)}${overdue ? ' · Overdue' : ''}
            </span>` : ''}
        </div>
        ${task.notes ? `<div class="task-notes">${escapeHTML(task.notes)}</div>` : ''}
      </div>
      <div class="task-actions">
        <button class="task-action-btn edit" data-id="${task.id}" aria-label="Edit task" title="Edit">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M8.5 1.5L10.5 3.5L4 10H2V8L8.5 1.5Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/>
          </svg>
        </button>
        <button class="task-action-btn delete" data-id="${task.id}" aria-label="Delete task" title="Delete">
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
            <path d="M2 3H10M4 3V2H8V3M4.5 5V9M7.5 5V9M3 3L3.5 10H8.5L9 3" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
      </div>
    `;

    // Checkbox event
    item.querySelector('.task-checkbox').addEventListener('click', () => onToggle(task.id));

    // Edit event
    item.querySelector('.btn-edit, .task-action-btn.edit')?.addEventListener('click', () => openEditModal(task.id));
    item.querySelectorAll('.task-action-btn.edit').forEach(b => b.addEventListener('click', () => openEditModal(task.id)));

    // Delete event
    item.querySelectorAll('.task-action-btn.delete').forEach(b => b.addEventListener('click', () => onDelete(task.id)));

    return item;
  };

  // ── Escape HTML helper ──────────────────────
  const escapeHTML = (str) => {
    const d = document.createElement('div');
    d.appendChild(document.createTextNode(str));
    return d.innerHTML;
  };

  // ── Update stats row ────────────────────────
  const updateStats = () => {
    const stats = Stats.compute(Tasks.getAll());

    animateCount('statTotalVal',     stats.total);
    animateCount('statCompletedVal', stats.completed);
    animateCount('statPendingVal',   stats.pending);
    document.getElementById('statScoreVal').textContent = stats.score + '%';

    const fill = document.getElementById('scoreBarFill');
    const pct  = document.getElementById('scoreBarPct');
    fill.style.width = stats.score + '%';
    pct.textContent  = stats.score + '%';

    document.getElementById('streakVal').textContent = Streak.get();

    // Badges
    const all  = Tasks.getAll();
    document.getElementById('badge-all').textContent       = all.length;
    document.getElementById('badge-pending').textContent   = all.filter(t => !t.completed).length;
    document.getElementById('badge-completed').textContent = all.filter(t => t.completed).length;

    Charts.update(stats);
  };

  // ── Animate number counter ──────────────────
  const animateCount = (id, target) => {
    const el = document.getElementById(id);
    const start = parseInt(el.textContent) || 0;
    if (start === target) return;
    const diff = target - start;
    const steps = 20;
    let step = 0;
    const timer = setInterval(() => {
      step++;
      el.textContent = Math.round(start + (diff * step / steps));
      if (step >= steps) { el.textContent = target; clearInterval(timer); }
    }, 20);
  };

  // ── Toggle task complete ────────────────────
  const onToggle = (id) => {
    const task = Tasks.toggleComplete(id);
    updateStats();
    renderTasks();
    Streak.update();
    if (task.completed) {
      Notify.toast(`"${task.title.slice(0, 40)}" completed ✓`, 'success');
      Notify.push('Task completed!', task.title);
    }
  };

  // ── Delete task ─────────────────────────────
  const onDelete = (id) => {
    const task = Tasks.getById(id);
    Tasks.deleteTask(id);
    renderTasks();
    updateStats();
    Notify.toast(`Task deleted`, 'error');
  };

  // ── Open edit modal ─────────────────────────
  const openEditModal = (id) => {
    const task = Tasks.getById(id);
    if (!task) return;

    document.getElementById('editTaskId').value    = task.id;
    document.getElementById('taskTitle').value     = task.title;
    document.getElementById('taskPriority').value  = task.priority;
    document.getElementById('taskCategory').value  = task.category;
    document.getElementById('taskDeadline').value  = task.deadline || '';
    document.getElementById('taskNotes').value     = task.notes || '';
    document.getElementById('modalTitle').textContent = 'Edit Task';
    document.getElementById('charCount').textContent  = task.title.length;

    openModal();
  };

  // ── Open / close modal ──────────────────────
  const openModal = () => {
    document.getElementById('modalOverlay').classList.add('open');
    setTimeout(() => document.getElementById('taskTitle').focus(), 150);
  };

  const closeModal = () => {
    document.getElementById('modalOverlay').classList.remove('open');
    resetModal();
  };

  const resetModal = () => {
    document.getElementById('editTaskId').value   = '';
    document.getElementById('taskTitle').value    = '';
    document.getElementById('taskPriority').value = 'medium';
    document.getElementById('taskCategory').value = 'work';
    document.getElementById('taskDeadline').value = '';
    document.getElementById('taskNotes').value    = '';
    document.getElementById('modalTitle').textContent = 'New Task';
    document.getElementById('charCount').textContent  = '0';
  };

  // ── Save task (add or update) ───────────────
  const saveTask = () => {
    const title    = document.getElementById('taskTitle').value.trim();
    const priority = document.getElementById('taskPriority').value;
    const category = document.getElementById('taskCategory').value;
    const deadline = document.getElementById('taskDeadline').value;
    const notes    = document.getElementById('taskNotes').value;
    const editId   = document.getElementById('editTaskId').value;

    if (!title) {
      document.getElementById('taskTitle').focus();
      document.getElementById('taskTitle').style.borderColor = '#ef4444';
      setTimeout(() => document.getElementById('taskTitle').style.borderColor = '', 2000);
      Notify.toast('Please enter a task title', 'error');
      return;
    }

    if (editId) {
      Tasks.updateTask(editId, { title, priority, category, deadline, notes });
      Notify.toast('Task updated', 'info');
    } else {
      const task = Tasks.addTask({ title, priority, category, deadline, notes });
      Notify.toast(`Task added: "${title.slice(0, 35)}"`, 'success');
      Notify.push('New task added', title);

      // Check if due soon
      if (Tasks.isDueSoon(task)) {
        setTimeout(() => Notify.toast(`⚠️ "${title.slice(0,30)}" is due soon!`, 'warning'), 800);
      }
    }

    closeModal();
    renderTasks();
    updateStats();
  };

  // ── Set nav filter ──────────────────────────
  const setFilter = (filter) => {
    currentFilter = filter;

    document.querySelectorAll('.nav-item').forEach(b => {
      b.classList.toggle('active', b.dataset.filter === filter);
    });

    const labels = {
      all: 'All Tasks', pending: 'Pending', completed: 'Completed',
      high: 'High Priority', medium: 'Medium Priority', low: 'Low Priority',
      work: 'Work', study: 'Study', personal: 'Personal',
    };
    document.getElementById('currentView').textContent    = labels[filter] || 'All Tasks';
    document.getElementById('taskSectionTitle').textContent = labels[filter] || 'All Tasks';

    renderTasks();
  };

  // ── Set priority chip filter ────────────────
  const setPriorityChip = (priority) => {
    currentPriority = priority;
    document.querySelectorAll('.chip').forEach(c => {
      c.classList.toggle('active', c.dataset.priority === priority);
    });
    renderTasks();
  };

  // ── Set search query ────────────────────────
  const setSearch = (query) => {
    searchQuery = query;
    renderTasks();
  };

  // ── Toggle theme ────────────────────────────
  const toggleTheme = () => {
    const html    = document.documentElement;
    const isDark  = html.getAttribute('data-theme') === 'dark';
    const newTheme = isDark ? 'light' : 'dark';
    html.setAttribute('data-theme', newTheme);
    Storage.saveTheme(newTheme);
    document.getElementById('themeLabel').textContent = isDark ? 'Dark Mode' : 'Light Mode';

    // Rebuild charts for theme colors
    const stats = Stats.compute(Tasks.getAll());
    Charts.rebuild(stats);
  };

  // ── Toggle mobile sidebar ───────────────────
  const toggleSidebar = () => {
    const sidebar  = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    sidebar.classList.toggle('open');
    backdrop.classList.toggle('active');
  };

  return {
    renderTasks, updateStats, saveTask,
    setFilter, setPriorityChip, setSearch,
    openModal, closeModal, toggleTheme, toggleSidebar,
    openEditModal,
  };
})();


/* ═══════════════════════════════════════════
   CLOCK MODULE
   ═══════════════════════════════════════════ */
const Clock = (() => {
  const DAYS   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

  const tick = () => {
    const now = new Date();
    const h   = String(now.getHours()).padStart(2, '0');
    const m   = String(now.getMinutes()).padStart(2, '0');
    const s   = String(now.getSeconds()).padStart(2, '0');
    document.getElementById('clock').textContent = `${h}:${m}:${s}`;
    document.getElementById('clockDate').textContent =
      `${DAYS[now.getDay()]}, ${MONTHS[now.getMonth()]} ${now.getDate()}`;
  };

  const start = () => { tick(); setInterval(tick, 1000); };
  return { start };
})();


/* ═══════════════════════════════════════════
   DEADLINE CHECKER
   ═══════════════════════════════════════════ */
const DeadlineChecker = (() => {
  const check = () => {
    const tasks = Tasks.getAll().filter(t => !t.completed);
    tasks.forEach(task => {
      if (Tasks.isDueSoon(task)) {
        Notify.push('Task due soon!', task.title);
      }
    });
  };

  const start = () => {
    // Check once on load (after 2s), then every 30 min
    setTimeout(check, 2000);
    setInterval(check, 30 * 60 * 1000);
  };

  return { start };
})();


/* ═══════════════════════════════════════════
   KEYBOARD SHORTCUTS MODULE
   ═══════════════════════════════════════════ */
const Shortcuts = (() => {
  const init = () => {
    document.addEventListener('keydown', (e) => {
      const tag = document.activeElement.tagName;
      const isInput = ['INPUT','TEXTAREA','SELECT'].includes(tag);
      const modal = document.getElementById('modalOverlay');
      const isModalOpen = modal.classList.contains('open');

      // Escape
      if (e.key === 'Escape') {
        if (isModalOpen) { UI.closeModal(); return; }
        const hints = document.getElementById('shortcutsHint');
        if (hints.style.display !== 'none') { closeShortcuts(); return; }
      }

      if (isInput) return; // Don't fire shortcuts while typing

      // Cmd/Ctrl+K → focus search
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        document.getElementById('searchInput').focus();
        return;
      }

      switch (e.key) {
        case 'n': case 'N':
          e.preventDefault();
          UI.openModal();
          break;
        case 'd': case 'D':
          UI.toggleTheme();
          break;
        case 'e': case 'E':
          Export.asJSON();
          Notify.toast('Exported as JSON', 'info');
          break;
        case '?':
          toggleShortcuts();
          break;
      }
    });

    document.getElementById('closeShortcuts').addEventListener('click', closeShortcuts);
    document.getElementById('shortcutsOverlay').addEventListener('click', closeShortcuts);
  };

  const toggleShortcuts = () => {
    const hints = document.getElementById('shortcutsHint');
    const overlay = document.getElementById('shortcutsOverlay');
    const isVisible = hints.style.display !== 'none';
    hints.style.display   = isVisible ? 'none' : 'block';
    overlay.style.display = isVisible ? 'none' : 'block';
  };

  const closeShortcuts = () => {
    document.getElementById('shortcutsHint').style.display   = 'none';
    document.getElementById('shortcutsOverlay').style.display = 'none';
  };

  return { init };
})();


/* ═══════════════════════════════════════════
   EVENT LISTENERS (DOM Bindings)
   ═══════════════════════════════════════════ */
const bindEvents = () => {
  // ── Modal ───────────────────────────────────
  document.getElementById('openModal').addEventListener('click', UI.openModal);
  document.getElementById('closeModal').addEventListener('click', UI.closeModal);
  document.getElementById('cancelModal').addEventListener('click', UI.closeModal);
  document.getElementById('saveTask').addEventListener('click', UI.saveTask);

  // Close modal on overlay click
  document.getElementById('modalOverlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('modalOverlay')) UI.closeModal();
  });

  // Char count
  document.getElementById('taskTitle').addEventListener('input', (e) => {
    document.getElementById('charCount').textContent = e.target.value.length;
  });

  // Save on Enter in title field
  document.getElementById('taskTitle').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') UI.saveTask();
  });

  // ── Nav items ───────────────────────────────
  document.querySelectorAll('.nav-item[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      UI.setFilter(btn.dataset.filter);
      // On mobile, close sidebar
      if (window.innerWidth <= 768) UI.toggleSidebar();
    });
  });

  // ── Priority chips ──────────────────────────
  document.querySelectorAll('.chip[data-priority]').forEach(chip => {
    chip.addEventListener('click', () => UI.setPriorityChip(chip.dataset.priority));
  });

  // ── Search ──────────────────────────────────
  document.getElementById('searchInput').addEventListener('input', (e) => {
    UI.setSearch(e.target.value);
  });

  // ── Theme ───────────────────────────────────
  document.getElementById('themeToggle').addEventListener('click', UI.toggleTheme);

  // ── Sidebar (mobile) ────────────────────────
  document.getElementById('hamburger').addEventListener('click', UI.toggleSidebar);
  document.getElementById('sidebarClose').addEventListener('click', UI.toggleSidebar);

  // Create and append backdrop
  const backdrop = document.createElement('div');
  backdrop.className = 'sidebar-backdrop';
  backdrop.id = 'sidebarBackdrop';
  backdrop.addEventListener('click', UI.toggleSidebar);
  document.body.appendChild(backdrop);

  // ── Export ──────────────────────────────────
  document.getElementById('exportBtn').addEventListener('click', () => {
    Export.asJSON();
    Notify.toast('Tasks exported as JSON', 'info');
  });
};


/* ═══════════════════════════════════════════
   APP INIT
   ═══════════════════════════════════════════ */
const App = {
  init() {
    // Apply saved theme
    const savedTheme = Storage.loadTheme();
    document.documentElement.setAttribute('data-theme', savedTheme);
    document.getElementById('themeLabel').textContent =
      savedTheme === 'dark' ? 'Light Mode' : 'Dark Mode';

    // Seed demo tasks if first run
    if (Tasks.getAll().length === 0) {
      this.seedDemoTasks();
    }

    // Bind all DOM events
    bindEvents();

    // Initialize drag & drop
    DragDrop.init();

    // Start clock
    Clock.start();

    // Render initial state
    UI.renderTasks();
    UI.updateStats();

    // Init keyboard shortcuts
    Shortcuts.init();

    // Request notification permission
    Notify.requestPermission();

    // Start deadline checker
    DeadlineChecker.start();

    // Update streak
    Streak.update();
    document.getElementById('streakVal').textContent = Streak.get();

    console.log('%cFocusFlow loaded ✓', 'color:#6366f1;font-weight:600;font-size:14px');
  },

  seedDemoTasks() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + 7);
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const fmt = (d) => d.toISOString().split('T')[0];

    const demos = [
      { title: 'Review quarterly OKRs and update team dashboard', priority: 'high', category: 'work', deadline: fmt(tomorrow), notes: 'Include metrics from Q3 retrospective' },
      { title: 'Complete Chapter 4 of System Design course', priority: 'medium', category: 'study', deadline: fmt(nextWeek), notes: '' },
      { title: 'Weekly grocery run and meal prep for Monday', priority: 'low', category: 'personal', deadline: '', notes: '' },
      { title: 'Fix navigation bug on mobile breakpoint', priority: 'high', category: 'work', deadline: fmt(yesterday), notes: 'Reported by 3 users this week' },
      { title: 'Draft blog post: "Why I switched to async-first workflows"', priority: 'medium', category: 'personal', deadline: fmt(nextWeek), notes: '' },
    ];

    demos.forEach(d => Tasks.addTask(d));

    // Mark one complete
    const all = Tasks.getAll();
    if (all[2]) Tasks.toggleComplete(all[2].id);
  },
};

// Boot
document.addEventListener('DOMContentLoaded', () => App.init());
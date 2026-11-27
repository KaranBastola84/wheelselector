(function () {
  'use strict';

  const Grouping = window.WheelGrouping;

  const WHEEL_PALETTE = [
    '#2563eb',
    '#0ea5e9',
    '#10b981',
    '#f59e0b',
    '#ef4444',
    '#8b5cf6',
    '#ec4899',
    '#14b8a6',
    '#f97316',
    '#6366f1',
  ];

  const GROUP_ACCENTS = [
    '#2563eb',
    '#10b981',
    '#f59e0b',
    '#8b5cf6',
    '#ef4444',
    '#0ea5e9',
    '#ec4899',
    '#14b8a6',
  ];

  const state = {
    mode: 'names', // 'names' | 'numbers'
    preference: 'larger', // 'larger' | 'smaller'
    speed: 'normal', // 'normal' | 'fast'
    soundEnabled: true,
    projectorMode: false,
    excludedNumbers: new Set(),
    isSpinning: false,
    wheelAngle: 0,
    lastGroups: [],
    lastPlan: null,
    revealTimers: [],
    revealToken: 0,
  };

  // DOM references
  const appShell = document.getElementById('appShell');
  const studentCountBadge = document.getElementById('studentCountBadge');
  const tabNames = document.getElementById('tabNames');
  const tabNumbers = document.getElementById('tabNumbers');
  const panelNames = document.getElementById('panelNames');
  const panelNumbers = document.getElementById('panelNumbers');
  const slotCountInput = document.getElementById('slotCountInput');
  const fillSlotsBtn = document.getElementById('fillSlotsBtn');
  const sampleNamesBtn = document.getElementById('sampleNamesBtn');
  const namesTextarea = document.getElementById('namesTextarea');
  const lineGutter = document.getElementById('lineGutter');
  const totalNumbersInput = document.getElementById('totalNumbersInput');
  const numberChips = document.getElementById('numberChips');
  const clearAbsentBtn = document.getElementById('clearAbsentBtn');

  const minSizeInput = document.getElementById('minSizeInput');
  const maxSizeInput = document.getElementById('maxSizeInput');
  const minGroupsInput = document.getElementById('minGroupsInput');
  const maxGroupsInput = document.getElementById('maxGroupsInput');
  const presetDefaultBtn = document.getElementById('presetDefaultBtn');
  const prefLargerBtn = document.getElementById('prefLargerBtn');
  const prefSmallerBtn = document.getElementById('prefSmallerBtn');
  const speedFastBtn = document.getElementById('speedFastBtn');
  const speedNormalBtn = document.getElementById('speedNormalBtn');
  const speedLongBtn = document.getElementById('speedLongBtn');

  const SPIN_PRESETS = {
    fast: { duration: 2500, turns: 5 },
    normal: { duration: 5000, turns: 9 },
    long: { duration: 10000, turns: 14 },
  };
  const planBanner = document.getElementById('planBanner');
  const spinBtn = document.getElementById('spinBtn');

  const wheelCanvas = document.getElementById('wheelCanvas');
  const wheelStatus = document.getElementById('wheelStatus');
  const wheelCenterBtn = document.getElementById('wheelCenterBtn');
  const stageSpinBtn = document.getElementById('stageSpinBtn');
  const resultsCard = document.getElementById('resultsCard');
  const resultsMeta = document.getElementById('resultsMeta');
  const groupsGrid = document.getElementById('groupsGrid');
  const revealAllBtn = document.getElementById('revealAllBtn');
  const copyBtn = document.getElementById('copyBtn');
  const printBtn = document.getElementById('printBtn');
  const clearResultsBtn = document.getElementById('clearResultsBtn');

  const soundToggleBtn = document.getElementById('soundToggleBtn');
  const projectorToggleBtn = document.getElementById('projectorToggleBtn');
  const resetBtn = document.getElementById('resetBtn');

  let audioCtx = null;

  function ensureAudioContext() {
    if (!state.soundEnabled) return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playTickSound() {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(680, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(220, ctx.currentTime + 0.03);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.035);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.04);
    } catch (_) {
      // Ignore Web Audio restrictions
    }
  }

  function playGroupFormSound(index) {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const notes = [392.0, 440.0, 493.88, 523.25, 587.33, 659.25];
      const freq = notes[index % notes.length];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.055, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch (_) {
      // Ignore Web Audio restrictions
    }
  }

  function playFinishChime() {
    const ctx = ensureAudioContext();
    if (!ctx) return;
    try {
      const notes = [523.25, 659.25, 783.99];
      notes.forEach((freq, idx) => {
        const start = ctx.currentTime + idx * 0.07;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.08, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.26);
      });
    } catch (_) {
      // Ignore Web Audio restrictions
    }
  }

  function parseOptionalPositiveInt(inputEl) {
    const raw = inputEl.value.trim();
    if (raw === '') return null;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1) return NaN;
    return n;
  }

  function getActiveStudents() {
    if (state.mode === 'names') {
      return Grouping.parseStudentNames(namesTextarea.value);
    }
    const count = Number(totalNumbersInput.value);
    if (!Number.isInteger(count) || count < 1) return [];
    const capped = Math.min(count, 200);
    return Grouping.generateNumberedStudents(capped, state.excludedNumbers);
  }

  function getCurrentPlan(students) {
    const minSize = Number(minSizeInput.value);
    const maxSize = Number(maxSizeInput.value);
    const minGroups = parseOptionalPositiveInt(minGroupsInput);
    const maxGroups = parseOptionalPositiveInt(maxGroupsInput);

    if (Number.isNaN(minGroups) || Number.isNaN(maxGroups)) {
      return {
        valid: false,
        reason: 'Optional group count limits must be whole numbers ≥ 1.',
      };
    }

    return Grouping.computeGroupPlan({
      totalStudents: students.length,
      minSize,
      maxSize,
      minGroups,
      maxGroups,
      preference: state.preference,
    });
  }

  function updateLineGutter() {
    const lineCount = Math.max(1, namesTextarea.value.split(/\r?\n/).length);
    const lines = [];
    for (let i = 1; i <= lineCount; i++) {
      lines.push(String(i));
    }
    lineGutter.textContent = lines.join('\n');
    lineGutter.scrollTop = namesTextarea.scrollTop;
  }

  function renderNumberChips() {
    const rawCount = Number(totalNumbersInput.value);
    const count = Number.isInteger(rawCount) ? Math.max(0, Math.min(rawCount, 200)) : 0;

    // Prune excluded numbers beyond count
    for (const num of Array.from(state.excludedNumbers)) {
      if (num > count) state.excludedNumbers.delete(num);
    }

    numberChips.innerHTML = '';
    const fragment = document.createDocumentFragment();
    for (let i = 1; i <= count; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'num-chip' + (state.excludedNumbers.has(i) ? ' absent' : '');
      btn.textContent = String(i);
      btn.title = state.excludedNumbers.has(i) ? `Include #${i}` : `Mark #${i} absent`;
      btn.addEventListener('click', () => {
        if (state.isSpinning) return;
        if (state.excludedNumbers.has(i)) {
          state.excludedNumbers.delete(i);
        } else {
          state.excludedNumbers.add(i);
        }
        renderNumberChips();
        refreshAll();
      });
      fragment.appendChild(btn);
    }
    numberChips.appendChild(fragment);
    clearAbsentBtn.classList.toggle('hidden', state.excludedNumbers.size === 0);
  }

  function drawWheel(students, angleRadians) {
    const ctx = wheelCanvas.getContext('2d');
    const size = wheelCanvas.width;
    const cx = size / 2;
    const cy = size / 2;
    const radius = size / 2 - 14;

    ctx.clearRect(0, 0, size, size);

    if (students.length === 0) {
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Add students to load wheel', cx, cy - 58);
      return;
    }

    const n = students.length;
    const sliceAngle = (Math.PI * 2) / n;

    // Outer subtle rim
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();

    for (let i = 0; i < n; i++) {
      const start = angleRadians + i * sliceAngle - Math.PI / 2;
      const end = start + sliceAngle;
      const color = WHEEL_PALETTE[i % WHEEL_PALETTE.length];

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, radius, start, end);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      ctx.lineWidth = n > 40 ? 1 : 2;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.stroke();

      // Label
      if (n <= 80) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(start + sliceAngle / 2);
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';

        const fontSize = n <= 16 ? 15 : n <= 34 ? 12.5 : n <= 55 ? 10 : 8.5;
        ctx.font = `700 ${fontSize}px system-ui, sans-serif`;

        const label = students[i].length > 14 ? students[i].slice(0, 13) + '…' : students[i];
        ctx.fillText(label, radius - 14, 0);
        ctx.restore();
      }
    }
  }

  function refreshAll() {
    const students = getActiveStudents();
    const count = students.length;
    studentCountBadge.textContent = `${count} ${count === 1 ? 'student' : 'students'}`;

    const plan = getCurrentPlan(students);

    planBanner.classList.remove('valid', 'invalid', 'empty');
    if (count === 0) {
      planBanner.classList.add('empty');
      planBanner.textContent = plan.reason;
    } else if (plan.valid) {
      planBanner.classList.add('valid');
      planBanner.textContent = `✓ ${plan.summary}`;
    } else {
      planBanner.classList.add('invalid');
      planBanner.textContent = `✕ ${plan.reason}`;
    }

    const canChoosePref = plan.valid && plan.hasChoice;
    prefLargerBtn.disabled = !canChoosePref || state.isSpinning;
    prefSmallerBtn.disabled = !canChoosePref || state.isSpinning;

    const canSpin = plan.valid && !state.isSpinning;
    spinBtn.disabled = !canSpin;
    wheelCenterBtn.disabled = !canSpin;
    stageSpinBtn.disabled = !canSpin;

    if (!state.isSpinning) {
      if (count === 0) {
        wheelStatus.textContent = 'Enter students on the left to load the wheel.';
      } else if (plan.valid) {
        wheelStatus.textContent = `Ready to spin ${plan.summary}.`;
      } else {
        wheelStatus.textContent = plan.reason;
      }
      drawWheel(students, state.wheelAngle);
    }
  }

  function cancelGroupReveal() {
    state.revealToken += 1;
    while (state.revealTimers.length > 0) {
      clearTimeout(state.revealTimers.pop());
    }
  }

  function createGroupCard(group, idx, animateMembers) {
    const card = document.createElement('article');
    card.className = 'group-card';
    card.style.setProperty('--accent', GROUP_ACCENTS[idx % GROUP_ACCENTS.length]);

    const head = document.createElement('div');
    head.className = 'group-card-head';

    const title = document.createElement('h3');
    title.textContent = group.name;

    const pill = document.createElement('span');
    pill.className = 'group-size-pill';
    pill.textContent = `${group.members.length} ${group.members.length === 1 ? 'member' : 'members'}`;

    head.appendChild(title);
    head.appendChild(pill);

    const list = document.createElement('ol');
    list.className = 'group-members';
    group.members.forEach((member, mIdx) => {
      const li = document.createElement('li');
      li.textContent = member;
      if (animateMembers) {
        li.style.animationDelay = `${Math.min(mIdx * 35, 210)}ms`;
      }
      list.appendChild(li);
    });

    card.appendChild(head);
    card.appendChild(list);
    return { card, pill, list };
  }

  function finishGroupsDisplay(plan) {
    revealAllBtn.classList.add('hidden');
    resultsMeta.textContent = `${plan.summary} • Shuffled fairly in memory`;
    wheelStatus.textContent = `Done! Formed ${plan.groupCount} fair ${plan.groupCount === 1 ? 'group' : 'groups'}.`;
  }

  function renderAllGroupsImmediately(groups, plan) {
    cancelGroupReveal();
    groupsGrid.innerHTML = '';
    const fragment = document.createDocumentFragment();
    groups.forEach((group, idx) => {
      fragment.appendChild(createGroupCard(group, idx, false).card);
    });
    groupsGrid.appendChild(fragment);
    finishGroupsDisplay(plan);
    playFinishChime();
  }

  function renderGroups(groups, plan) {
    cancelGroupReveal();
    groupsGrid.innerHTML = '';
    resultsCard.classList.remove('hidden');
    stageSpinBtn.classList.remove('hidden');

    if (groups.length === 0) {
      finishGroupsDisplay(plan);
      return;
    }

    // Intentionally deliberate pace: 2.5s–3.0s per group
    const speedDelayMap = { fast: 2500, normal: 2800, long: 3000 };
    const groupDurationMs = speedDelayMap[state.speed] || 2800;
    const openPause = 350;
    const endPause = 450;
    const fillSpan = Math.max(400, groupDurationMs - openPause - endPause);

    const token = state.revealToken;
    revealAllBtn.classList.toggle('hidden', groups.length <= 1);
    resultsMeta.textContent = `Forming groups one by one… • ${plan.summary}`;

    if (typeof resultsCard.scrollIntoView === 'function') {
      resultsCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }

    function scheduleTimer(fn, delayMs) {
      const id = setTimeout(() => {
        if (token !== state.revealToken) return;
        fn();
      }, delayMs);
      state.revealTimers.push(id);
    }

    groups.forEach((group, idx) => {
      const groupStartMs = idx * groupDurationMs;

      scheduleTimer(() => {
        const emptyGroup = { ...group, members: [] };
        const { card, pill, list } = createGroupCard(emptyGroup, idx, false);
        card.classList.add('is-forming');
        pill.textContent = `0 / ${group.members.length}`;
        groupsGrid.appendChild(card);

        resultsMeta.textContent = `Forming ${group.name} (${idx + 1} of ${groups.length})… • ${plan.summary}`;
        wheelStatus.textContent = `Forming ${group.name} (${idx + 1}/${groups.length})…`;

        const memberInterval = Math.floor(fillSpan / Math.max(1, group.members.length));
        group.members.forEach((member, mIdx) => {
          scheduleTimer(() => {
            const li = document.createElement('li');
            li.textContent = member;
            list.appendChild(li);
            pill.textContent = `${mIdx + 1} / ${group.members.length}`;
            playTickSound();
          }, openPause + mIdx * memberInterval);
        });

        scheduleTimer(() => {
          card.classList.remove('is-forming');
          card.classList.add('is-complete');
          pill.textContent = `${group.members.length} ${group.members.length === 1 ? 'member' : 'members'}`;

          if (idx < groups.length - 1) {
            playGroupFormSound(idx);
          } else {
            playFinishChime();
            finishGroupsDisplay(plan);
          }
        }, groupDurationMs - endPause);
      }, groupStartMs);
    });
  }

  function setControlsDisabled(disabled) {
    tabNames.disabled = disabled;
    tabNumbers.disabled = disabled;
    namesTextarea.disabled = disabled;
    slotCountInput.disabled = disabled;
    fillSlotsBtn.disabled = disabled;
    sampleNamesBtn.disabled = disabled;
    totalNumbersInput.disabled = disabled;
    clearAbsentBtn.disabled = disabled;
    minSizeInput.disabled = disabled;
    maxSizeInput.disabled = disabled;
    minGroupsInput.disabled = disabled;
    maxGroupsInput.disabled = disabled;
    presetDefaultBtn.disabled = disabled;
    speedFastBtn.disabled = disabled;
    speedNormalBtn.disabled = disabled;
    speedLongBtn.disabled = disabled;
    resetBtn.disabled = disabled;
    clearResultsBtn.disabled = disabled;
  }

  function easeOutSlowEnd(t) {
    const inv = 1 - t;
    return 0.55 * (1 - Math.pow(inv, 4)) + 0.45 * (1 - Math.pow(inv, 5));
  }

  function getSliceUnderPointer(angleRadians, count) {
    const twoPi = Math.PI * 2;
    const sliceAngle = twoPi / count;
    const pointerAngle = (((-angleRadians) % twoPi) + twoPi) % twoPi;
    return Math.floor(pointerAngle / sliceAngle) % count;
  }

  function spinAndFormGroups() {
    if (state.isSpinning) return;
    const students = getActiveStudents();
    const plan = getCurrentPlan(students);
    if (!plan.valid) return;

    cancelGroupReveal();
    ensureAudioContext();
    state.isSpinning = true;
    setControlsDisabled(true);
    refreshAll();

    const preset = SPIN_PRESETS[state.speed] || SPIN_PRESETS.normal;
    const duration = preset.duration;
    const startAngle = state.wheelAngle;
    const randomOffset = (Grouping.cryptoRandomInt(360) * Math.PI) / 180;
    const totalDelta = preset.turns * Math.PI * 2 + randomOffset;
    const startTime = performance.now();

    let lastPointerIdx = getSliceUnderPointer(startAngle, students.length);
    wheelStatus.textContent = `Spinning (${duration / 1000}s)...`;

    function frame(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);
      const eased = easeOutSlowEnd(t);
      const currentAngle = startAngle + totalDelta * eased;

      state.wheelAngle = currentAngle;
      drawWheel(students, currentAngle);

      const pointerIdx = getSliceUnderPointer(currentAngle, students.length);
      if (pointerIdx !== lastPointerIdx) {
        lastPointerIdx = pointerIdx;
        if (t < 0.995) playTickSound();
      }
      if (t > 0.45) {
        wheelStatus.textContent = `Slowing down… passing ${students[pointerIdx]}`;
      }

      if (t < 1) {
        requestAnimationFrame(frame);
        return;
      }

      state.wheelAngle = currentAngle % (Math.PI * 2);
      state.isSpinning = false;
      setControlsDisabled(false);

      const groups = Grouping.buildGroups(students, plan);
      state.lastGroups = groups;
      state.lastPlan = plan;
      refreshAll();
      renderGroups(groups, plan);
    }

    requestAnimationFrame(frame);
  }

  function switchMode(mode) {
    if (state.isSpinning) return;
    state.mode = mode;
    const isNames = mode === 'names';
    tabNames.classList.toggle('active', isNames);
    tabNumbers.classList.toggle('active', !isNames);
    tabNames.setAttribute('aria-selected', String(isNames));
    tabNumbers.setAttribute('aria-selected', String(!isNames));
    panelNames.classList.toggle('hidden', !isNames);
    panelNumbers.classList.toggle('hidden', isNames);

    if (!isNames) {
      renderNumberChips();
    }
    refreshAll();
  }

  // Event bindings
  tabNames.addEventListener('click', () => switchMode('names'));
  tabNumbers.addEventListener('click', () => switchMode('numbers'));

  namesTextarea.addEventListener('input', () => {
    updateLineGutter();
    refreshAll();
  });

  namesTextarea.addEventListener('scroll', () => {
    lineGutter.scrollTop = namesTextarea.scrollTop;
  });

  fillSlotsBtn.addEventListener('click', () => {
    const n = Number(slotCountInput.value);
    if (!Number.isInteger(n) || n < 1 || n > 200) {
      slotCountInput.focus();
      return;
    }
    const lines = [];
    for (let i = 1; i <= n; i++) {
      lines.push(`Student ${i}`);
    }
    namesTextarea.value = lines.join('\n');
    updateLineGutter();
    refreshAll();
  });

  sampleNamesBtn.addEventListener('click', () => {
    const sample = [
      'Aarav', 'Ananya', 'Bikash', 'Bibek', 'Charu', 'Dipesh',
      'Esha', 'Gaurav', 'Hina', 'Ishan', 'Jiya', 'Kiran',
      'Laxmi', 'Manish', 'Nisha', 'Omkar', 'Priya', 'Pratik',
      'Riya', 'Rohan', 'Sita', 'Suman', 'Tara', 'Umesh',
      'Varun', 'Yash', 'Zara', 'Kabir', 'Meera', 'Nabin',
    ];
    namesTextarea.value = sample.join('\n');
    updateLineGutter();
    refreshAll();
  });

  totalNumbersInput.addEventListener('input', () => {
    renderNumberChips();
    refreshAll();
  });

  clearAbsentBtn.addEventListener('click', () => {
    state.excludedNumbers.clear();
    renderNumberChips();
    refreshAll();
  });

  [minSizeInput, maxSizeInput, minGroupsInput, maxGroupsInput].forEach((el) => {
    el.addEventListener('input', refreshAll);
  });

  presetDefaultBtn.addEventListener('click', () => {
    minSizeInput.value = '4';
    maxSizeInput.value = '5';
    minGroupsInput.value = '';
    maxGroupsInput.value = '';
    state.preference = 'larger';
    prefLargerBtn.classList.add('active');
    prefSmallerBtn.classList.remove('active');
    refreshAll();
  });

  [prefLargerBtn, prefSmallerBtn].forEach((btn) => {
    btn.addEventListener('click', () => {
      state.preference = btn.dataset.pref;
      prefLargerBtn.classList.toggle('active', state.preference === 'larger');
      prefSmallerBtn.classList.toggle('active', state.preference === 'smaller');
      refreshAll();
    });
  });

  const speedButtons = [speedFastBtn, speedNormalBtn, speedLongBtn];
  speedButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.speed = btn.dataset.speed;
      speedButtons.forEach((b) => b.classList.toggle('active', b.dataset.speed === state.speed));
    });
  });

  spinBtn.addEventListener('click', spinAndFormGroups);
  wheelCenterBtn.addEventListener('click', spinAndFormGroups);
  stageSpinBtn.addEventListener('click', spinAndFormGroups);

  soundToggleBtn.addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    soundToggleBtn.textContent = state.soundEnabled ? 'Sound: On' : 'Sound: Off';
    soundToggleBtn.setAttribute('aria-pressed', String(state.soundEnabled));
  });

  projectorToggleBtn.addEventListener('click', () => {
    state.projectorMode = !state.projectorMode;
    appShell.classList.toggle('projector-mode', state.projectorMode);
    projectorToggleBtn.setAttribute('aria-pressed', String(state.projectorMode));
    projectorToggleBtn.textContent = state.projectorMode ? 'Show Controls' : 'Projector View';
  });

  function clearFormedGroups() {
    cancelGroupReveal();
    state.lastGroups = [];
    state.lastPlan = null;
    resultsCard.classList.add('hidden');
    stageSpinBtn.classList.add('hidden');
    revealAllBtn.classList.add('hidden');
    groupsGrid.innerHTML = '';
    resultsMeta.textContent = '';
  }

  revealAllBtn.addEventListener('click', () => {
    if (state.lastGroups.length === 0 || !state.lastPlan) return;
    renderAllGroupsImmediately(state.lastGroups, state.lastPlan);
  });

  resetBtn.addEventListener('click', () => {
    if (state.isSpinning) return;
    namesTextarea.value = '';
    slotCountInput.value = '';
    totalNumbersInput.value = '30';
    state.excludedNumbers.clear();
    clearFormedGroups();
    updateLineGutter();
    renderNumberChips();
    refreshAll();
  });

  clearResultsBtn.addEventListener('click', () => {
    if (state.isSpinning) return;
    clearFormedGroups();
    refreshAll();
  });

  copyBtn.addEventListener('click', async () => {
    if (state.lastGroups.length === 0) return;
    const text = state.lastGroups
      .map((g) => `${g.name} (${g.members.length}):\n${g.members.map((m, i) => `  ${i + 1}. ${m}`).join('\n')}`)
      .join('\n\n');

    try {
      await navigator.clipboard.writeText(text);
      const original = copyBtn.textContent;
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = original;
      }, 1500);
    } catch (_) {
      window.prompt('Copy the formed groups:', text);
    }
  });

  printBtn.addEventListener('click', () => {
    window.print();
  });

  // Initial render
  updateLineGutter();
  renderNumberChips();
  refreshAll();
})();

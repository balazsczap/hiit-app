(() => {
  'use strict';

  const STORAGE_KEY = 'hiit_trainer_config_v1';
  const RING_CIRCUMFERENCE = 2 * Math.PI * 116; // r = 116 in SVG

  const PRESETS = {
    classic: {
      workSec: 30,
      restSec: 15,
      exercises: 6,
      supersets: 6,
      supersetRestSec: 60,
      startupSec: 10,
    },
    tabata: {
      workSec: 20,
      restSec: 10,
      exercises: 8,
      supersets: 1,
      supersetRestSec: 60,
      startupSec: 10,
    },
    endurance: {
      workSec: 40,
      restSec: 20,
      exercises: 5,
      supersets: 4,
      supersetRestSec: 60,
      startupSec: 10,
    },
  };

  // DOM References
  const el = {
    body: document.body,
    setupView: document.getElementById('setup-view'),
    workoutView: document.getElementById('workout-view'),
    completeView: document.getElementById('complete-view'),

    // Setup inputs
    workSec: document.getElementById('work-sec'),
    restSec: document.getElementById('rest-sec'),
    exercises: document.getElementById('exercises-count'),
    supersets: document.getElementById('supersets-count'),
    supersetRestSec: document.getElementById('superset-rest-sec'),
    startupSec: document.getElementById('startup-sec'),
    soundEnabled: document.getElementById('sound-enabled'),
    volumeSlider: document.getElementById('volume-slider'),

    presetsList: document.getElementById('presets-list'),
    testSoundBtn: document.getElementById('test-sound-btn'),
    summaryTotalTime: document.getElementById('summary-total-time'),
    summaryWorkTime: document.getElementById('summary-work-time'),
    summaryIntervals: document.getElementById('summary-intervals'),
    startBtn: document.getElementById('start-btn'),

    // Workout view
    backToSetupBtn: document.getElementById('back-to-setup-btn'),
    elapsedRemaining: document.getElementById('elapsed-remaining'),
    muteBtn: document.getElementById('mute-btn'),
    overallProgressBar: document.querySelector('.overall-progress'),
    overallProgressFill: document.getElementById('overall-progress-fill'),
    phaseBadge: document.getElementById('phase-badge'),
    curSuperset: document.getElementById('cur-superset'),
    totSuperset: document.getElementById('tot-superset'),
    curExercise: document.getElementById('cur-exercise'),
    totExercise: document.getElementById('tot-exercise'),
    ringProgress: document.getElementById('ring-progress'),
    timerDisplay: document.getElementById('timer-display'),
    timerSublabel: document.getElementById('timer-sublabel'),
    upNextText: document.getElementById('up-next-text'),
    prevBtn: document.getElementById('prev-btn'),
    playPauseBtn: document.getElementById('play-pause-btn'),
    nextBtn: document.getElementById('next-btn'),
    restartBtn: document.getElementById('restart-btn'),

    // Complete view
    completeSummary: document.getElementById('complete-summary'),
    repeatBtn: document.getElementById('repeat-btn'),
    doneSetupBtn: document.getElementById('done-setup-btn'),
  };

  const sound = new window.SoundEngine();

  // Application state
  let config = loadConfig();
  let timeline = [];
  let totalDurationSec = 0;
  let phaseIndex = 0;
  let remainingMs = 0;
  let phaseEndTime = 0;
  let isRunning = false;
  let isWorkoutActive = false;
  let lastBeepSec = null;
  let rafId = null;
  let fallbackIntervalId = null;
  let wakeLock = null;

  /**
   * Pure timeline builder: turns config into a flat list of timed phases.
   * Note: Superset rest replaces the short exercise rest after the final exercise of a superset.
   */
  function buildTimeline(cfg) {
    const phases = [];

    if (cfg.startupSec > 0) {
      phases.push({
        type: 'startup',
        badge: 'GET READY',
        sublabel: 'Prepare for Exercise 1',
        duration: cfg.startupSec,
        superset: 1,
        exercise: 1,
      });
    }

    for (let s = 1; s <= cfg.supersets; s++) {
      for (let e = 1; e <= cfg.exercises; e++) {
        phases.push({
          type: 'work',
          badge: 'WORK',
          sublabel: `Superset ${s} · Exercise ${e}`,
          duration: cfg.workSec,
          superset: s,
          exercise: e,
        });

        const isLastExerciseInSuperset = e === cfg.exercises;
        if (!isLastExerciseInSuperset && cfg.restSec > 0) {
          phases.push({
            type: 'rest',
            badge: 'REST',
            sublabel: `Catch your breath`,
            duration: cfg.restSec,
            superset: s,
            exercise: e,
          });
        }
      }

      const isLastSuperset = s === cfg.supersets;
      if (!isLastSuperset && cfg.supersetRestSec > 0) {
        phases.push({
          type: 'superset-rest',
          badge: 'SUPERSET REST',
          sublabel: `Superset ${s} complete!`,
          duration: cfg.supersetRestSec,
          superset: s,
          exercise: cfg.exercises,
        });
      }
    }

    return phases;
  }

  function formatTime(totalSeconds) {
    const sec = Math.max(0, Math.ceil(totalSeconds));
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const rem = sec % 60;
    const mm = String(mins).padStart(2, '0');
    const ss = String(rem).padStart(2, '0');
    return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function formatShortDuration(sec) {
    if (sec >= 60 && sec % 60 === 0) return `${sec / 60}m`;
    if (sec >= 60) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
    return `${sec}s`;
  }

  function clampInt(value, min, max, fallback) {
    const parsed = parseInt(value, 10);
    if (Number.isNaN(parsed)) return fallback;
    return Math.max(min, Math.min(max, parsed));
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          workSec: clampInt(parsed.workSec, 5, 600, PRESETS.classic.workSec),
          restSec: clampInt(parsed.restSec, 0, 300, PRESETS.classic.restSec),
          exercises: clampInt(parsed.exercises, 1, 50, PRESETS.classic.exercises),
          supersets: clampInt(parsed.supersets, 1, 30, PRESETS.classic.supersets),
          supersetRestSec: clampInt(parsed.supersetRestSec, 0, 600, PRESETS.classic.supersetRestSec),
          startupSec: clampInt(parsed.startupSec, 0, 60, PRESETS.classic.startupSec),
          soundEnabled: parsed.soundEnabled !== false,
          volume: typeof parsed.volume === 'number' ? Math.max(0, Math.min(100, parsed.volume)) : 80,
        };
      }
    } catch (_) {
      // Ignore storage errors
    }
    return {
      ...PRESETS.classic,
      soundEnabled: true,
      volume: 80,
    };
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (_) {
      // Ignore storage errors
    }
  }

  function syncInputsFromConfig() {
    el.workSec.value = config.workSec;
    el.restSec.value = config.restSec;
    el.exercises.value = config.exercises;
    el.supersets.value = config.supersets;
    el.supersetRestSec.value = config.supersetRestSec;
    el.startupSec.value = config.startupSec;
    el.soundEnabled.checked = config.soundEnabled;
    el.volumeSlider.value = config.volume;

    sound.setEnabled(config.soundEnabled);
    sound.setVolume(config.volume / 100);
    updateMuteButton();
    updatePresetHighlight();
    updateSetupSummary();
  }

  function readConfigFromInputs() {
    config.workSec = clampInt(el.workSec.value, 5, 600, 30);
    config.restSec = clampInt(el.restSec.value, 0, 300, 15);
    config.exercises = clampInt(el.exercises.value, 1, 50, 6);
    config.supersets = clampInt(el.supersets.value, 1, 30, 6);
    config.supersetRestSec = clampInt(el.supersetRestSec.value, 0, 600, 60);
    config.startupSec = clampInt(el.startupSec.value, 0, 60, 10);
    config.soundEnabled = el.soundEnabled.checked;
    config.volume = clampInt(el.volumeSlider.value, 0, 100, 80);

    sound.setEnabled(config.soundEnabled);
    sound.setVolume(config.volume / 100);
    saveConfig();
    updateMuteButton();
    updatePresetHighlight();
    updateSetupSummary();
  }

  function updatePresetHighlight() {
    const chips = el.presetsList.querySelectorAll('.chip');
    chips.forEach((chip) => {
      const key = chip.dataset.preset;
      const p = PRESETS[key];
      const matches =
        p &&
        p.workSec === config.workSec &&
        p.restSec === config.restSec &&
        p.exercises === config.exercises &&
        p.supersets === config.supersets &&
        p.supersetRestSec === config.supersetRestSec &&
        p.startupSec === config.startupSec;
      chip.classList.toggle('active', Boolean(matches));
    });
  }

  function updateSetupSummary() {
    const preview = buildTimeline(config);
    const totalSec = preview.reduce((sum, p) => sum + p.duration, 0);
    const workSec = config.workSec * config.exercises * config.supersets;
    const totalIntervals = config.exercises * config.supersets;

    el.summaryTotalTime.textContent = formatTime(totalSec);
    el.summaryWorkTime.textContent = formatTime(workSec);
    el.summaryIntervals.textContent = String(totalIntervals);
  }

  function updateMuteButton() {
    el.muteBtn.textContent = config.soundEnabled && config.volume > 0 ? '🔊' : '🔇';
    el.muteBtn.setAttribute(
      'aria-label',
      config.soundEnabled ? 'Mute sound' : 'Unmute sound'
    );
  }

  // Wake Lock management (keeps mobile screens awake during workouts)
  async function acquireWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      if (!wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => {
          wakeLock = null;
        });
      }
    } catch (_) {
      // Ignore if rejected (e.g., low battery mode)
    }
  }

  async function releaseWakeLock() {
    if (wakeLock) {
      try {
        await wakeLock.release();
      } catch (_) {
        // Ignore
      }
      wakeLock = null;
    }
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && isRunning) {
      acquireWakeLock();
    }
  });

  // View switching
  function showView(viewName) {
    el.setupView.classList.toggle('hidden', viewName !== 'setup');
    el.workoutView.classList.toggle('hidden', viewName !== 'workout');
    el.completeView.classList.toggle('hidden', viewName !== 'complete');

    if (viewName === 'setup') {
      el.body.dataset.phase = 'idle';
      document.title = 'HIIT Trainer — balazs.czap.club';
    } else if (viewName === 'complete') {
      el.body.dataset.phase = 'done';
      document.title = 'Workout Complete! — HIIT Trainer';
    }
  }

  // Workout lifecycle
  function startWorkout() {
    sound.unlock();
    readConfigFromInputs();
    timeline = buildTimeline(config);
    if (timeline.length === 0) return;

    totalDurationSec = timeline.reduce((sum, p) => sum + p.duration, 0);
    isWorkoutActive = true;
    el.totSuperset.textContent = String(config.supersets);
    el.totExercise.textContent = String(config.exercises);

    showView('workout');
    enterPhase(0, timeline[0].type === 'work');
    resumeTimer();
  }

  function enterPhase(index, playCue = true) {
    phaseIndex = index;
    const phase = timeline[phaseIndex];
    remainingMs = phase.duration * 1000;
    lastBeepSec = null;

    if (isRunning) {
      phaseEndTime = performance.now() + remainingMs;
    }

    el.body.dataset.phase = phase.type;
    el.phaseBadge.textContent = phase.badge;
    el.timerSublabel.textContent = phase.sublabel;
    el.curSuperset.textContent = String(phase.superset);
    el.curExercise.textContent = String(phase.exercise);

    // Update "Up Next" preview
    const next = timeline[phaseIndex + 1];
    if (!next) {
      el.upNextText.textContent = 'Workout Complete 🎉';
    } else if (next.type === 'work') {
      el.upNextText.textContent = `Work — ${formatShortDuration(next.duration)} (Ex ${next.exercise}/${config.exercises})`;
    } else if (next.type === 'rest') {
      el.upNextText.textContent = `Rest — ${formatShortDuration(next.duration)}`;
    } else if (next.type === 'superset-rest') {
      el.upNextText.textContent = `Superset Rest — ${formatShortDuration(next.duration)}`;
    } else {
      el.upNextText.textContent = `${next.badge} — ${formatShortDuration(next.duration)}`;
    }

    el.prevBtn.disabled = phaseIndex === 0;

    if (playCue) {
      if (phase.type === 'work') {
        sound.playWorkStart();
      } else if (phase.type === 'rest') {
        sound.playRestStart();
      } else if (phase.type === 'superset-rest') {
        sound.playSupersetRestStart();
      }
    }

    renderTimerVisuals();
  }

  function resumeTimer() {
    if (isRunning || !isWorkoutActive) return;
    sound.unlock();
    isRunning = true;
    phaseEndTime = performance.now() + remainingMs;
    el.playPauseBtn.textContent = 'Pause';
    acquireWakeLock();
    startTickLoops();
  }

  function pauseTimer() {
    if (!isRunning) return;
    remainingMs = Math.max(0, phaseEndTime - performance.now());
    isRunning = false;
    el.playPauseBtn.textContent = 'Resume';
    stopTickLoops();
    releaseWakeLock();
    renderTimerVisuals();
  }

  function stopWorkout() {
    isRunning = false;
    isWorkoutActive = false;
    stopTickLoops();
    releaseWakeLock();
  }

  function finishWorkout() {
    stopWorkout();
    sound.playComplete();
    const totalIntervals = config.exercises * config.supersets;
    el.completeSummary.textContent = `You completed ${config.supersets} ${
      config.supersets === 1 ? 'superset' : 'supersets'
    } (${totalIntervals} work intervals) in ${formatTime(totalDurationSec)}.`;
    showView('complete');
  }

  function startTickLoops() {
    stopTickLoops();
    const loop = () => {
      if (!isRunning) return;
      tick();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
    // Fallback interval ensures audio cues still trigger reliably if tab throttles rAF
    fallbackIntervalId = setInterval(() => {
      if (isRunning) tick();
    }, 150);
  }

  function stopTickLoops() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (fallbackIntervalId !== null) {
      clearInterval(fallbackIntervalId);
      fallbackIntervalId = null;
    }
  }

  function tick() {
    const now = performance.now();
    remainingMs = phaseEndTime - now;

    if (remainingMs <= 0) {
      const nextIndex = phaseIndex + 1;
      if (nextIndex >= timeline.length) {
        finishWorkout();
        return;
      }
      // Preserve sub-frame precision across phase boundaries
      const overshoot = -remainingMs;
      enterPhase(nextIndex, true);
      remainingMs = Math.max(0, timeline[phaseIndex].duration * 1000 - overshoot);
      phaseEndTime = now + remainingMs;
      renderTimerVisuals();
      return;
    }

    // 3-beat countdown cues at 3, 2, 1 seconds remaining
    const displaySec = Math.ceil(remainingMs / 1000);
    if (displaySec <= 3 && displaySec >= 1 && displaySec !== lastBeepSec) {
      lastBeepSec = displaySec;
      sound.playCountdownBeat(displaySec);
      el.timerDisplay.classList.remove('pulse');
      // Force reflow for pulse animation
      void el.timerDisplay.offsetWidth;
      el.timerDisplay.classList.add('pulse');
    }

    renderTimerVisuals();
  }

  function getTotalRemainingSec() {
    let futureSec = 0;
    for (let i = phaseIndex + 1; i < timeline.length; i++) {
      futureSec += timeline[i].duration;
    }
    return futureSec + remainingMs / 1000;
  }

  function renderTimerVisuals() {
    const phase = timeline[phaseIndex];
    if (!phase) return;

    const displaySec = Math.ceil(remainingMs / 1000);
    const formatted = formatTime(displaySec);
    el.timerDisplay.textContent = formatted;
    document.title = `${formatted} · ${phase.badge} — HIIT Trainer`;

    // Ring progress (smoothly empties as time runs down)
    const phaseDurationMs = Math.max(1, phase.duration * 1000);
    const progress = Math.max(0, Math.min(1, remainingMs / phaseDurationMs));
    const offset = RING_CIRCUMFERENCE * (1 - progress);
    el.ringProgress.style.strokeDasharray = String(RING_CIRCUMFERENCE);
    el.ringProgress.style.strokeDashoffset = String(offset);

    // Overall progress bar & remaining time
    const totalRemSec = getTotalRemainingSec();
    const overallPct =
      totalDurationSec > 0
        ? Math.max(0, Math.min(100, ((totalDurationSec - totalRemSec) / totalDurationSec) * 100))
        : 0;
    el.overallProgressFill.style.width = `${overallPct.toFixed(2)}%`;
    el.overallProgressBar.setAttribute('aria-valuenow', String(Math.round(overallPct)));
    el.elapsedRemaining.textContent = `Remaining: ${formatTime(totalRemSec)}`;
  }

  // Event Listeners
  // Stepper +/- buttons
  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetInput = document.getElementById(btn.dataset.target);
      const delta = parseInt(btn.dataset.delta, 10);
      const min = parseInt(targetInput.min, 10);
      const max = parseInt(targetInput.max, 10);
      const current = parseInt(targetInput.value, 10) || 0;
      const nextVal = Math.max(min, Math.min(max, current + delta));
      targetInput.value = String(nextVal);
      readConfigFromInputs();
    });
  });

  // Direct input edits
  [
    el.workSec,
    el.restSec,
    el.exercises,
    el.supersets,
    el.supersetRestSec,
    el.startupSec,
  ].forEach((input) => {
    input.addEventListener('change', () => {
      readConfigFromInputs();
      syncInputsFromConfig();
    });
    input.addEventListener('input', () => {
      // Live summary update while typing without clamping mid-keystroke
      const tempCfg = {
        workSec: clampInt(el.workSec.value, 1, 600, config.workSec),
        restSec: clampInt(el.restSec.value, 0, 300, config.restSec),
        exercises: clampInt(el.exercises.value, 1, 50, config.exercises),
        supersets: clampInt(el.supersets.value, 1, 30, config.supersets),
        supersetRestSec: clampInt(el.supersetRestSec.value, 0, 600, config.supersetRestSec),
        startupSec: clampInt(el.startupSec.value, 0, 60, config.startupSec),
      };
      const preview = buildTimeline(tempCfg);
      const totalSec = preview.reduce((s, p) => s + p.duration, 0);
      el.summaryTotalTime.textContent = formatTime(totalSec);
      el.summaryWorkTime.textContent = formatTime(
        tempCfg.workSec * tempCfg.exercises * tempCfg.supersets
      );
      el.summaryIntervals.textContent = String(tempCfg.exercises * tempCfg.supersets);
    });
  });

  // Presets
  el.presetsList.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const preset = PRESETS[chip.dataset.preset];
    if (!preset) return;
    config = { ...config, ...preset };
    saveConfig();
    syncInputsFromConfig();
  });

  // Audio settings
  el.soundEnabled.addEventListener('change', readConfigFromInputs);
  el.volumeSlider.addEventListener('input', readConfigFromInputs);
  el.testSoundBtn.addEventListener('click', () => {
    sound.setVolume(config.volume / 100);
    sound.playTestSequence();
  });

  // Start / Workout Controls
  el.startBtn.addEventListener('click', startWorkout);

  el.playPauseBtn.addEventListener('click', () => {
    if (isRunning) pauseTimer();
    else resumeTimer();
  });

  el.prevBtn.addEventListener('click', () => {
    if (!isWorkoutActive) return;
    if (phaseIndex > 0) {
      enterPhase(phaseIndex - 1, false);
    } else {
      enterPhase(0, false);
    }
  });

  el.nextBtn.addEventListener('click', () => {
    if (!isWorkoutActive) return;
    if (phaseIndex + 1 < timeline.length) {
      enterPhase(phaseIndex + 1, false);
    } else {
      finishWorkout();
    }
  });

  el.restartBtn.addEventListener('click', () => {
    if (!isWorkoutActive) return;
    enterPhase(0, false);
    if (!isRunning) resumeTimer();
  });

  el.backToSetupBtn.addEventListener('click', () => {
    stopWorkout();
    showView('setup');
  });

  el.muteBtn.addEventListener('click', () => {
    config.soundEnabled = !config.soundEnabled;
    el.soundEnabled.checked = config.soundEnabled;
    sound.setEnabled(config.soundEnabled);
    saveConfig();
    updateMuteButton();
  });

  // Complete screen actions
  el.repeatBtn.addEventListener('click', startWorkout);
  el.doneSetupBtn.addEventListener('click', () => showView('setup'));

  // Desktop keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (!isWorkoutActive) return;
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (isRunning) pauseTimer();
      else resumeTimer();
    } else if (e.code === 'ArrowRight' || e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      el.nextBtn.click();
    } else if (e.code === 'ArrowLeft' || e.key === 'p' || e.key === 'P') {
      e.preventDefault();
      el.prevBtn.click();
    } else if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      el.muteBtn.click();
    }
  });

  // Initialize
  syncInputsFromConfig();
  showView('setup');
})();

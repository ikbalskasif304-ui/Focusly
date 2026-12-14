/* =========================================================
   FOCUSLY — ADVANCED FOCUS TIMER
   File: js/timer.js

   Features:
   - Pomodoro Timer
   - Custom Focus Timer
   - Short and Long Breaks
   - Circular Countdown Clock
   - Start / Pause / Resume / Reset
   - Subject Selection
   - Timestamp-based Timer Persistence
   - Study Session Tracking
   - Focus Mode
   - Browser Notification
   - Session History
========================================================= */

(function () {
    "use strict";

    const STORAGE = window.FocuslyStorage;

    const CONFIG = {
        focus: 25,
        shortBreak: 5,
        longBreak: 15,
        longBreakInterval: 4,
        defaultCustomMinutes: 45
    };

    const state = {
        initialized: false,
        mode: "focus",
        status: "idle",

        durationSeconds: CONFIG.focus * 60,
        remainingSeconds: CONFIG.focus * 60,

        startedAt: null,
        endAt: null,
        pausedAt: null,

        selectedSubjectId: "",
        sessionCount: 0,
        completedFocusSessions: 0,

        customMinutes: CONFIG.defaultCustomMinutes,

        interval: null,
        notificationPermission: "default"
    };

    const $ = (selector, parent = document) =>
        parent.querySelector(selector);

    const $$ = (selector, parent = document) =>
        [...parent.querySelectorAll(selector)];

    /* =====================================================
       UTILITIES
    ===================================================== */

    function createId() {
        return `session_${Date.now()}_${Math.random()
            .toString(36).slice(2, 8)}`;
    }

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function formatTime(seconds) {
        const total = Math.max(0, Math.ceil(seconds));

        const hours = Math.floor(total / 3600);
        const minutes = Math.floor((total % 3600) / 60);
        const remainingSeconds = total % 60;

        const pad = number => String(number).padStart(2, "0");

        if (hours > 0) {
            return `${pad(hours)}:${pad(minutes)}:${pad(remainingSeconds)}`;
        }

        return `${pad(minutes)}:${pad(remainingSeconds)}`;
    }

    function formatDuration(seconds) {
        const minutes = Math.floor(seconds / 60);
        const hours = Math.floor(minutes / 60);
        const remainingMinutes = minutes % 60;

        if (hours > 0) {
            return `${hours}h ${remainingMinutes}m`;
        }

        return `${minutes} min`;
    }

    function notify(message, type = "success") {
        if (window.FocuslyApp?.showToast) {
            window.FocuslyApp.showToast(message, type);
            return;
        }

        if (typeof window.showToast === "function") {
            window.showToast(message, type);
            return;
        }

        console.log(`[Focusly ${type}] ${message}`);
    }

    function safeParse(value, fallback = null) {
        try {
            return JSON.parse(value);
        } catch {
            return fallback;
        }
    }

    function getLocalDateKey(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
    }

    /* =====================================================
       TIMER PERSISTENCE
    ===================================================== */

    const TIMER_KEY = "focusly_timer_state";

    function saveTimerState() {
        if (!STORAGE) return;

        const data = {
            mode: state.mode,
            status: state.status,

            durationSeconds: state.durationSeconds,
            remainingSeconds: state.remainingSeconds,

            startedAt: state.startedAt,
            endAt: state.endAt,
            pausedAt: state.pausedAt,

            selectedSubjectId: state.selectedSubjectId,

            sessionCount: state.sessionCount,
            completedFocusSessions: state.completedFocusSessions,

            customMinutes: state.customMinutes,

            savedAt: Date.now()
        };

        STORAGE.set("timer", data);

        try {
            localStorage.setItem(
                TIMER_KEY,
                JSON.stringify(data)
            );
        } catch (error) {
            console.warn("Could not save timer state.", error);
        }
    }

    function loadTimerState() {
        let saved = STORAGE?.get("timer");

        if (!saved || typeof saved !== "object") {
            saved = safeParse(
                localStorage.getItem(TIMER_KEY),
                null
            );
        }

        if (!saved || typeof saved !== "object") {
            return;
        }

        const validModes = ["focus", "shortBreak", "longBreak", "custom"];
        const validStatuses = ["idle", "running", "paused", "completed"];

        state.mode = validModes.includes(saved.mode)
            ? saved.mode
            : "focus";

        state.status = validStatuses.includes(saved.status)
            ? saved.status
            : "idle";

        state.durationSeconds = clamp(
            Number(saved.durationSeconds) || CONFIG.focus * 60,
            60,
            12 * 60 * 60
        );

        state.remainingSeconds = clamp(
            Number(saved.remainingSeconds) || state.durationSeconds,
            0,
            state.durationSeconds
        );

        state.startedAt = saved.startedAt || null;
        state.endAt = saved.endAt || null;
        state.pausedAt = saved.pausedAt || null;

        state.selectedSubjectId =
            saved.selectedSubjectId || "";

        state.sessionCount = Math.max(
            0,
            Number(saved.sessionCount) || 0
        );

        state.completedFocusSessions = Math.max(
            0,
            Number(saved.completedFocusSessions) || 0
        );

        state.customMinutes = clamp(
            Number(saved.customMinutes) || CONFIG.defaultCustomMinutes,
            1,
            720
        );

        if (state.status === "running" && state.endAt) {
            state.remainingSeconds = Math.max(
                0,
                Math.ceil((state.endAt - Date.now()) / 1000)
            );
        }

        if (state.remainingSeconds <= 0 && state.status === "running") {
            state.status = "completed";
            state.endAt = null;
        }
    }

    /* =====================================================
       SUBJECTS
    ===================================================== */

    function getSubjects() {
        const subjects = STORAGE?.get("subjects") || [];

        if (!Array.isArray(subjects)) return [];

        return subjects.filter(subject => !subject.archived);
    }

    function getSelectedSubject() {
        return getSubjects().find(
            subject => subject.id === state.selectedSubjectId
        ) || null;
    }

    function renderSubjectOptions() {
        const select = $("#focus-subject-select");

        if (!select) return;

        const subjects = getSubjects();

        const currentValue = state.selectedSubjectId;

        select.innerHTML = `
            <option value="">Choose a subject</option>

            ${subjects.map(subject => `
                <option value="${escapeHTML(subject.id)}">
                    ${escapeHTML(subject.name)}
                </option>
            `).join("")}
        `;

        select.value = subjects.some(
            subject => subject.id === currentValue
        ) ? currentValue : "";

        state.selectedSubjectId = select.value;
    }

    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);
    }

    /* =====================================================
       AUDIO
    ===================================================== */

    let audioContext = null;

    function playSound(frequency = 660, duration = 0.18) {
        try {
            const AudioContext =
                window.AudioContext || window.webkitAudioContext;

            if (!AudioContext) return;

            if (!audioContext) {
                audioContext = new AudioContext();
            }

            if (audioContext.state === "suspended") {
                audioContext.resume();
            }

            const oscillator = audioContext.createOscillator();
            const gain = audioContext.createGain();

            oscillator.type = "sine";
            oscillator.frequency.value = frequency;

            gain.gain.setValueAtTime(
                0.12,
                audioContext.currentTime
            );

            gain.gain.exponentialRampToValueAtTime(
                0.001,
                audioContext.currentTime + duration
            );

            oscillator.connect(gain);
            gain.connect(audioContext.destination);

            oscillator.start();
            oscillator.stop(
                audioContext.currentTime + duration
            );
        } catch (error) {
            console.warn("Timer sound unavailable.", error);
        }
    }

    function playCompletionSound() {
        playSound(660, 0.2);

        setTimeout(() => playSound(880, 0.2), 250);
        setTimeout(() => playSound(990, 0.3), 500);
    }

    /* =====================================================
       NOTIFICATIONS
    ===================================================== */

    async function requestNotificationPermission() {
        if (!("Notification" in window)) {
            return false;
        }

        if (Notification.permission === "granted") {
            state.notificationPermission = "granted";
            return true;
        }

        if (Notification.permission === "denied") {
            state.notificationPermission = "denied";
            return false;
        }

        try {
            const permission = await Notification.requestPermission();

            state.notificationPermission = permission;

            return permission === "granted";
        } catch {
            return false;
        }
    }

    function sendNotification(title, body) {
        if (
            !("Notification" in window) ||
            Notification.permission !== "granted"
        ) {
            return;
        }

        try {
            new Notification(title, {
                body,
                tag: "focusly-timer",
                icon: "assets/images/icon.png"
            });
        } catch (error) {
            console.warn("Notification unavailable.", error);
        }
    }

    /* =====================================================
       TIMER MODES
    ===================================================== */

    function getModeDuration(mode) {
        switch (mode) {
            case "focus":
                return CONFIG.focus * 60;

            case "shortBreak":
                return CONFIG.shortBreak * 60;

            case "longBreak":
                return CONFIG.longBreak * 60;

            case "custom":
                return state.customMinutes * 60;

            default:
                return CONFIG.focus * 60;
        }
    }

    function getModeLabel() {
        const labels = {
            focus: "Focus Session",
            shortBreak: "Short Break",
            longBreak: "Long Break",
            custom: "Custom Focus"
        };

        return labels[state.mode] || "Focus Session";
    }

    function setMode(mode) {
        if (!["focus", "shortBreak", "longBreak", "custom"].includes(mode)) {
            return;
        }

        if (state.status === "running") {
            notify("Pause or finish the current timer first.", "error");
            return;
        }

        state.mode = mode;
        state.durationSeconds = getModeDuration(mode);
        state.remainingSeconds = state.durationSeconds;

        state.startedAt = null;
        state.endAt = null;
        state.pausedAt = null;
        state.status = "idle";

        updateInterface();
        saveTimerState();
    }

    /* =====================================================
       TIMER CONTROLS
    ===================================================== */

    async function start() {
        if (state.status === "running") return;

        if (state.remainingSeconds <= 0) {
            state.remainingSeconds = state.durationSeconds;
        }

        if (state.mode === "focus" || state.mode === "custom") {
            if (!state.selectedSubjectId) {
                notify("Please select a subject before starting.", "error");
                $("#focus-subject-select")?.focus();
                return false;
            }
        }

        await requestNotificationPermission();

        const now = Date.now();

        if (state.status === "paused") {
            state.endAt = now + state.remainingSeconds * 1000;
        } else {
            state.startedAt = now;
            state.endAt = now + state.remainingSeconds * 1000;
        }

        state.pausedAt = null;
        state.status = "running";

        saveTimerState();

        startTicker();
        updateInterface();

        playSound(520, 0.12);

        return true;
    }

    function pause() {
        if (state.status !== "running") return;

        state.remainingSeconds = Math.max(
            0,
            Math.ceil((state.endAt - Date.now()) / 1000)
        );

        state.status = "paused";
        state.pausedAt = Date.now();
        state.endAt = null;

        stopTicker();

        saveTimerState();
        updateInterface();

        playSound(420, 0.12);
    }

    function resume() {
        if (state.status !== "paused") return;
        start();
    }

    function reset() {
        stopTicker();

        state.status = "idle";
        state.remainingSeconds = state.durationSeconds;

        state.startedAt = null;
        state.endAt = null;
        state.pausedAt = null;

        saveTimerState();
        updateInterface();

        playSound(440, 0.1);
    }

    function stop() {
        stopTicker();

        state.status = "idle";
        state.remainingSeconds = state.durationSeconds;

        state.startedAt = null;
        state.endAt = null;
        state.pausedAt = null;

        saveTimerState();
        updateInterface();
    }

    function startTicker() {
        stopTicker();

        tick();

        state.interval = setInterval(tick, 250);
    }

    function stopTicker() {
        if (state.interval) {
            clearInterval(state.interval);
            state.interval = null;
        }
    }

    function tick() {
        if (state.status !== "running") return;

        state.remainingSeconds = Math.max(
            0,
            Math.ceil((state.endAt - Date.now()) / 1000)
        );

        updateClock();

        if (state.remainingSeconds <= 0) {
            completeTimer();
        }
    }

    /* =====================================================
       SESSION SAVING
    ===================================================== */

    function saveCompletedSession() {
        if (!STORAGE) return false;

        const subject = getSelectedSubject();

        if (!subject) {
            console.warn("No subject selected for this session.");
            return false;
        }

        const actualSeconds = state.durationSeconds;

        const session = {
            id: createId(),

            subjectId: subject.id,
            subjectName: subject.name,

            type: "focus",
            mode: state.mode,

            durationMinutes: Math.floor(actualSeconds / 60),
            studyMinutes: Math.floor(actualSeconds / 60),

            startedAt: state.startedAt,
            completedAt: new Date().toISOString(),

            date: getLocalDateKey(),
            completed: true
        };

        try {
            if (typeof STORAGE.saveStudySession === "function") {
                STORAGE.saveStudySession(session);
            } else {
                const sessions = STORAGE.get("studySessions") || [];
                sessions.push(session);
                STORAGE.set("studySessions", sessions);
            }

            return true;
        } catch (error) {
            console.error("Could not save study session.", error);
            notify("Session could not be saved.", "error");
            return false;
        }
    }

    /* =====================================================
       COMPLETION
    ===================================================== */

    function completeTimer() {
        if (state.status !== "running") return;

        stopTicker();

        const completedMode = state.mode;

        state.remainingSeconds = 0;
        state.status = "completed";
        state.endAt = null;

        let message = "Timer completed!";

        if (completedMode === "focus" || completedMode === "custom") {
            const saved = saveCompletedSession();

            if (saved) {
                state.sessionCount++;
                state.completedFocusSessions++;
                message = "Great work! Your focus session has been saved.";
            } else {
                message = "Timer completed, but the study session was not saved.";
            }
        } else {
            message = "Break completed! Ready to focus again?";
        }

        saveTimerState();
        updateInterface();

        playCompletionSound();

        sendNotification(
            "Focusly Timer Complete",
            message
        );

        notify(message);

        dispatchTimerEvent("completed");
    }

    function dispatchTimerEvent(eventName) {
        document.dispatchEvent(
            new CustomEvent(`focusly:timer:${eventName}`, {
                detail: {
                    mode: state.mode,
                    status: state.status,
                    subjectId: state.selectedSubjectId
                }
            })
        );
    }

    /* =====================================================
       AUTO NEXT SESSION
    ===================================================== */

    function startNextSession() {
        if (state.status !== "completed") return;

        if (state.mode === "focus" || state.mode === "custom") {
            const isLongBreak =
                state.completedFocusSessions > 0 &&
                state.completedFocusSessions %
                    CONFIG.longBreakInterval === 0;

            setMode(isLongBreak ? "longBreak" : "shortBreak");
        } else {
            setMode("focus");
        }
    }

    /* =====================================================
       CIRCULAR CLOCK
    ===================================================== */

    function updateClock() {
        const clock = $("#focus-timer-display");
        const progress = $("#focus-timer-progress");
        const modeLabel = $("#focus-timer-mode");
        const statusLabel = $("#focus-timer-status");

        const timeText = formatTime(state.remainingSeconds);

        if (clock) {
            clock.textContent = timeText;
        }

        if (modeLabel) {
            modeLabel.textContent = getModeLabel();
        }

        if (statusLabel) {
            statusLabel.textContent =
                state.status === "running"
                    ? "Stay focused"
                    : state.status === "paused"
                        ? "Timer paused"
                        : state.status === "completed"
                            ? "Session completed"
                            : "Ready when you are";
        }

        if (progress) {
            const circumference = 2 * Math.PI * 115;

            const ratio = state.durationSeconds > 0
                ? state.remainingSeconds / state.durationSeconds
                : 0;

            progress.style.strokeDasharray = circumference;
            progress.style.strokeDashoffset =
                circumference * (1 - ratio);
        }

        document.title =
            state.status === "running"
                ? `${timeText} — Focusly`
                : "Focusly — Study Timer";
    }

    /* =====================================================
       BUTTON STATES
    ===================================================== */

    function updateButtons() {
        const startButton = $("#focus-start-button");
        const pauseButton = $("#focus-pause-button");
        const resetButton = $("#focus-reset-button");
        const nextButton = $("#focus-next-button");

        if (startButton) {
            startButton.hidden =
                state.status === "running";
        }

        if (pauseButton) {
            pauseButton.hidden =
                state.status !== "running";
        }

        if (resetButton) {
            resetButton.disabled =
                state.status === "idle";
        }

        if (nextButton) {
            nextButton.hidden =
                state.status !== "completed";
        }

        $$("[data-timer-mode]").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.timerMode === state.mode
            );

            button.setAttribute(
                "aria-pressed",
                button.dataset.timerMode === state.mode
                    ? "true"
                    : "false"
            );
        });

        const customInput = $("#focus-custom-minutes");

        if (customInput) {
            customInput.disabled =
                state.status === "running";
        }

        const subjectSelect = $("#focus-subject-select");

        if (subjectSelect) {
            subjectSelect.disabled =
                state.status === "running";
        }
    }

    function updateInterface() {
        updateClock();
        updateButtons();
        updateDailyStats();
    }

    /* =====================================================
       DAILY STATISTICS
    ===================================================== */

    function getTodaySessions() {
        if (!STORAGE) return [];

        const sessions = STORAGE.get("studySessions") || [];
        const today = getLocalDateKey();

        if (!Array.isArray(sessions)) return [];

        return sessions.filter(session => {
            const sessionDate =
                session.date ||
                (session.completedAt
                    ? getLocalDateKey(new Date(session.completedAt))
                    : "");

            return sessionDate === today;
        });
    }

    function updateDailyStats() {
        const sessions = getTodaySessions();

        const totalMinutes = sessions.reduce(
            (total, session) => {
                const minutes = Number(
                    session.durationMinutes ??
                    session.studyMinutes ??
                    0
                );

                return total + (
                    Number.isFinite(minutes) ? minutes : 0
                );
            },
            0
        );

        const minutesElement = $("#focus-today-minutes");
        const sessionsElement = $("#focus-today-sessions");

        if (minutesElement) {
            minutesElement.textContent =
                formatDuration(totalMinutes * 60);
        }

        if (sessionsElement) {
            sessionsElement.textContent = sessions.length;
        }
    }

    /* =====================================================
       FOCUS MODE
    ===================================================== */

    function toggleFocusMode() {
        document.body.classList.toggle("focus-mode");

        const enabled =
            document.body.classList.contains("focus-mode");

        const button = $("#focus-mode-button");

        if (button) {
            button.textContent = enabled
                ? "Exit Focus Mode"
                : "Enter Focus Mode";
        }

        dispatchTimerEvent("focusmode");
    }

    /* =====================================================
       UI STYLES
    ===================================================== */

    function injectStyles() {
        if ($("#focusly-timer-styles")) return;

        const style = document.createElement("style");
        style.id = "focusly-timer-styles";

        style.textContent = `
            .fs-timer {
                width: 100%;
                max-width: 900px;
                margin: 0 auto;
                text-align: center;
            }

            .fs-timer-header {
                margin-bottom: 25px;
            }

            .fs-timer-header h2 {
                font-size: clamp(23px, 4vw, 32px);
                margin: 0 0 8px;
            }

            .fs-timer-header p {
                color: var(--text-muted, #7b8494);
                margin: 0;
            }

            .fs-timer-modes {
                display: flex;
                justify-content: center;
                flex-wrap: wrap;
                gap: 9px;
                margin: 24px 0;
            }

            .fs-timer-mode {
                padding: 10px 16px;
                border: 1px solid var(--border-color, #e5e7eb);
                border-radius: 12px;
                background: var(--card-bg, #fff);
                color: inherit;
                cursor: pointer;
                font: inherit;
            }

            .fs-timer-mode.active {
                background: var(--primary, #5146E5);
                color: white;
                border-color: var(--primary, #5146E5);
            }

            .fs-timer-clock-card {
                padding: 28px 15px;
                border: 1px solid var(--border-color, #e8eaf0);
                background: var(--card-bg, #fff);
                border-radius: 24px;
                max-width: 560px;
                margin: 0 auto 24px;
            }

            .fs-timer-clock {
                position: relative;
                width: min(100%, 310px);
                aspect-ratio: 1;
                margin: 0 auto 20px;
                display: grid;
                place-items: center;
            }

            .fs-timer-clock svg {
                position: absolute;
                inset: 0;
                width: 100%;
                height: 100%;
                transform: rotate(-90deg);
            }

            .fs-timer-clock .fs-clock-track {
                fill: none;
                stroke: var(--border-color, #e8eaf0);
                stroke-width: 9;
            }

            .fs-timer-clock .fs-clock-progress {
                fill: none;
                stroke: var(--primary, #5146E5);
                stroke-width: 9;
                stroke-linecap: round;
                transition: stroke-dashoffset .3s linear;
            }

            .fs-timer-clock-content {
                position: relative;
                z-index: 1;
            }

            #focus-timer-display {
                font-size: clamp(40px, 10vw, 58px);
                font-weight: 800;
                letter-spacing: -2px;
                font-variant-numeric: tabular-nums;
            }

            #focus-timer-mode {
                display: block;
                color: var(--text-muted, #7b8494);
                margin-top: 8px;
                font-weight: 600;
            }

            #focus-timer-status {
                display: block;
                margin-top: 6px;
                font-size: 13px;
                color: var(--text-muted, #7b8494);
            }

            .fs-timer-controls {
                display: flex;
                justify-content: center;
                flex-wrap: wrap;
                gap: 10px;
                margin: 18px 0;
            }

            .fs-timer-controls button {
                min-width: 105px;
                padding: 12px 18px;
                border-radius: 12px;
                border: 1px solid var(--border-color, #e5e7eb);
                background: var(--card-bg, #fff);
                color: inherit;
                cursor: pointer;
                font: inherit;
                font-weight: 700;
            }

            .fs-timer-controls .fs-timer-primary {
                color: white;
                background: var(--primary, #5146E5);
                border-color: var(--primary, #5146E5);
            }

            .fs-timer-controls button:disabled {
                opacity: .45;
                cursor: not-allowed;
            }

            .fs-timer-controls button[hidden] {
                display: none;
            }

            .fs-timer-subject {
                max-width: 390px;
                margin: 20px auto;
                text-align: left;
            }

            .fs-timer-subject label {
                display: block;
                font-weight: 700;
                margin-bottom: 8px;
                font-size: 13px;
            }

            .fs-timer-subject select,
            .fs-custom-input {
                width: 100%;
                min-height: 45px;
                box-sizing: border-box;
                padding: 10px 12px;
                border-radius: 11px;
                border: 1px solid var(--border-color, #e5e7eb);
                background: var(--card-bg, #fff);
                color: inherit;
                font: inherit;
            }

            .fs-timer-stats {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 14px;
                max-width: 560px;
                margin: 0 auto;
            }

            .fs-timer-stat {
                padding: 18px;
                background: var(--card-bg, #fff);
                border: 1px solid var(--border-color, #e8eaf0);
                border-radius: 16px;
            }

            .fs-timer-stat span {
                display: block;
                color: var(--text-muted, #7b8494);
                font-size: 13px;
                margin-bottom: 7px;
            }

            .fs-timer-stat strong {
                font-size: 23px;
            }

            .fs-custom-area {
                display: flex;
                gap: 9px;
                align-items: center;
                max-width: 390px;
                margin: 16px auto;
            }

            .fs-custom-area button {
                min-height: 44px;
                padding: 0 14px;
                border-radius: 10px;
                border: 0;
                background: var(--primary, #5146E5);
                color: white;
                font-weight: 700;
                cursor: pointer;
            }

            .focus-mode .sidebar,
            .focus-mode .topbar,
            .focus-mode .app-sidebar,
            .focus-mode .mobile-bottom-nav {
                display: none !important;
            }

            .focus-mode .main-content {
                margin-left: 0 !important;
                width: 100% !important;
            }

            .focus-mode .fs-timer-clock-card {
                max-width: 700px;
                padding: 45px 20px;
            }

            @media(max-width: 600px) {
                .fs-timer-clock-card {
                    padding: 20px 10px;
                }

                .fs-timer-controls button {
                    flex: 1;
                    min-width: 90px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       CREATE TIMER INTERFACE
    ===================================================== */

    function getContainer() {
        return (
            $("#timer-container") ||
            $("#page-timer .page-content") ||
            $("#page-timer .page-body") ||
            $("#page-timer [data-timer-container]") ||
            $("#page-timer")
        );
    }

    function createInterface(container) {
        container.innerHTML = `
            <section class="fs-timer">

                <header class="fs-timer-header">
                    <h2>Focus Timer</h2>
                    <p>Make every study minute count.</p>
                </header>

                <div class="fs-timer-modes">

                    <button class="fs-timer-mode"
                        data-timer-mode="focus">
                        Focus · 25 min
                    </button>

                    <button class="fs-timer-mode"
                        data-timer-mode="shortBreak">
                        Short Break · 5 min
                    </button>

                    <button class="fs-timer-mode"
                        data-timer-mode="longBreak">
                        Long Break · 15 min
                    </button>

                    <button class="fs-timer-mode"
                        data-timer-mode="custom">
                        Custom
                    </button>

                </div>

                <div class="fs-timer-clock-card">

                    <div class="fs-timer-clock">

                        <svg viewBox="0 0 250 250"
                            role="img"
                            aria-label="Timer progress">

                            <circle
                                class="fs-clock-track"
                                cx="125"
                                cy="125"
                                r="115">
                            </circle>

                            <circle
                                id="focus-timer-progress"
                                class="fs-clock-progress"
                                cx="125"
                                cy="125"
                                r="115">
                            </circle>

                        </svg>

                        <div class="fs-timer-clock-content">

                            <div id="focus-timer-display">
                                25:00
                            </div>

                            <span id="focus-timer-mode">
                                Focus Session
                            </span>

                            <span id="focus-timer-status">
                                Ready when you are
                            </span>

                        </div>

                    </div>

                    <div class="fs-timer-controls">

                        <button
                            id="focus-start-button"
                            class="fs-timer-primary">
                            ▶ Start
                        </button>

                        <button
                            id="focus-pause-button"
                            hidden>
                            Ⅱ Pause
                        </button>

                        <button
                            id="focus-reset-button"
                            disabled>
                            ↺ Reset
                        </button>

                        <button
                            id="focus-next-button"
                            hidden>
                            Next Session →
                        </button>

                    </div>

                    <button
                        id="focus-mode-button"
                        class="fs-timer-mode">
                        Enter Focus Mode
                    </button>

                </div>

                <div class="fs-timer-subject">

                    <label for="focus-subject-select">
                        What are you studying?
                    </label>

                    <select id="focus-subject-select">
                        <option value="">Choose a subject</option>
                    </select>

                </div>

                <div class="fs-custom-area" id="fs-custom-area" hidden>

                    <input
                        id="focus-custom-minutes"
                        class="fs-custom-input"
                        type="number"
                        min="1"
                        max="720"
                        value="${state.customMinutes}"
                        aria-label="Custom timer minutes">

                    <button id="focus-apply-custom">
                        Apply
                    </button>

                </div>

                <div class="fs-timer-stats">

                    <div class="fs-timer-stat">
                        <span>Today's Focus Time</span>
                        <strong id="focus-today-minutes">0 min</strong>
                    </div>

                    <div class="fs-timer-stat">
                        <span>Completed Sessions</span>
                        <strong id="focus-today-sessions">0</strong>
                    </div>

                </div>

            </section>
        `;

        bindEvents(container);
    }

    /* =====================================================
       EVENTS
    ===================================================== */

    function bindEvents(container) {
        if (container.dataset.timerEventsBound === "true") {
            return;
        }

        container.dataset.timerEventsBound = "true";

        container.addEventListener("click", event => {
            const modeButton = event.target.closest("[data-timer-mode]");

            if (modeButton) {
                const mode = modeButton.dataset.timerMode;

                const customArea = $("#fs-custom-area");

                if (customArea) {
                    customArea.hidden = mode !== "custom";
                }

                setMode(mode);
                return;
            }

            switch (event.target.id) {
                case "focus-start-button":
                    start();
                    break;

                case "focus-pause-button":
                    pause();
                    break;

                case "focus-reset-button":
                    reset();
                    break;

                case "focus-next-button":
                    startNextSession();
                    break;

                case "focus-mode-button":
                    toggleFocusMode();
                    break;

                case "focus-apply-custom": {
                    const input = $("#focus-custom-minutes");

                    const minutes = Number(input?.value);

                    if (
                        !Number.isFinite(minutes) ||
                        minutes < 1 ||
                        minutes > 720
                    ) {
                        notify(
                            "Enter a duration between 1 and 720 minutes.",
                            "error"
                        );
                        return;
                    }

                    state.customMinutes = Math.floor(minutes);

                    setMode("custom");
                    saveTimerState();

                    break;
                }
            }
        });

        container.addEventListener("change", event => {
            if (event.target.id === "focus-subject-select") {
                state.selectedSubjectId = event.target.value;
                saveTimerState();
            }
        });
    }

    /* =====================================================
       LIFECYCLE
    ===================================================== */

    function handleVisibilityChange() {
        if (document.visibilityState === "visible") {
            if (state.status === "running") {
                tick();
            }

            updateInterface();
        }
    }

    function handleStorageChange(event) {
        if (event.key !== "focusly_database") return;

        if (state.status !== "running") {
            loadTimerState();
            updateInterface();
        }
    }

    /* =====================================================
       PUBLIC API
    ===================================================== */

    function initialize() {
        if (state.initialized) {
            refresh();
            return true;
        }

        if (!STORAGE) {
            console.error(
                "FocuslyStorage must load before timer.js."
            );
            return false;
        }

        const container = getContainer();

        if (!container) {
            console.warn(
                "Timer container not found. " +
                "Expected #page-timer or #timer-container."
            );
            return false;
        }

        loadTimerState();

        injectStyles();
        createInterface(container);

        renderSubjectOptions();

        if (state.status === "running") {
            if (state.remainingSeconds <= 0) {
                completeTimer();
            } else {
                startTicker();
            }
        }

        updateInterface();

        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        window.addEventListener(
            "storage",
            handleStorageChange
        );

        state.initialized = true;

        console.log("Focusly Timer initialized.");

        return true;
    }

    function refresh() {
        if (!STORAGE) return;

        const container = getContainer();

        if (!container) return;

        if (!state.initialized) {
            initialize();
            return;
        }

        renderSubjectOptions();
        updateInterface();
    }

    window.FocuslyTimer = {
        init: initialize,
        refresh,

        start,
        pause,
        resume,
        reset,
        stop,

        setMode,
        startNextSession,

        toggleFocusMode,

        getState: () => ({
            mode: state.mode,
            status: state.status,
            remainingSeconds: state.remainingSeconds,
            durationSeconds: state.durationSeconds,
            selectedSubjectId: state.selectedSubjectId
        }),

        getSelectedSubject
    };

    /* =====================================================
       AUTO INITIALIZATION
    ===================================================== */

    function startApp() {
        initialize();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", startApp);
    } else {
        startApp();
    }

})();
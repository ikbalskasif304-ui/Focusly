/* =========================================================
   FOCUSLY — TIMER MODULE
   File: js/timer.js
   Standalone Timer System
   ========================================================= */

(() => {
    "use strict";

    const STORAGE_KEY = "focusly_timer_v1";

    const DEFAULT_STATE = {
        mode: "pomodoro",
        duration: 25,
        remaining: 1500,
        status: "idle",
        endTime: null,
        subject: "",
        task: "",
        sessions: [],
        completedSessions: 0,
        totalFocusMinutes: 0,
        todayFocusMinutes: 0,
        todayDate: new Date().toDateString()
    };

    const MODES = {
        pomodoro: {
            label: "Focus",
            duration: 25
        },
        short: {
            label: "Short Break",
            duration: 5
        },
        long: {
            label: "Long Break",
            duration: 15
        }
    };

    let state = loadState();
    let interval = null;
    let root = null;

    /* ---------------------------------------------------------
       STORAGE
    --------------------------------------------------------- */

    function loadState() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (!saved) {
                return { ...DEFAULT_STATE };
            }

            const parsed = JSON.parse(saved);

            return {
                ...DEFAULT_STATE,
                ...parsed,
                sessions: Array.isArray(parsed.sessions)
                    ? parsed.sessions
                    : []
            };
        } catch (error) {
            console.error("Focusly Timer: Could not load data.", error);
            return { ...DEFAULT_STATE };
        }
    }

    function saveState() {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(state)
            );
        } catch (error) {
            console.error("Focusly Timer: Could not save data.", error);
        }
    }

    function resetDailyStats() {
        const today = new Date().toDateString();

        if (state.todayDate !== today) {
            state.todayDate = today;
            state.todayFocusMinutes = 0;
            saveState();
        }
    }

    /* ---------------------------------------------------------
       HELPERS
    --------------------------------------------------------- */

    function formatTime(seconds) {
        const safeSeconds = Math.max(0, Math.floor(seconds));

        const minutes = Math.floor(safeSeconds / 60);
        const remainingSeconds = safeSeconds % 60;

        return (
            String(minutes).padStart(2, "0") +
            ":" +
            String(remainingSeconds).padStart(2, "0")
        );
    }

    function getModeLabel() {
        return MODES[state.mode]?.label || "Custom Timer";
    }

    function getProgress() {
        if (!state.duration) return 0;

        return Math.min(
            100,
            Math.max(
                0,
                ((state.duration - state.remaining) / state.duration) * 100
            )
        );
    }

    function showMessage(message) {
        const toast = document.querySelector(
            "#focusly-timer-toast"
        );

        if (!toast) {
            console.info("Focusly Timer:", message);
            return;
        }

        toast.textContent = message;
        toast.classList.add("visible");

        clearTimeout(showMessage.timeout);

        showMessage.timeout = setTimeout(() => {
            toast.classList.remove("visible");
        }, 2500);
    }

    function updatePageTitle() {
        if (state.status === "running") {
            document.title =
                `${formatTime(state.remaining)} — Focusly`;
        } else {
            document.title = "Focusly — Study Timer";
        }
    }

    /* ---------------------------------------------------------
       TIMER ENGINE
    --------------------------------------------------------- */

    function startTicker() {
        stopTicker();

        interval = setInterval(() => {
            if (state.status !== "running") return;

            const remainingMilliseconds =
                state.endTime - Date.now();

            state.remaining = Math.max(
                0,
                Math.ceil(remainingMilliseconds / 1000)
            );

            if (state.remaining <= 0) {
                completeSession();
                return;
            }

            render();
            updatePageTitle();
        }, 250);
    }

    function stopTicker() {
        if (interval !== null) {
            clearInterval(interval);
            interval = null;
        }
    }

    function start() {
        if (state.status === "running") return;

        if (state.remaining <= 0) {
            state.remaining = state.duration;
        }

        state.status = "running";

        state.endTime =
            Date.now() + state.remaining * 1000;

        saveState();
        startTicker();
        render();
        updatePageTitle();
    }

    function pause() {
        if (state.status !== "running") return;

        state.remaining = Math.max(
            0,
            Math.ceil((state.endTime - Date.now()) / 1000)
        );

        state.status = "paused";
        state.endTime = null;

        stopTicker();
        saveState();
        render();
        updatePageTitle();
    }

    function reset() {
        stopTicker();

        state.status = "idle";
        state.remaining = state.duration;
        state.endTime = null;

        saveState();
        render();
        updatePageTitle();

        showMessage("Timer reset.");
    }

    function setMode(mode) {
        if (!MODES[mode]) return;

        stopTicker();

        state.mode = mode;
        state.duration = MODES[mode].duration * 60;
        state.remaining = state.duration;
        state.status = "idle";
        state.endTime = null;

        saveState();
        render();
        updatePageTitle();
    }

    function setCustomDuration(minutes) {
        const value = Number(minutes);

        if (
            !Number.isInteger(value) ||
            value < 1 ||
            value > 300
        ) {
            showMessage("Enter a duration between 1 and 300 minutes.");
            return;
        }

        stopTicker();

        state.mode = "custom";
        state.duration = value * 60;
        state.remaining = state.duration;
        state.status = "idle";
        state.endTime = null;

        saveState();
        render();
        updatePageTitle();
    }

    function skip() {
        if (state.status === "running") {
            pause();
        }

        stopTicker();

        state.status = "idle";
        state.endTime = null;
        state.remaining = state.duration;

        saveState();
        render();
        updatePageTitle();

        showMessage("Current session skipped.");
    }

    /* ---------------------------------------------------------
       SESSION MANAGEMENT
    --------------------------------------------------------- */

    function saveSession() {
        const isFocusSession = state.mode === "pomodoro" ||
            state.mode === "custom";

        if (!isFocusSession) return;

        const session = {
            id: Date.now(),
            date: new Date().toISOString(),
            mode: state.mode,
            duration: Math.round(state.duration / 60),
            subject: state.subject,
            task: state.task
        };

        state.sessions.unshift(session);

        state.completedSessions += 1;

        const minutes = Math.round(state.duration / 60);

        state.totalFocusMinutes += minutes;
        state.todayFocusMinutes += minutes;

        if (state.sessions.length > 100) {
            state.sessions = state.sessions.slice(0, 100);
        }
    }

    function completeSession() {
        stopTicker();

        state.remaining = 0;
        state.status = "completed";
        state.endTime = null;

        saveSession();
        saveState();

        playCompletionSound();
        sendNotification();

        render();
        updatePageTitle();

        showMessage("Session completed!");

        window.dispatchEvent(
            new CustomEvent("focusly:timer-completed", {
                detail: {
                    mode: state.mode,
                    subject: state.subject,
                    task: state.task
                }
            })
        );
    }

    function clearHistory() {
        state.sessions = [];
        state.completedSessions = 0;
        state.totalFocusMinutes = 0;
        state.todayFocusMinutes = 0;

        saveState();
        render();

        showMessage("Session history cleared.");
    }

    /* ---------------------------------------------------------
       NOTIFICATIONS
    --------------------------------------------------------- */

    async function requestNotificationPermission() {
        if (!("Notification" in window)) return;

        if (Notification.permission === "default") {
            try {
                await Notification.requestPermission();
            } catch (error) {
                console.warn(
                    "Focusly Timer: Notification permission unavailable.",
                    error
                );
            }
        }
    }

    function sendNotification() {
        if (
            !("Notification" in window) ||
            Notification.permission !== "granted"
        ) {
            return;
        }

        try {
            new Notification("Focusly Timer", {
                body: "Your study session has been completed!",
                icon: "./assets/images/icon.png"
            });
        } catch (error) {
            console.warn("Notification could not be displayed.", error);
        }
    }

    /* ---------------------------------------------------------
       COMPLETION SOUND
    --------------------------------------------------------- */

    function playCompletionSound() {
        try {
            const AudioContext =
                window.AudioContext ||
                window.webkitAudioContext;

            if (!AudioContext) return;

            const context = new AudioContext();
            const oscillator = context.createOscillator();
            const gain = context.createGain();

            oscillator.type = "sine";
            oscillator.frequency.value = 660;

            gain.gain.setValueAtTime(
                0.15,
                context.currentTime
            );

            gain.gain.exponentialRampToValueAtTime(
                0.001,
                context.currentTime + 0.8
            );

            oscillator.connect(gain);
            gain.connect(context.destination);

            oscillator.start();
            oscillator.stop(context.currentTime + 0.8);

            oscillator.onended = () => {
                context.close();
            };
        } catch (error) {
            console.warn("Completion sound unavailable.", error);
        }
    }

    /* ---------------------------------------------------------
       USER SETTINGS
    --------------------------------------------------------- */

    function setSubject(subject) {
        state.subject = String(subject || "").trim();

        saveState();
    }

    function setTask(task) {
        state.task = String(task || "").trim();

        saveState();
    }

    /* ---------------------------------------------------------
       TIMER INTERFACE
    --------------------------------------------------------- */

    function createInterface() {
        const existing = document.querySelector(
            "[data-focusly-timer]"
        );

        if (existing) {
            root = existing;
            return;
        }

        const container =
            document.querySelector("#focusly-timer") ||
            document.querySelector("#focus-timer") ||
            document.querySelector("#timer");

        if (!container) {
            console.warn(
                "Focusly Timer: Timer container not found."
            );
            return;
        }

        root = container;

        root.innerHTML = `
            <div class="focusly-timer">

                <div class="focusly-timer-header">
                    <span class="focusly-timer-eyebrow">
                        STUDY SESSION
                    </span>

                    <h2>Focus Timer</h2>

                    <p id="focusly-timer-toast"
                       role="status"
                       aria-live="polite"></p>
                </div>

                <div class="focusly-timer-modes">

                    <button data-mode="pomodoro">
                        Focus
                    </button>

                    <button data-mode="short">
                        Short Break
                    </button>

                    <button data-mode="long">
                        Long Break
                    </button>

                    <button data-mode="custom">
                        Custom
                    </button>

                </div>

                <div class="focusly-timer-clock">

                    <div class="focusly-timer-progress">
                        <svg viewBox="0 0 220 220">
                            <circle
                                class="timer-track"
                                cx="110"
                                cy="110"
                                r="96">
                            </circle>

                            <circle
                                class="timer-progress"
                                cx="110"
                                cy="110"
                                r="96">
                            </circle>
                        </svg>

                        <div class="focusly-timer-time">
                            <strong id="focusly-time">
                                25:00
                            </strong>

                            <span id="focusly-mode-label">
                                Focus
                            </span>
                        </div>
                    </div>

                </div>

                <div class="focusly-timer-custom"
                     id="focusly-custom">

                    <label for="focusly-custom-minutes">
                        Custom duration (minutes)
                    </label>

                    <input
                        id="focusly-custom-minutes"
                        type="number"
                        min="1"
                        max="300"
                        value="25">

                    <button id="focusly-custom-apply">
                        Apply
                    </button>

                </div>

                <div class="focusly-timer-details">

                    <label for="focusly-subject">
                        Subject
                    </label>

                    <input
                        id="focusly-subject"
                        type="text"
                        placeholder="Enter subject name">

                    <label for="focusly-task">
                        Task
                    </label>

                    <input
                        id="focusly-task"
                        type="text"
                        placeholder="What are you studying?">

                </div>

                <div class="focusly-timer-controls">

                    <button id="focusly-start">
                        Start
                    </button>

                    <button id="focusly-pause">
                        Pause
                    </button>

                    <button id="focusly-reset">
                        Reset
                    </button>

                    <button id="focusly-skip">
                        Skip
                    </button>

                </div>

                <div class="focusly-timer-statistics">

                    <div>
                        <strong id="focusly-today">
                            0
                        </strong>
                        <span>Today's minutes</span>
                    </div>

                    <div>
                        <strong id="focusly-total">
                            0
                        </strong>
                        <span>Total minutes</span>
                    </div>

                    <div>
                        <strong id="focusly-completed">
                            0
                        </strong>
                        <span>Completed sessions</span>
                    </div>

                </div>

                <div class="focusly-timer-history">

                    <div class="focusly-history-heading">
                        <h3>Recent Sessions</h3>

                        <button id="focusly-clear-history">
                            Clear
                        </button>
                    </div>

                    <div id="focusly-history-list"></div>

                </div>

            </div>
        `;

        addStyles();
        bindEvents();
    }

    /* ---------------------------------------------------------
       INTERFACE STYLES
    --------------------------------------------------------- */

    function addStyles() {
        if (document.querySelector("#focusly-timer-styles")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "focusly-timer-styles";

        style.textContent = `
            .focusly-timer {
                width: 100%;
                max-width: 760px;
                margin: 0 auto;
                padding: 24px;
                border-radius: 20px;
                background: #ffffff;
                color: #142f46;
                font-family: inherit;
                box-sizing: border-box;
            }

            .focusly-timer * {
                box-sizing: border-box;
            }

            .focusly-timer-header {
                text-align: center;
            }

            .focusly-timer-eyebrow {
                color: #25b7aa;
                font-size: 11px;
                font-weight: 700;
                letter-spacing: 2px;
            }

            .focusly-timer-header h2 {
                margin: 8px 0;
                font-size: 26px;
            }

            #focusly-timer-toast {
                min-height: 20px;
                color: #25a99e;
                font-size: 13px;
            }

            .focusly-timer-modes {
                display: flex;
                flex-wrap: wrap;
                justify-content: center;
                gap: 8px;
                margin: 22px 0;
            }

            .focusly-timer button {
                border: 0;
                border-radius: 9px;
                padding: 11px 16px;
                cursor: pointer;
                font: inherit;
                font-weight: 600;
                transition: 0.2s ease;
            }

            .focusly-timer button:hover {
                transform: translateY(-1px);
            }

            .focusly-timer-modes button {
                background: #f0f5f6;
                color: #526777;
            }

            .focusly-timer-modes button.active {
                background: #104e5e;
                color: #ffffff;
            }

            .focusly-timer-clock {
                display: flex;
                justify-content: center;
                margin: 25px auto;
            }

            .focusly-timer-progress {
                width: min(220px, 65vw);
                position: relative;
            }

            .focusly-timer-progress svg {
                display: block;
                width: 100%;
                transform: rotate(-90deg);
            }

            .focusly-timer-progress circle {
                fill: none;
                stroke-width: 9;
            }

            .timer-track {
                stroke: #e7eff0;
            }

            .timer-progress {
                stroke: #25b7aa;
                stroke-linecap: round;
                stroke-dasharray: 603.19;
                stroke-dashoffset: 0;
                transition: stroke-dashoffset 0.3s linear;
            }

            .focusly-timer-time {
                position: absolute;
                inset: 0;
                display: flex;
                align-items: center;
                justify-content: center;
                flex-direction: column;
            }

            .focusly-timer-time strong {
                font-size: clamp(38px, 10vw, 52px);
                font-weight: 700;
            }

            .focusly-timer-time span {
                margin-top: 5px;
                color: #526777;
                font-size: 14px;
            }

            .focusly-timer-custom,
            .focusly-timer-details {
                display: grid;
                gap: 9px;
                margin: 18px 0;
            }

            .focusly-timer-custom input,
            .focusly-timer-details input {
                width: 100%;
                min-width: 0;
                padding: 12px;
                border: 1px solid #dce6ea;
                border-radius: 9px;
                font: inherit;
            }

            .focusly-timer-custom button {
                background: #e5f6f4;
                color: #104e5e;
            }

            .focusly-timer-controls {
                display: flex;
                flex-wrap: wrap;
                justify-content: center;
                gap: 9px;
                margin: 22px 0;
            }

            #focusly-start {
                background: #104e5e;
                color: white;
            }

            #focusly-pause {
                background: #e5f6f4;
                color: #104e5e;
            }

            #focusly-reset,
            #focusly-skip {
                background: #f0f5f6;
                color: #526777;
            }

            .focusly-timer-statistics {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 10px;
                margin: 25px 0;
            }

            .focusly-timer-statistics div {
                display: flex;
                flex-direction: column;
                gap: 6px;
                align-items: center;
                text-align: center;
                padding: 16px 8px;
                background: #f3f7f8;
                border-radius: 12px;
            }

            .focusly-timer-statistics strong {
                font-size: 22px;
                color: #104e5e;
            }

            .focusly-timer-statistics span {
                font-size: 11px;
                color: #526777;
            }

            .focusly-history-heading {
                display: flex;
                justify-content: space-between;
                align-items: center;
            }

            .focusly-history-heading h3 {
                font-size: 17px;
            }

            #focusly-clear-history {
                background: #f0f5f6;
                color: #526777;
                font-size: 12px;
            }

            .focusly-history-item {
                padding: 12px;
                margin: 8px 0;
                border: 1px solid #e7eff0;
                border-radius: 10px;
                font-size: 13px;
            }

            .focusly-history-item strong {
                display: block;
                margin-bottom: 5px;
            }

            .focusly-empty-history {
                color: #84939b;
                text-align: center;
                padding: 20px;
                font-size: 13px;
            }

            @media (max-width: 480px) {
                .focusly-timer {
                    padding: 16px;
                }

                .focusly-timer-statistics {
                    gap: 6px;
                }

                .focusly-timer-statistics div {
                    padding: 12px 5px;
                }

                .focusly-timer-statistics strong {
                    font-size: 18px;
                }

                .focusly-timer-statistics span {
                    font-size: 10px;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* ---------------------------------------------------------
       EVENT BINDING
    --------------------------------------------------------- */

    function bindEvents() {
        if (!root) return;

        root.querySelectorAll("[data-mode]").forEach(button => {
            button.addEventListener("click", () => {
                const mode = button.dataset.mode;

                if (mode === "custom") {
                    const customBox = root.querySelector(
                        "#focusly-custom"
                    );

                    if (customBox) {
                        customBox.style.display = "grid";
                    }

                    return;
                }

                setMode(mode);
            });
        });

        root.querySelector("#focusly-start")
            ?.addEventListener("click", async () => {
                await requestNotificationPermission();
                start();
            });

        root.querySelector("#focusly-pause")
            ?.addEventListener("click", pause);

        root.querySelector("#focusly-reset")
            ?.addEventListener("click", reset);

        root.querySelector("#focusly-skip")
            ?.addEventListener("click", skip);

        root.querySelector("#focusly-custom-apply")
            ?.addEventListener("click", () => {
                const input = root.querySelector(
                    "#focusly-custom-minutes"
                );

                setCustomDuration(input?.value);
            });

        root.querySelector("#focusly-subject")
            ?.addEventListener("input", event => {
                setSubject(event.target.value);
            });

        root.querySelector("#focusly-task")
            ?.addEventListener("input", event => {
                setTask(event.target.value);
            });

        root.querySelector("#focusly-clear-history")
            ?.addEventListener("click", clearHistory);
    }

    /* ---------------------------------------------------------
       RENDER
    --------------------------------------------------------- */

    function renderHistory() {
        const list = root?.querySelector(
            "#focusly-history-list"
        );

        if (!list) return;

        if (!state.sessions.length) {
            list.innerHTML = `
                <div class="focusly-empty-history">
                    No study sessions yet.
                </div>
            `;

            return;
        }

        list.innerHTML = state.sessions
            .slice(0, 10)
            .map(session => {
                const date = new Date(session.date);

                return `
                    <div class="focusly-history-item">
                        <strong>
                            ${escapeHTML(session.task || "Study Session")}
                        </strong>

                        <span>
                            ${escapeHTML(session.subject || "No subject")}
                            · ${session.duration} minutes
                        </span>

                        <div>
                            ${date.toLocaleDateString()}
                            ${date.toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit"
                            })}
                        </div>
                    </div>
                `;
            })
            .join("");
    }

    function escapeHTML(value) {
        return String(value).replace(/[&<>"']/g, character => {
            const entities = {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            };

            return entities[character];
        });
    }

    function render() {
        if (!root) return;

        resetDailyStats();

        const time = root.querySelector("#focusly-time");
        const label = root.querySelector("#focusly-mode-label");
        const progress = root.querySelector(".timer-progress");

        if (time) {
            time.textContent = formatTime(state.remaining);
        }

        if (label) {
            label.textContent =
                state.status === "completed"
                    ? "Completed"
                    : getModeLabel();
        }

        if (progress) {
            const circumference = 603.19;

            progress.style.strokeDashoffset =
                circumference * (1 - getProgress() / 100);
        }

        root.querySelectorAll("[data-mode]").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.mode === state.mode
            );
        });

        const customBox = root.querySelector("#focusly-custom");

        if (customBox) {
            customBox.style.display =
                state.mode === "custom" ? "grid" : "none";
        }

        const startButton = root.querySelector("#focusly-start");
        const pauseButton = root.querySelector("#focusly-pause");

        if (startButton) {
            startButton.textContent =
                state.status === "paused" ? "Resume" : "Start";
        }

        if (pauseButton) {
            pauseButton.disabled = state.status !== "running";
        }

        const today = root.querySelector("#focusly-today");
        const total = root.querySelector("#focusly-total");
        const completed = root.querySelector("#focusly-completed");

        if (today) {
            today.textContent = state.todayFocusMinutes;
        }

        if (total) {
            total.textContent = state.totalFocusMinutes;
        }

        if (completed) {
            completed.textContent = state.completedSessions;
        }

        const subject = root.querySelector("#focusly-subject");
        const task = root.querySelector("#focusly-task");

        if (subject && subject.value !== state.subject) {
            subject.value = state.subject;
        }

        if (task && task.value !== state.task) {
            task.value = state.task;
        }

        renderHistory();
    }

    /* ---------------------------------------------------------
       RESTORE AFTER REFRESH
    --------------------------------------------------------- */

    function restoreTimer() {
        resetDailyStats();

        if (
            state.status === "running" &&
            Number.isFinite(state.endTime)
        ) {
            const remaining = Math.ceil(
                (state.endTime - Date.now()) / 1000
            );

            if (remaining <= 0) {
                state.remaining = 0;
                completeSession();
                return;
            }

            state.remaining = remaining;
            startTicker();
        } else if (
            state.status === "running" &&
            !Number.isFinite(state.endTime)
        ) {
            state.status = "paused";
            state.endTime = null;
        }

        saveState();
    }

    /* ---------------------------------------------------------
       INITIALIZATION
    --------------------------------------------------------- */

    function init() {
        if (!root) {
            createInterface();
        }

        if (!root) return;

        restoreTimer();
        render();
        updatePageTitle();
    }

    /* ---------------------------------------------------------
       PUBLIC API
    --------------------------------------------------------- */

    window.FocuslyTimer = {
        init,
        start,
        pause,
        reset,
        skip,
        setMode,
        setCustomDuration,
        setSubject,
        setTask,
        clearHistory,

        getState() {
            return { ...state };
        },

        refresh() {
            render();
        }
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }

})();
/* =========================================================
   FOCUSLY — COMPLETE FOCUS TIMER MODULE
   File: js/timer.js
   Version: 3.0.0

   Features:
   - Focus / Short Break / Long Break
   - Start / Pause / Resume
   - Reset / Skip
   - Custom duration support
   - Persistent timer state
   - Session statistics
   - Completion sound and notification
   - Background timer recovery
   - Smooth UI animations
   - Reduced motion accessibility
   ========================================================= */

(() => {
    "use strict";

    if (window.FocuslyTimer) {
        return;
    }

    const STORAGE_KEY = "focusly_timer_v1";

    const MODE_CONFIG = {
        focus: {
            label: "Focus Session",
            statusLabel: "READY TO FOCUS",
            setting: "focusDuration",
            fallback: 25
        },

        shortBreak: {
            label: "Short Break",
            statusLabel: "SHORT BREAK",
            setting: "shortBreakDuration",
            fallback: 5
        },

        longBreak: {
            label: "Long Break",
            statusLabel: "LONG BREAK",
            setting: "longBreakDuration",
            fallback: 15
        }
    };

    const SELECTORS = {
        page: "#page-timer",
        display: "#timer-display",
        status: "#timer-status",
        label: "#timer-session-label",
        progress: "#timer-progress-ring",

        start: "#timer-start",
        reset: "#timer-reset",
        skip: "#timer-skip",

        sessionsToday: "#timer-session-count",
        focusMinutes: "#timer-focus-minutes",
        cycle: "#timer-cycle",

        focusDuration: "#focus-duration",
        shortDuration: "#short-break-duration",
        longDuration: "#long-break-duration",

        subject: "#timer-subject",
        task: "#timer-task"
    };

    const DEFAULT_STATE = {
        mode: "focus",
        duration: 1500,
        remaining: 1500,
        status: "idle",
        endTime: null,
        subjectId: "",
        subject: "",
        task: "",
        startedAt: null
    };

    let state = { ...DEFAULT_STATE };

    let interval = null;
    let initialized = false;
    let completionHandled = false;
    let notificationRequested = false;

    const CIRCUMFERENCE = 2 * Math.PI * 135;

    /* =====================================================
       ANIMATION STYLES
       ===================================================== */

    function injectAnimationStyles() {
        if (document.getElementById("focusly-timer-motion")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "focusly-timer-motion";

        style.textContent = `
            #page-timer .timer-progress-ring {
                transition:
                    filter 350ms ease,
                    transform 350ms ease,
                    opacity 350ms ease;

                will-change: transform, filter;
            }

            #page-timer .timer-progress-ring.timer-running {
                animation: focuslyTimerGlow 3s ease-in-out infinite;
            }

            #page-timer .timer-progress-ring.timer-paused {
                animation: focuslyTimerPaused 1.8s ease-in-out infinite;
            }

            #page-timer .timer-progress-ring.timer-complete {
                animation: focuslyTimerComplete 650ms ease;
            }

            #page-timer #timer-display {
                transition:
                    transform 250ms ease,
                    opacity 250ms ease;
            }

            #page-timer #timer-display.timer-tick {
                animation: focuslyTimerTick 300ms ease;
            }

            #page-timer .timer-start {
                transition:
                    transform 180ms ease,
                    filter 180ms ease,
                    opacity 180ms ease;
            }

            #page-timer .timer-start:active,
            #page-timer #timer-reset:active,
            #page-timer #timer-skip:active {
                transform: scale(.96);
            }

            #page-timer .timer-toast {
                opacity: 0;
                transform: translateY(8px);

                transition:
                    opacity 220ms ease,
                    transform 220ms ease;
            }

            #page-timer .timer-toast.visible {
                opacity: 1;
                transform: translateY(0);
            }

            @keyframes focuslyTimerGlow {
                0%, 100% {
                    filter: drop-shadow(
                        0 0 2px
                        color-mix(
                            in srgb,
                            var(--primary, #104E5E) 10%,
                            transparent
                        )
                    );
                }

                50% {
                    filter: drop-shadow(
                        0 0 9px
                        color-mix(
                            in srgb,
                            var(--primary, #104E5E) 30%,
                            transparent
                        )
                    );
                }
            }

            @keyframes focuslyTimerPaused {
                0%, 100% {
                    opacity: 1;
                }

                50% {
                    opacity: .72;
                }
            }

            @keyframes focuslyTimerComplete {
                0% {
                    transform: scale(1);
                }

                45% {
                    transform: scale(1.07);
                }

                75% {
                    transform: scale(.97);
                }

                100% {
                    transform: scale(1);
                }
            }

            @keyframes focuslyTimerTick {
                0% {
                    transform: scale(1);
                }

                45% {
                    transform: scale(1.025);
                }

                100% {
                    transform: scale(1);
                }
            }

            @media (prefers-reduced-motion: reduce) {
                #page-timer .timer-progress-ring,
                #page-timer #timer-display,
                #page-timer .timer-start,
                #page-timer .timer-toast {
                    animation: none !important;
                    transition: none !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       DOM HELPERS
       ===================================================== */

    function getElement(selector) {
        return document.querySelector(selector);
    }

    function getPage() {
        return getElement(SELECTORS.page);
    }

    function formatTime(seconds) {
        const safe = Math.max(
            0,
            Math.floor(Number(seconds) || 0)
        );

        const minutes = Math.floor(safe / 60);
        const secondsLeft = safe % 60;

        return (
            String(minutes).padStart(2, "0") +
            ":" +
            String(secondsLeft).padStart(2, "0")
        );
    }

    function normalizeMode(mode) {
        const aliases = {
            pomodoro: "focus",
            short: "shortBreak",
            long: "longBreak"
        };

        const normalized = aliases[mode] || mode;

        return MODE_CONFIG[normalized]
            ? normalized
            : "focus";
    }

    function getModeLabel() {
        return MODE_CONFIG[state.mode]?.label ||
            "Focus Session";
    }

    function showMessage(message) {
        const page = getPage();

        if (!page) return;

        let toast = document.getElementById("timer-toast");

        if (!toast) {
            toast = document.createElement("div");

            toast.id = "timer-toast";
            toast.className = "timer-toast";

            toast.setAttribute("role", "status");
            toast.setAttribute("aria-live", "polite");

            page.prepend(toast);
        }

        toast.textContent = message;

        toast.classList.add("visible");

        clearTimeout(showMessage.timeout);

        showMessage.timeout = setTimeout(() => {
            toast.classList.remove("visible");
        }, 2500);
    }

    /* =====================================================
       STORAGE
       ===================================================== */

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getSettings() {
        try {
            return getStorage()?.getSettings?.() || {};
        } catch (error) {
            console.warn(
                "[Focusly Timer] Settings unavailable.",
                error
            );

            return {};
        }
    }

    function getDurationForMode(mode) {
        const config = MODE_CONFIG[mode];

        if (!config) return 25 * 60;

        const settings = getSettings();

        const minutes = Number(settings[config.setting]);

        const safeMinutes =
            Number.isFinite(minutes) &&
            minutes >= 1 &&
            minutes <= 300
                ? minutes
                : config.fallback;

        return safeMinutes * 60;
    }

    function readLegacyState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);

            if (!raw) return null;

            const parsed = JSON.parse(raw);

            return (
                parsed &&
                typeof parsed === "object"
            )
                ? parsed
                : null;

        } catch (error) {
            console.warn(
                "[Focusly Timer] Legacy state unavailable.",
                error
            );

            return null;
        }
    }

    function loadState() {
        let saved = null;

        try {
            saved = getStorage()?.getTimerState?.() || null;
        } catch (error) {
            console.warn(
                "[Focusly Timer] Saved state unavailable.",
                error
            );
        }

        const legacy = readLegacyState();

        saved = saved && typeof saved === "object"
            ? saved
            : {};

        const mode = normalizeMode(
            saved.mode || legacy?.mode || "focus"
        );

        const duration = Number(
            saved.duration ||
            (legacy?.duration ? legacy.duration * 60 : 0) ||
            getDurationForMode(mode)
        );

        const remaining = Number(
            saved.remaining ??
            legacy?.remaining ??
            duration
        );

        const validStatus = [
            "idle",
            "running",
            "paused",
            "completed"
        ];

        let status = validStatus.includes(saved.status)
            ? saved.status
            : "idle";

        if (
            !saved.status &&
            legacy?.status === "running"
        ) {
            status = "running";
        }

        const endValue =
            saved.endAt ||
            legacy?.endTime ||
            null;

        const endTime = endValue
            ? new Date(endValue).getTime()
            : null;

        return {
            ...DEFAULT_STATE,

            mode,

            duration:
                Number.isFinite(duration) && duration > 0
                    ? duration
                    : getDurationForMode(mode),

            remaining:
                Number.isFinite(remaining)
                    ? Math.max(0, remaining)
                    : getDurationForMode(mode),

            status,

            endTime:
                Number.isFinite(endTime)
                    ? endTime
                    : null,

            subjectId:
                saved.subjectId ||
                legacy?.subjectId ||
                "",

            subject:
                saved.subject ||
                legacy?.subject ||
                "",

            task:
                saved.task ||
                legacy?.task ||
                "",

            startedAt: saved.startedAt || null
        };
    }

    function saveState() {
        const storage = getStorage();

        if (!storage?.saveTimerState) {
            return;
        }

        try {
            storage.saveTimerState({
                status: state.status,
                mode: state.mode,
                duration: state.duration,
                remaining: state.remaining,

                startedAt: state.startedAt
                    ? new Date(state.startedAt).toISOString()
                    : null,

                endAt: state.endTime
                    ? new Date(state.endTime).toISOString()
                    : null,

                pausedAt:
                    state.status === "paused"
                        ? new Date().toISOString()
                        : null,

                totalPausedTime: 0,

                subjectId: state.subjectId || null,
                sessionId: null,

                subject: state.subject,
                task: state.task
            });

        } catch (error) {
            console.error(
                "[Focusly Timer] State save failed.",
                error
            );
        }
    }

    /* =====================================================
       SUBJECT AND TASK
       ===================================================== */

    function populateSubjects() {
        const select = getElement(SELECTORS.subject);

        if (!select) return;

        const storage = getStorage();

        if (!storage?.getAllItems) return;

        try {
            const subjects = storage.getAllItems("subjects");

            const currentValue =
                state.subjectId || select.value;

            select.innerHTML =
                '<option value="">General Study</option>';

            subjects.forEach(subject => {
                if (!subject?.id) return;

                const option = document.createElement("option");

                option.value = subject.id;

                option.textContent =
                    subject.name ||
                    subject.title ||
                    subject.subjectName ||
                    "Untitled Subject";

                select.appendChild(option);
            });

            select.value = currentValue;

            if (
                currentValue &&
                select.value !== currentValue
            ) {
                state.subjectId = "";
            }

        } catch (error) {
            console.warn(
                "[Focusly Timer] Subject loading failed.",
                error
            );
        }
    }

    function updateSubject() {
        const select = getElement(SELECTORS.subject);

        if (!select) return;

        state.subjectId = select.value || "";

        const option = select.options[select.selectedIndex];

        state.subject = state.subjectId
            ? option?.textContent || ""
            : "General Study";

        saveState();
    }

    function updateTask() {
        const input = getElement(SELECTORS.task);

        if (!input) return;

        state.task = input.value.trim();

        saveState();
    }

    function restoreInputValues() {
        const subject = getElement(SELECTORS.subject);
        const task = getElement(SELECTORS.task);

        if (subject) {
            subject.value = state.subjectId || "";
        }

        if (task) {
            task.value = state.task || "";
        }
    }

    /* =====================================================
       STATISTICS
       ===================================================== */

    function getStudySessions() {
        try {
            return getStorage()?.getAllItems?.(
                "studySessions"
            ) || [];
        } catch (error) {
            console.warn(
                "[Focusly Timer] Session data unavailable.",
                error
            );

            return [];
        }
    }

    function getTodaySessions() {
        const today = new Date().toDateString();

        return getStudySessions().filter(session => {
            const date = new Date(
                session.completedAt ||
                session.createdAt ||
                ""
            );

            return (
                !Number.isNaN(date.getTime()) &&
                date.toDateString() === today
            );
        });
    }

    function renderStatistics() {
        const sessions = getTodaySessions();

        const minutes = sessions.reduce(
            (total, session) => {
                return total +
                    Number(session.durationMinutes || 0);
            },
            0
        );

        const countElement = getElement(
            SELECTORS.sessionsToday
        );

        const minutesElement = getElement(
            SELECTORS.focusMinutes
        );

        const cycleElement = getElement(
            SELECTORS.cycle
        );

        const totalSessions = getStudySessions().length;

        const cycleLength = Math.max(
            1,
            Number(getSettings().sessionsBeforeLongBreak) || 4
        );

        const cycle = (totalSessions % cycleLength) + 1;

        if (countElement) {
            countElement.textContent =
                `Session ${sessions.length + 1}`;
        }

        if (minutesElement) {
            minutesElement.textContent = minutes;
        }

        if (cycleElement) {
            cycleElement.textContent = cycle;
        }
    }

    /* =====================================================
       TIMER ENGINE
       ===================================================== */

    function stopTicker() {
        if (interval !== null) {
            clearInterval(interval);
            interval = null;
        }
    }

    function startTicker() {
        stopTicker();

        interval = setInterval(() => {
            if (state.status !== "running") return;

            if (!Number.isFinite(state.endTime)) {
                pause();
                return;
            }

            state.remaining = Math.max(
                0,
                Math.ceil(
                    (state.endTime - Date.now()) / 1000
                )
            );

            if (state.remaining <= 0) {
                completeSession();
                return;
            }

            render();
        }, 250);
    }

    function start() {
        if (state.status === "running") return;

        if (
            state.status === "completed" ||
            state.remaining <= 0
        ) {
            state.remaining = state.duration;
            completionHandled = false;
        }

        state.status = "running";

        state.startedAt =
            state.startedAt || Date.now();

        state.endTime =
            Date.now() + state.remaining * 1000;

        saveState();

        startTicker();
        render();

        requestNotificationPermission();
    }

    function pause() {
        if (state.status !== "running") return;

        state.remaining = Math.max(
            0,
            Math.ceil(
                (state.endTime - Date.now()) / 1000
            )
        );

        state.status = "paused";
        state.endTime = null;

        stopTicker();

        saveState();
        render();
    }

    function reset() {
        stopTicker();

        state.status = "idle";
        state.remaining = state.duration;
        state.endTime = null;
        state.startedAt = null;

        completionHandled = false;

        saveState();
        render();

        showMessage("Timer reset.");
    }

    function setMode(mode) {
        const normalized = normalizeMode(mode);

        stopTicker();

        state.mode = normalized;

        state.duration = getDurationForMode(normalized);
        state.remaining = state.duration;

        state.status = "idle";
        state.endTime = null;
        state.startedAt = null;

        completionHandled = false;

        updateDurationInput(normalized);

        saveState();
        render();
    }

    function updateDurationInput(mode) {
        const selectors = {
            focus: SELECTORS.focusDuration,
            shortBreak: SELECTORS.shortDuration,
            longBreak: SELECTORS.longDuration
        };

        const input = getElement(selectors[mode]);

        if (input) {
            input.value = String(
                Math.round(state.duration / 60)
            );
        }
    }

    function setDuration(mode, minutes) {
        const normalized = normalizeMode(mode);

        const value = Number(minutes);

        if (
            !Number.isInteger(value) ||
            value < 1 ||
            value > 300
        ) {
            showMessage(
                "Duration must be between 1 and 300 minutes."
            );

            return false;
        }

        const config = MODE_CONFIG[normalized];

        try {
            getStorage()?.updateSettings?.({
                [config.setting]: value
            });
        } catch (error) {
            console.warn(
                "[Focusly Timer] Duration setting save failed.",
                error
            );
        }

        const selectors = {
            focus: SELECTORS.focusDuration,
            shortBreak: SELECTORS.shortDuration,
            longBreak: SELECTORS.longDuration
        };

        const input = getElement(selectors[normalized]);

        if (input) {
            input.value = String(value);
        }

        if (state.mode === normalized) {
            stopTicker();

            state.duration = value * 60;
            state.remaining = state.duration;

            state.status = "idle";
            state.endTime = null;
            state.startedAt = null;

            completionHandled = false;

            saveState();
            render();
        }

        showMessage("Timer duration updated.");

        return true;
    }

    function skip() {
        if (state.status === "running") {
            pause();
        }

        stopTicker();

        state.status = "idle";
        state.remaining = state.duration;

        state.endTime = null;
        state.startedAt = null;

        completionHandled = false;

        saveState();
        render();

        showMessage("Current session skipped.");
    }

    /* =====================================================
       SESSION COMPLETION
       ===================================================== */

    function saveCompletedFocusSession() {
        if (state.mode !== "focus") return null;

        const storage = getStorage();

        if (
            !storage ||
            typeof storage.saveStudySession !== "function"
        ) {
            console.error(
                "[Focusly Timer] Session storage unavailable."
            );

            return null;
        }

        try {
            return storage.saveStudySession({
                durationMinutes: Math.round(
                    state.duration / 60
                ),

                completedAt: new Date().toISOString(),

                subject: state.subject || "General Study",

                subjectId: state.subjectId || null,

                task: state.task || "",

                source: "focus-timer"
            });

        } catch (error) {
            console.error(
                "[Focusly Timer] Session save failed.",
                error
            );

            showMessage(
                "Session completed, but saving failed."
            );

            return null;
        }
    }

    function playCompletionSound() {
        if (getSettings().soundEnabled === false) {
            return;
        }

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
                0.12,
                context.currentTime
            );

            gain.gain.exponentialRampToValueAtTime(
                0.001,
                context.currentTime + 0.8
            );

            oscillator.connect(gain);
            gain.connect(context.destination);

            oscillator.start();

            oscillator.stop(
                context.currentTime + 0.8
            );

            oscillator.onended = () => {
                context.close();
            };

        } catch (error) {
            console.warn(
                "[Focusly Timer] Sound unavailable.",
                error
            );
        }
    }

    function sendNotification() {
        if (getSettings().notificationsEnabled === false) {
            return;
        }

        if (
            !("Notification" in window) ||
            Notification.permission !== "granted"
        ) {
            return;
        }

        try {
            new Notification("Focusly Timer", {
                body:
                    state.mode === "focus"
                        ? "Your focus session is complete!"
                        : "Your break is complete!"
            });
        } catch (error) {
            console.warn(
                "[Focusly Timer] Notification unavailable.",
                error
            );
        }
    }

    async function requestNotificationPermission() {
        if (
            notificationRequested ||
            !("Notification" in window) ||
            Notification.permission !== "default"
        ) {
            return;
        }

        notificationRequested = true;

        try {
            await Notification.requestPermission();
        } catch (error) {
            console.warn(
                "[Focusly Timer] Permission request failed.",
                error
            );
        }
    }

    function completeSession() {
        if (completionHandled) return;

        completionHandled = true;

        stopTicker();

        state.remaining = 0;
        state.status = "completed";
        state.endTime = null;

        let savedSession = null;

        if (state.mode === "focus") {
            savedSession = saveCompletedFocusSession();
        }

        saveState();

        playCompletionSound();
        sendNotification();

        render();

        const progress = getElement(SELECTORS.progress);

        if (progress) {
            progress.classList.add("timer-complete");

            setTimeout(() => {
                progress.classList.remove("timer-complete");
            }, 700);
        }

        showMessage(
            state.mode === "focus"
                ? "Focus session completed!"
                : "Break completed!"
        );

        window.dispatchEvent(
            new CustomEvent("focusly:timer-completed", {
                detail: {
                    mode: state.mode,
                    subject: state.subject,
                    task: state.task,
                    session: savedSession
                }
            })
        );
    }

    /* =====================================================
       RENDERING
       ===================================================== */

    function renderProgress() {
        const progress = getElement(
            SELECTORS.progress
        );

        if (!progress) return;

        const percentage = state.duration > 0
            ? state.remaining / state.duration
            : 0;

        const offset =
            CIRCUMFERENCE * (1 - percentage);

        progress.style.strokeDasharray =
            String(CIRCUMFERENCE);

        progress.style.strokeDashoffset =
            String(offset);

        progress.style.setProperty(
            "--timer-progress",
            `${percentage * 100}%`
        );

        progress.setAttribute(
            "aria-valuenow",
            String(Math.round(percentage * 100))
        );

        progress.classList.toggle(
            "timer-running",
            state.status === "running"
        );

        progress.classList.toggle(
            "timer-paused",
            state.status === "paused"
        );
    }

    function renderModeButtons() {
        document
            .querySelectorAll("#page-timer [data-mode]")
            .forEach(button => {
                const active =
                    normalizeMode(button.dataset.mode) ===
                    state.mode;

                button.classList.toggle(
                    "active",
                    active
                );

                button.setAttribute(
                    "aria-pressed",
                    String(active)
                );

                button.setAttribute(
                    "aria-selected",
                    String(active)
                );
            });
    }

    function renderControls() {
        const button = getElement(SELECTORS.start);

        if (!button) return;

        const running = state.status === "running";

        button.innerHTML = running
            ? '<i data-lucide="pause"></i> Pause'
            : state.status === "paused"
                ? '<i data-lucide="play"></i> Resume'
                : '<i data-lucide="play"></i> Start ' +
                    (
                        state.mode === "focus"
                            ? "Focus"
                            : "Break"
                    );

        button.setAttribute(
            "aria-label",
            running ? "Pause timer" : "Start timer"
        );

        button.setAttribute(
            "aria-pressed",
            String(running)
        );

        if (window.lucide?.createIcons) {
            window.lucide.createIcons();
        }
    }

    function renderStatus() {
        const status = getElement(SELECTORS.status);

        if (!status) return;

        const labels = {
            running: "IN PROGRESS",
            paused: "PAUSED",
            completed: "COMPLETED",
            idle: MODE_CONFIG[state.mode].statusLabel
        };

        status.textContent = labels[state.status] || "READY";
    }

    function render() {
        const page = getPage();

        if (!page) return;

        const display = getElement(SELECTORS.display);

        if (display) {
            const nextValue = formatTime(state.remaining);

            if (display.textContent !== nextValue) {
                display.textContent = nextValue;

                display.classList.remove("timer-tick");

                void display.offsetWidth;

                if (state.status === "running") {
                    display.classList.add("timer-tick");
                }
            }
        }

        const label = getElement(SELECTORS.label);

        if (label) {
            label.textContent = getModeLabel();
        }

        renderStatus();
        renderProgress();
        renderModeButtons();
        renderControls();
        renderStatistics();

        document.title =
            state.status === "running"
                ? `${formatTime(state.remaining)} — Focusly`
                : "Focusly — Study Planner";
    }

    /* =====================================================
       TIMER RESTORE
       ===================================================== */

    function restoreTimer() {
        if (state.status !== "running") return;

        if (
            !Number.isFinite(state.endTime) ||
            !state.endTime
        ) {
            state.status = "paused";
            state.endTime = null;

            saveState();

            return;
        }

        state.remaining = Math.max(
            0,
            Math.ceil(
                (state.endTime - Date.now()) / 1000
            )
        );

        if (state.remaining <= 0) {
            completeSession();
            return;
        }

        startTicker();
    }

    /* =====================================================
       DURATION INPUTS
       IMPORTANT:
       These are NUMBER INPUTS, not SELECT ELEMENTS.
       ===================================================== */

    function initializeDurationControls() {
        const controls = [
            [
                SELECTORS.focusDuration,
                "focus",
                25
            ],

            [
                SELECTORS.shortDuration,
                "shortBreak",
                5
            ],

            [
                SELECTORS.longDuration,
                "longBreak",
                15
            ]
        ];

        const settings = getSettings();

        controls.forEach(([selector, mode, fallback]) => {
            const element = getElement(selector);

            if (!element) return;

            const config = MODE_CONFIG[mode];

            const savedValue = Number(
                settings[config.setting]
            );

            const value =
                Number.isInteger(savedValue) &&
                savedValue >= 1 &&
                savedValue <= 300
                    ? savedValue
                    : fallback;

            element.value = String(value);
        });
    }

    /* =====================================================
       EVENT BINDING
       ===================================================== */

    function bindEvents() {
        const page = getPage();

        if (!page || page.dataset.timerBound === "true") {
            return;
        }

        page.dataset.timerBound = "true";

        /* Timer modes */

        page.querySelectorAll("[data-mode]").forEach(button => {
            button.addEventListener("click", () => {
                setMode(button.dataset.mode);
            });
        });

        /* Start / Pause / Resume */

        getElement(SELECTORS.start)?.addEventListener(
            "click",
            () => {
                if (state.status === "running") {
                    pause();
                } else {
                    start();
                }
            }
        );

        /* Reset */

        getElement(SELECTORS.reset)?.addEventListener(
            "click",
            reset
        );

        /* Skip */

        getElement(SELECTORS.skip)?.addEventListener(
            "click",
            skip
        );

        /* Focus duration */

        getElement(SELECTORS.focusDuration)?.addEventListener(
            "change",
            event => {
                setDuration("focus", event.target.value);
            }
        );

        /* Short break duration */

        getElement(SELECTORS.shortDuration)?.addEventListener(
            "change",
            event => {
                setDuration("shortBreak", event.target.value);
            }
        );

        /* Long break duration */

        getElement(SELECTORS.longDuration)?.addEventListener(
            "change",
            event => {
                setDuration("longBreak", event.target.value);
            }
        );

        /* Subject */

        getElement(SELECTORS.subject)?.addEventListener(
            "change",
            updateSubject
        );

        /* Task */

        getElement(SELECTORS.task)?.addEventListener(
            "input",
            updateTask
        );

        /* App visibility recovery */

        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        window.addEventListener(
            "focus",
            handleWindowFocus
        );

        window.addEventListener(
            "beforeunload",
            saveState
        );
    }

    function synchronizeRemainingTime() {
        if (
            state.status !== "running" ||
            !Number.isFinite(state.endTime)
        ) {
            return;
        }

        state.remaining = Math.max(
            0,
            Math.ceil(
                (state.endTime - Date.now()) / 1000
            )
        );

        if (state.remaining <= 0) {
            completeSession();
        } else {
            render();
        }
    }

    function handleVisibilityChange() {
        if (document.visibilityState === "visible") {
            synchronizeRemainingTime();
        }
    }

    function handleWindowFocus() {
        synchronizeRemainingTime();
    }

    /* =====================================================
       INITIALIZATION
       ===================================================== */

    function init() {
        if (initialized) return;

        const page = getPage();

        if (!page) {
            console.warn(
                "[Focusly Timer] Timer page not found."
            );

            return;
        }

        initialized = true;

        injectAnimationStyles();

        state = loadState();

        initializeDurationControls();

        populateSubjects();

        restoreInputValues();

        bindEvents();

        restoreTimer();

        render();

        saveState();

        console.info(
            "[Focusly Timer] Timer initialized successfully."
        );
    }

    /* =====================================================
       PUBLIC API
       ===================================================== */

    window.FocuslyTimer = {
        init,

        start,
        pause,
        reset,
        skip,

        setMode,
        setDuration,

        getState() {
            return { ...state };
        },

        refresh() {
            populateSubjects();
            render();
        },

        getSessions() {
            return getStudySessions();
        },

        getTodaySessions() {
            return getTodaySessions();
        }
    };

    /* =====================================================
       STARTUP
       ===================================================== */

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init,
            { once: true }
        );
    } else {
        init();
    }

})();
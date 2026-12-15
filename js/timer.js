/* =========================================================
   FOCUSLY — TIMER MODULE
   File: js/timer.js
   Integrated with existing HTML and FocuslyStorage
   ========================================================= */

(() => {
    "use strict";

    const STORAGE_KEY = "focusly_timer_v1";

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
            fallback: 20
        }
    };

    let state = { ...DEFAULT_STATE };
    let interval = null;
    let initialized = false;
    let completionHandled = false;

    const SELECTORS = {
        page: "#page-timer",
        display: "#timer-display",
        status: "#timer-status",
        label: "#timer-session-label",
        progress: "#timer-progress-ring",

        start: "#timer-start",
        reset: "#timer-reset",
        skip: "#timer-skip",

        sessionsToday: "#timer-sessions-today",
        focusMinutes: "#timer-focus-minutes",
        cycle: "#timer-cycle",

        focusDuration: "#focus-duration",
        shortDuration: "#short-break-duration",
        longDuration: "#long-break-duration",

        subject: "#timer-subject",
        task: "#timer-task"
    };

    const CIRCUMFERENCE = 2 * Math.PI * 135;

    /* =====================================================
       STORAGE HELPERS
       ===================================================== */

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getSettings() {
        const storage = getStorage();

        try {
            return storage?.getSettings?.() || {};
        } catch (error) {
            console.warn(
                "[Focusly Timer] Could not load settings.",
                error
            );

            return {};
        }
    }

    function getDurationForMode(mode) {
        const config = MODE_CONFIG[mode];

        if (!config) {
            return 25 * 60;
        }

        const settings = getSettings();
        const minutes = Number(
            settings[config.setting]
        );

        const safeMinutes =
            Number.isFinite(minutes) &&
            minutes >= 1 &&
            minutes <= 300
                ? minutes
                : config.fallback;

        return safeMinutes * 60;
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

    function loadLegacyState() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);

            if (!raw) return null;

            const parsed = JSON.parse(raw);

            if (!parsed || typeof parsed !== "object") {
                return null;
            }

            return parsed;
        } catch (error) {
            console.warn(
                "[Focusly Timer] Legacy data could not be read.",
                error
            );

            return null;
        }
    }

    function migrateLegacySessions(legacy) {
        const storage = getStorage();

        if (
            !storage ||
            typeof storage.saveStudySession !== "function" ||
            !legacy ||
            !Array.isArray(legacy.sessions)
        ) {
            return;
        }

        try {
            const existing = storage.getAllItems(
                "studySessions"
            );

            if (existing.length > 0) {
                return;
            }

            legacy.sessions.forEach(session => {
                const minutes = Number(
                    session.duration
                );

                if (
                    !Number.isFinite(minutes) ||
                    minutes <= 0
                ) {
                    return;
                }

                storage.saveStudySession({
                    durationMinutes: minutes,
                    completedAt:
                        session.date || new Date().toISOString(),

                    subject: session.subject || "",
                    task: session.task || "",
                    source: "timer-migration"
                });
            });

        } catch (error) {
            console.warn(
                "[Focusly Timer] Legacy session migration failed.",
                error
            );
        }
    }

    function loadState() {
        const storage = getStorage();

        let saved = null;

        try {
            saved = storage?.getTimerState?.() || null;
        } catch (error) {
            console.warn(
                "[Focusly Timer] Central timer state unavailable.",
                error
            );
        }

        const legacy = loadLegacyState();

        if (
            (!saved || saved.status === "idle") &&
            legacy
        ) {
            migrateLegacySessions(legacy);
        }

        if (!saved || typeof saved !== "object") {
            saved = {};
        }

        const legacyMode = normalizeMode(
            legacy?.mode || "focus"
        );

        const mode = normalizeMode(
            saved.mode || legacyMode
        );

        const duration = Number(
            saved.duration ||
            legacy?.duration * 60 ||
            getDurationForMode(mode)
        );

        const remaining = Number(
            saved.remaining ??
            legacy?.remaining ??
            duration
        );

        const status = [
            "idle",
            "running",
            "paused",
            "completed"
        ].includes(saved.status)
            ? saved.status
            : (
                legacy?.status === "running"
                    ? "running"
                    : "idle"
            );

        const endTimeValue =
            saved.endAt ||
            legacy?.endTime ||
            null;

        const endTime = endTimeValue
            ? new Date(endTimeValue).getTime()
            : null;

        return {
            ...DEFAULT_STATE,

            mode,
            duration: Math.max(1, duration),
            remaining: Math.max(0, remaining),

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

            startedAt:
                saved.startedAt ||
                null
        };
    }

    function saveState() {
        const storage = getStorage();

        if (!storage) {
            console.warn(
                "[Focusly Timer] FocuslyStorage is unavailable."
            );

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
                "[Focusly Timer] State could not be saved.",
                error
            );
        }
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

    function getModeLabel() {
        return MODE_CONFIG[state.mode]?.label ||
            "Focus Session";
    }

    function showMessage(message) {
        let toast = getElement("#timer-toast");

        if (!toast) {
            toast = document.createElement("div");

            toast.id = "timer-toast";
            toast.className = "timer-toast";
            toast.setAttribute("role", "status");
            toast.setAttribute("aria-live", "polite");

            const page = getPage();

            if (page) {
                page.prepend(toast);
            }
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
            document.title = "Focusly — Study Planner";
        }
    }

    function escapeHTML(value) {
        return String(value || "").replace(
            /[&<>"']/g,
            character => ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#039;"
            })[character]
        );
    }

    /* =====================================================
       SUBJECT MANAGEMENT
       ===================================================== */

    function populateSubjects() {
        const select = getElement(SELECTORS.subject);

        if (!select) return;

        const storage = getStorage();

        if (!storage) return;

        try {
            const subjects = storage.getAllItems("subjects");

            const currentValue =
                state.subjectId || select.value;

            select.innerHTML = `
                <option value="">General Study</option>
            `;

            subjects.forEach(subject => {
                if (!subject || !subject.id) return;

                const name =
                    subject.name ||
                    subject.title ||
                    subject.subjectName ||
                    "Untitled Subject";

                const option = document.createElement("option");

                option.value = subject.id;
                option.textContent = name;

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
                "[Focusly Timer] Subject list unavailable.",
                error
            );
        }
    }

    function updateSubject() {
        const select = getElement(SELECTORS.subject);

        if (!select) return;

        state.subjectId = select.value || "";

        const selectedOption =
            select.options[select.selectedIndex];

        state.subject =
            state.subjectId
                ? selectedOption?.textContent || ""
                : "General Study";

        saveState();
    }

    function updateTask() {
        const input = getElement(SELECTORS.task);

        if (!input) return;

        state.task = input.value.trim();

        saveState();
    }

    /* =====================================================
       SESSION STATISTICS
       ===================================================== */

    function getStudySessions() {
        const storage = getStorage();

        try {
            return storage?.getAllItems?.(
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
        const today = new Date();

        return getStudySessions().filter(session => {
            const date = new Date(
                session.completedAt ||
                session.createdAt ||
                ""
            );

            return (
                !Number.isNaN(date.getTime()) &&
                date.toDateString() === today.toDateString()
            );
        });
    }

    function getFocusSessions() {
        return getStudySessions();
    }

    function renderStatistics() {
        const sessions = getTodaySessions();

        const todayMinutes = sessions.reduce(
            (total, session) => {
                return total +
                    Number(session.durationMinutes || 0);
            },
            0
        );

        const todayCount = sessions.length;

        const allSessions = getFocusSessions();

        const totalCount = allSessions.length;

        const settings = getSettings();

        const cycleLength = Math.max(
            1,
            Number(settings.sessionsBeforeLongBreak) || 4
        );

        const cycle =
            (totalCount % cycleLength) + 1;

        const sessionsElement = getElement(
            SELECTORS.sessionsToday
        );

        const minutesElement = getElement(
            SELECTORS.focusMinutes
        );

        const cycleElement = getElement(
            SELECTORS.cycle
        );

        if (sessionsElement) {
            sessionsElement.textContent = todayCount;
        }

        if (minutesElement) {
            minutesElement.textContent = todayMinutes;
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

            if (!state.endTime) {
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
            updatePageTitle();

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
        updatePageTitle();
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
        updatePageTitle();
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
        updatePageTitle();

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

        saveState();

        render();
        updatePageTitle();
    }

    function setDuration(mode, minutes) {
        const normalized = normalizeMode(mode);
        const value = Number(minutes);

        if (
            !Number.isInteger(value) ||
            value < 1 ||
            value > 300
        ) {
            showMessage("Please select a valid duration.");
            return;
        }

        const storage = getStorage();
        const config = MODE_CONFIG[normalized];

        if (storage && config) {
            try {
                storage.updateSettings({
                    [config.setting]: value
                });
            } catch (error) {
                console.warn(
                    "[Focusly Timer] Setting could not be saved.",
                    error
                );
            }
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
        updatePageTitle();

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
                "[Focusly Timer] Study session storage unavailable."
            );

            return null;
        }

        const durationMinutes = Math.round(
            state.duration / 60
        );

        if (durationMinutes <= 0) return null;

        try {
            return storage.saveStudySession({
                durationMinutes,

                completedAt:
                    new Date().toISOString(),

                subject: state.subject || "General Study",

                subjectId:
                    state.subjectId || null,

                task: state.task || "",

                source: "focus-timer"
            });

        } catch (error) {
            console.error(
                "[Focusly Timer] Session could not be saved.",
                error
            );

            showMessage(
                "Session completed, but saving failed."
            );

            return null;
        }
    }

    function playCompletionSound() {
        const settings = getSettings();

        if (settings.soundEnabled === false) return;

        try {
            const AudioContext =
                window.AudioContext ||
                window.webkitAudioContext;

            if (!AudioContext) return;

            const context = new AudioContext();

            const oscillator =
                context.createOscillator();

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
        const settings = getSettings();

        if (settings.notificationsEnabled === false) {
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
            !("Notification" in window) ||
            Notification.permission !== "default"
        ) {
            return;
        }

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
        updatePageTitle();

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
       RENDER
       ===================================================== */

    function renderProgress() {
        const progress = getElement(
            SELECTORS.progress
        );

        if (!progress) return;

        const percentage =
            state.duration > 0
                ? (
                    state.remaining /
                    state.duration
                )
                : 0;

        const offset =
            CIRCUMFERENCE * (1 - percentage);

        progress.style.strokeDasharray =
            String(CIRCUMFERENCE);

        progress.style.strokeDashoffset =
            String(offset);
    }

    function renderModeButtons() {
        document
            .querySelectorAll(
                "#page-timer [data-mode]"
            )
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
            });
    }

    function renderControls() {
        const button = getElement(
            SELECTORS.start
        );

        if (!button) return;

        const running =
            state.status === "running";

        button.innerHTML = running
            ? '<i data-lucide="pause"></i> Pause'
            : (
                state.status === "paused"
                    ? '<i data-lucide="play"></i> Resume'
                    : '<i data-lucide="play"></i> Start ' +
                        (
                            state.mode === "focus"
                                ? "Focus"
                                : "Break"
                        )
            );

        button.setAttribute(
            "aria-label",
            running ? "Pause timer" : "Start timer"
        );

        if (window.lucide?.createIcons) {
            window.lucide.createIcons();
        }
    }

    function render() {
        const page = getPage();

        if (!page) return;

        const display = getElement(
            SELECTORS.display
        );

        const status = getElement(
            SELECTORS.status
        );

        const label = getElement(
            SELECTORS.label
        );

        if (display) {
            display.textContent =
                formatTime(state.remaining);
        }

        if (status) {
            if (state.status === "running") {
                status.textContent = "IN PROGRESS";
            } else if (state.status === "paused") {
                status.textContent = "PAUSED";
            } else if (state.status === "completed") {
                status.textContent = "COMPLETED";
            } else {
                status.textContent =
                    MODE_CONFIG[state.mode].statusLabel;
            }
        }

        if (label) {
            label.textContent = getModeLabel();
        }

        renderProgress();
        renderModeButtons();
        renderControls();
        renderStatistics();

        updatePageTitle();
    }

    /* =====================================================
       RESTORE TIMER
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
       EVENT BINDING
       ===================================================== */

    function bindEvents() {
        const page = getPage();

        if (!page || page.dataset.timerBound === "true") {
            return;
        }

        page.dataset.timerBound = "true";

        page.querySelectorAll("[data-mode]").forEach(
            button => {
                button.addEventListener("click", () => {
                    setMode(button.dataset.mode);
                });
            }
        );

        getElement(SELECTORS.start)
            ?.addEventListener("click", async () => {
                if (state.status === "running") {
                    pause();
                    return;
                }

                await requestNotificationPermission();

                start();
            });

        getElement(SELECTORS.reset)
            ?.addEventListener("click", reset);

        getElement(SELECTORS.skip)
            ?.addEventListener("click", skip);

        getElement(SELECTORS.focusDuration)
            ?.addEventListener("change", event => {
                setDuration("focus", event.target.value);
            });

        getElement(SELECTORS.shortDuration)
            ?.addEventListener("change", event => {
                setDuration(
                    "shortBreak",
                    event.target.value
                );
            });

        getElement(SELECTORS.longDuration)
            ?.addEventListener("change", event => {
                setDuration(
                    "longBreak",
                    event.target.value
                );
            });

        getElement(SELECTORS.subject)
            ?.addEventListener("change", updateSubject);

        getElement(SELECTORS.task)
            ?.addEventListener("input", updateTask);

        document.addEventListener(
            "visibilitychange",
            () => {
                if (state.status !== "running") return;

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
        );

        window.addEventListener("focus", () => {
            if (state.status !== "running") return;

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
        });
    }

    /* =====================================================
       SETTINGS INITIALIZATION
       ===================================================== */

    function initializeDurationControls() {
        const settings = getSettings();

        const controls = [
            [
                SELECTORS.focusDuration,
                "focusDuration",
                25
            ],

            [
                SELECTORS.shortDuration,
                "shortBreakDuration",
                5
            ],

            [
                SELECTORS.longDuration,
                "longBreakDuration",
                20
            ]
        ];

        controls.forEach(([selector, key, fallback]) => {
            const element = getElement(selector);

            if (!element) return;

            const value = Number(
                settings[key] || fallback
            );

            const matchingOption = Array.from(
                element.options
            ).find(option => {
                return Number(option.value) === value;
            });

            if (matchingOption) {
                element.value = String(value);
            }
        });
    }

    function restoreInputValues() {
        const subject = getElement(
            SELECTORS.subject
        );

        const task = getElement(
            SELECTORS.task
        );

        if (subject) {
            subject.value = state.subjectId || "";
        }

        if (task) {
            task.value = state.task || "";
        }
    }

    /* =====================================================
       INITIALIZATION
       ===================================================== */

    function init() {
        if (initialized) return;

        if (!getPage()) {
            console.warn(
                "[Focusly Timer] Timer page not found."
            );

            return;
        }

        initialized = true;

        state = loadState();

        initializeDurationControls();
        populateSubjects();
        restoreInputValues();

        bindEvents();

        restoreTimer();

        render();
        saveState();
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

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            init
        );
    } else {
        init();
    }

})();
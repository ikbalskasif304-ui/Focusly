/* =========================================================
   FOCUSLY — TIMER ENGINE
   File: js/timer.js

   Compatible with the current index.html Timer UI.
   Features:
   - Focus, Short Break, Long Break
   - Start, Pause, Resume, Reset
   - Skip Session
   - Subject Selection
   - Custom Duration through existing settings
   - Timestamp-based persistence
   - Background-tab timer accuracy
   - Study Session Saving
   - Daily Timer Statistics
   - Browser Completion Notification
========================================================= */

(function () {
    "use strict";

    const STORAGE = window.FocuslyStorage;

    const $ = (id) => document.getElementById(id);

    const CONFIG = {
        focus: 25,
        shortBreak: 5,
        longBreak: 20,
        longBreakInterval: 4
    };

    const state = {
        initialized: false,
        mode: "focus",
        status: "idle",
        duration: 1500,
        remaining: 1500,
        endAt: null,
        startedAt: null,
        pausedAt: null,
        subjectId: "",
        task: "",
        completedSessions: 0,
        interval: null
    };

    const RING_CIRCUMFERENCE = 2 * Math.PI * 135;

    function dateKey(date = new Date()) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        return `${year}-${month}-${day}`;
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

    function notify(message, type = "success") {
        if (window.FocuslyApp?.showToast) {
            window.FocuslyApp.showToast(message, type);
        } else if (typeof window.showToast === "function") {
            window.showToast(message, type);
        } else {
            console.log("[Focusly]", message);
        }
    }

    function getSettings() {
        return STORAGE?.get("settings") || {};
    }

    function getSubjects() {
        const subjects = STORAGE?.get("subjects") || [];

        return Array.isArray(subjects)
            ? subjects.filter(subject => !subject.archived)
            : [];
    }

    function getDuration(mode) {
        const settings = getSettings();

        if (mode === "focus") {
            return (Number(settings.focusDuration) || CONFIG.focus) * 60;
        }

        if (mode === "shortBreak") {
            return (Number(settings.shortBreakDuration) || CONFIG.shortBreak) * 60;
        }

        if (mode === "longBreak") {
            return (Number(settings.longBreakDuration) || CONFIG.longBreak) * 60;
        }

        return CONFIG.focus * 60;
    }

    function getModeLabel() {
        const labels = {
            focus: "Focus Session",
            shortBreak: "Short Break",
            longBreak: "Long Break"
        };

        return labels[state.mode] || "Focus Session";
    }

    function getModeStatus() {
        if (state.status === "running") {
            return "STAY FOCUSED";
        }

        if (state.status === "paused") {
            return "TIMER PAUSED";
        }

        if (state.status === "completed") {
            return "SESSION COMPLETED";
        }

        return state.mode === "focus"
            ? "READY TO FOCUS"
            : "READY FOR A BREAK";
    }

    function saveState() {
        if (!STORAGE) return;

        STORAGE.saveTimerState({
            mode: state.mode,
            status: state.status,
            duration: state.duration,
            remaining: state.remaining,
            endAt: state.endAt,
            startedAt: state.startedAt,
            pausedAt: state.pausedAt,
            subjectId: state.subjectId,
            task: state.task,
            completedSessions: state.completedSessions
        });
    }

    function loadState() {
        const saved = STORAGE?.getTimerState?.();

        if (!saved) return;

        if (["focus", "shortBreak", "longBreak"].includes(saved.mode)) {
            state.mode = saved.mode;
        }

        if (["idle", "running", "paused", "completed"].includes(saved.status)) {
            state.status = saved.status;
        }

        state.duration = Math.max(
            60,
            Number(saved.duration) || getDuration(state.mode)
        );

        state.remaining = Math.max(
            0,
            Math.min(
                state.duration,
                Number(saved.remaining ?? state.duration)
            )
        );

        state.endAt = saved.endAt || null;
        state.startedAt = saved.startedAt || null;
        state.pausedAt = saved.pausedAt || null;
        state.subjectId = saved.subjectId || "";
        state.task = saved.task || "";

        state.completedSessions = Math.max(
            0,
            Number(saved.completedSessions) || 0
        );

        if (state.status === "running" && state.endAt) {
            state.remaining = Math.max(
                0,
                Math.ceil((new Date(state.endAt).getTime() - Date.now()) / 1000)
            );
        }

        if (state.status === "running" && state.remaining <= 0) {
            completeTimer();
        }
    }

    function renderSubjects() {
        const select = $("timer-subject");

        if (!select) return;

        const subjects = getSubjects();

        const previous = state.subjectId;

        select.innerHTML = `
            <option value="">General Study</option>
            ${subjects.map(subject => `
                <option value="${escapeHTML(subject.id)}">
                    ${escapeHTML(subject.name)}
                </option>
            `).join("")}
        `;

        select.value = subjects.some(subject => subject.id === previous)
            ? previous
            : "";

        state.subjectId = select.value;
    }

    function formatTime(seconds) {
        const value = Math.max(0, Math.ceil(seconds));

        const minutes = Math.floor(value / 60);
        const remainingSeconds = value % 60;

        return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
    }

    function getTodaySessions() {
        const sessions = STORAGE?.get("studySessions") || [];

        if (!Array.isArray(sessions)) return [];

        return sessions.filter(session => {
            const sessionDate = session.date ||
                (session.completedAt
                    ? dateKey(new Date(session.completedAt))
                    : "");

            return sessionDate === dateKey();
        });
    }

    function updateStatistics() {
        const sessions = getTodaySessions();

        const focusMinutes = sessions.reduce((total, session) => {
            if (session.type === "break") return total;

            return total + (
                Number(session.durationMinutes || session.studyMinutes || 0)
            );
        }, 0);

        if ($("timer-sessions-today")) {
            $("timer-sessions-today").textContent = sessions.filter(
                session => session.type !== "break"
            ).length;
        }

        if ($("timer-focus-minutes")) {
            $("timer-focus-minutes").textContent = focusMinutes;
        }

        if ($("timer-cycle")) {
            $("timer-cycle").textContent =
                Math.floor(state.completedSessions / CONFIG.longBreakInterval) + 1;
        }
    }

    function updateRing() {
        const ring = $("timer-progress-ring");

        if (!ring) return;

        const ratio = state.duration > 0
            ? state.remaining / state.duration
            : 0;

        ring.style.strokeDasharray = RING_CIRCUMFERENCE;
        ring.style.strokeDashoffset =
            RING_CIRCUMFERENCE * (1 - ratio);
    }

    function updateButtons() {
        const button = $("timer-start");

        if (button) {
            if (state.status === "running") {
                button.innerHTML = '<i data-lucide="pause"></i> Pause';
            } else if (state.status === "paused") {
                button.innerHTML = '<i data-lucide="play"></i> Resume';
            } else {
                button.innerHTML = '<i data-lucide="play"></i> Start Focus';
            }
        }

        const reset = $("timer-reset");

        if (reset) {
            reset.disabled = state.status === "idle";
        }

        document.querySelectorAll(".timer-mode").forEach(button => {
            const active = button.dataset.mode === state.mode;

            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
            button.disabled = state.status === "running";
        });

        const subject = $("timer-subject");

        if (subject) {
            subject.disabled = state.status === "running";
        }
    }

    function updateInterface() {
        if ($("timer-display")) {
            $("timer-display").textContent = formatTime(state.remaining);
        }

        if ($("timer-status")) {
            $("timer-status").textContent = getModeStatus();
        }

        if ($("timer-session-label")) {
            $("timer-session-label").textContent = getModeLabel();
        }

        updateRing();
        updateButtons();
        updateStatistics();

        if (window.lucide) {
            window.lucide.createIcons();
        }

        document.title = state.status === "running"
            ? `${formatTime(state.remaining)} — Focusly`
            : "Focusly — Study Workspace";
    }

    function setMode(mode) {
        if (!["focus", "shortBreak", "longBreak"].includes(mode)) {
            return;
        }

        if (state.status === "running") {
            notify("Pause the current timer before changing mode.", "error");
            return;
        }

        state.mode = mode;
        state.duration = getDuration(mode);
        state.remaining = state.duration;

        state.status = "idle";
        state.startedAt = null;
        state.endAt = null;
        state.pausedAt = null;

        saveState();
        updateInterface();
    }

    async function requestNotificationPermission() {
        if (!("Notification" in window)) return false;

        if (Notification.permission === "granted") return true;
        if (Notification.permission === "denied") return false;

        try {
            return await Notification.requestPermission() === "granted";
        } catch {
            return false;
        }
    }

    function sendCompletionNotification(message) {
        const settings = getSettings();

        if (settings.notificationsEnabled === false) return;

        if (
            "Notification" in window &&
            Notification.permission === "granted"
        ) {
            try {
                new Notification("Focusly — Timer Complete", {
                    body: message,
                    tag: "focusly-timer"
                });
            } catch (error) {
                console.warn("Notification unavailable.", error);
            }
        }
    }

    function playSound() {
        const settings = getSettings();

        if (settings.soundEnabled === false) return;

        try {
            const AudioContext = window.AudioContext || window.webkitAudioContext;

            if (!AudioContext) return;

            const context = new AudioContext();
            const oscillator = context.createOscillator();
            const gain = context.createGain();

            oscillator.frequency.value = 760;
            oscillator.type = "sine";

            gain.gain.setValueAtTime(0.15, context.currentTime);
            gain.gain.exponentialRampToValueAtTime(
                0.001,
                context.currentTime + 0.7
            );

            oscillator.connect(gain);
            gain.connect(context.destination);

            oscillator.start();
            oscillator.stop(context.currentTime + 0.7);

            oscillator.onended = () => context.close();
        } catch (error) {
            console.warn("Timer sound unavailable.", error);
        }
    }

    async function startTimer() {
        if (state.status === "running") {
            pauseTimer();
            return;
        }

        if (state.remaining <= 0) {
            state.remaining = state.duration;
        }

        if (state.mode === "focus" && !state.subjectId) {
            notify("Please select a subject before starting.", "error");
            $("timer-subject")?.focus();
            return;
        }

        await requestNotificationPermission();

        const now = Date.now();

        if (state.status !== "paused") {
            state.startedAt = now;
        }

        state.endAt = now + state.remaining * 1000;
        state.pausedAt = null;
        state.status = "running";

        saveState();
        startTicker();
        updateInterface();
    }

    function pauseTimer() {
        if (state.status !== "running") return;

        state.remaining = Math.max(
            0,
            Math.ceil((new Date(state.endAt).getTime() - Date.now()) / 1000)
        );

        state.status = "paused";
        state.pausedAt = Date.now();
        state.endAt = null;

        stopTicker();
        saveState();
        updateInterface();
    }

    function resetTimer() {
        stopTicker();

        state.status = "idle";
        state.remaining = state.duration;
        state.startedAt = null;
        state.endAt = null;
        state.pausedAt = null;

        saveState();
        updateInterface();
    }

    function stopTicker() {
        if (state.interval) {
            clearInterval(state.interval);
            state.interval = null;
        }
    }

    function startTicker() {
        stopTicker();

        tick();
        state.interval = setInterval(tick, 500);
    }

    function tick() {
        if (state.status !== "running") return;

        state.remaining = Math.max(
            0,
            Math.ceil((new Date(state.endAt).getTime() - Date.now()) / 1000)
        );

        updateInterface();

        if (state.remaining <= 0) {
            completeTimer();
        }
    }

    function saveCompletedSession() {
        if (!STORAGE) return false;

        const subject = getSubjects().find(
            item => item.id === state.subjectId
        );

        const durationMinutes = Math.round(state.duration / 60);

        const session = {
            id: `session_${Date.now()}`,
            subjectId: subject?.id || "",
            subjectName: subject?.name || "General Study",
            type: "focus",
            mode: state.mode,
            durationMinutes,
            studyMinutes: durationMinutes,
            task: $("timer-task")?.value.trim() || "",
            startedAt: state.startedAt
                ? new Date(state.startedAt).toISOString()
                : new Date().toISOString(),
            completedAt: new Date().toISOString(),
            date: dateKey(),
            completed: true
        };

        try {
            STORAGE.saveStudySession(session);
            return true;
        } catch (error) {
            console.error("Could not save study session:", error);
            notify("Study session could not be saved.", "error");
            return false;
        }
    }

    function completeTimer() {
        if (state.status !== "running") return;

        stopTicker();

        const completedMode = state.mode;
        state.remaining = 0;
        state.status = "completed";
        state.endAt = null;

        let message;

        if (completedMode === "focus") {
            const saved = saveCompletedSession();

            if (saved) {
                state.completedSessions++;
                message = "Great work! Your study session has been saved.";
            } else {
                message = "Timer completed, but the session could not be saved.";
            }
        } else {
            message = "Break completed. Ready to focus again?";
        }

        saveState();
        updateInterface();

        playSound();
        sendCompletionNotification(message);
        notify(message);

        document.dispatchEvent(new CustomEvent("focusly:timer:completed", {
            detail: {
                mode: completedMode,
                subjectId: state.subjectId
            }
        }));

        if (window.FocuslyDashboard?.refresh) {
            window.FocuslyDashboard.refresh();
        }
    }

    function skipTimer() {
        if (state.status === "idle") {
            notify("Start the timer before skipping.", "error");
            return;
        }

        stopTicker();

        if (state.mode === "focus") {
            const nextMode =
                state.completedSessions > 0 &&
                state.completedSessions % CONFIG.longBreakInterval === 0
                    ? "longBreak"
                    : "shortBreak";

            setMode(nextMode);
        } else {
            setMode("focus");
        }

        notify("Timer session skipped.");
    }

    function bindEvents() {
        if (state.eventsBound) return;
        state.eventsBound = true;

        $("timer-start")?.addEventListener("click", startTimer);
        $("timer-reset")?.addEventListener("click", resetTimer);
        $("timer-skip")?.addEventListener("click", skipTimer);

        document.querySelectorAll(".timer-mode").forEach(button => {
            button.addEventListener("click", () => {
                setMode(button.dataset.mode);
            });
        });

        $("timer-subject")?.addEventListener("change", event => {
            state.subjectId = event.target.value;
            saveState();
        });

        $("timer-task")?.addEventListener("input", event => {
            state.task = event.target.value;
            saveState();
        });

        $("focus-duration")?.addEventListener("change", () => {
            if (state.mode === "focus" && state.status !== "running") {
                setMode("focus");
            }
        });

        $("short-break-duration")?.addEventListener("change", () => {
            if (state.mode === "shortBreak" && state.status !== "running") {
                setMode("shortBreak");
            }
        });

        $("long-break-duration")?.addEventListener("change", () => {
            if (state.mode === "longBreak" && state.status !== "running") {
                setMode("longBreak");
            }
        });

        document.addEventListener("visibilitychange", () => {
            if (document.visibilityState === "visible") {
                tick();
            }
        });

        window.addEventListener("focus", tick);
    }

    function refresh() {
        renderSubjects();
        updateInterface();
    }

    function initialize() {
        if (state.initialized) {
            refresh();
            return true;
        }

        if (!STORAGE) {
            console.error("FocuslyStorage must load before timer.js.");
            return false;
        }

        loadState();

        if ($("focus-duration")) {
            CONFIG.focus = Number($("focus-duration").value) || CONFIG.focus;
        }

        if ($("short-break-duration")) {
            CONFIG.shortBreak = Number($("short-break-duration").value) || CONFIG.shortBreak;
        }

        if ($("long-break-duration")) {
            CONFIG.longBreak = Number($("long-break-duration").value) || CONFIG.longBreak;
        }

        if (state.status === "idle") {
            state.duration = getDuration(state.mode);
            state.remaining = state.duration;
        }

        renderSubjects();

        if ($("timer-task")) {
            $("timer-task").value = state.task;
        }

        bindEvents();

        if (state.status === "running") {
            if (state.remaining <= 0) {
                completeTimer();
            } else {
                startTicker();
            }
        }

        updateInterface();

        state.initialized = true;

        console.log("Focusly Timer initialized successfully.");

        return true;
    }

    window.FocuslyTimer = {
        init: initialize,
        refresh,
        start: startTimer,
        pause: pauseTimer,
        reset: resetTimer,
        setMode,
        skip: skipTimer,
        getState: () => ({ ...state })
    };

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initialize);
    } else {
        initialize();
    }

})();
/* =========================================================
   FOCUSLY — PREMIUM MULTICOLOR TIMER
   File: js/timer.js
   Version: 4.0.0

   Features:
   - Focus / Short Break / Long Break
   - Start / Pause / Resume / Reset / Skip
   - Custom duration support
   - Persistent timer state
   - Session statistics
   - Subject and task tracking
   - Multicolor animated progress ring
   - Focus / Break color themes
   - Final 10 seconds gentle Ting sound
   - Final 3 seconds countdown sound
   - Completion alarm
   - Sound toggle
   - Background timer recovery
   - Responsive visual enhancements
   - Reduced motion accessibility
   ========================================================= */

(() => {
    "use strict";

    if (window.FocuslyTimer) return;

    /* =====================================================
       1. CONFIGURATION
       ===================================================== */

    const STORAGE_KEY = "focusly_timer_v1";
    const SOUND_KEY = "focusly_timer_sound_enabled";

    const MODE_CONFIG = {
        focus: {
            label: "Focus Session",
            statusLabel: "READY TO FOCUS",
            setting: "focusDuration",
            fallback: 25,
            theme: "focus"
        },

        shortBreak: {
            label: "Short Break",
            statusLabel: "SHORT BREAK",
            setting: "shortBreakDuration",
            fallback: 5,
            theme: "short"
        },

        longBreak: {
            label: "Long Break",
            statusLabel: "LONG BREAK",
            setting: "longBreakDuration",
            fallback: 15,
            theme: "long"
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

    let lastSoundSecond = null;
    let audioContext = null;
    let soundEnabled = true;

    /* =====================================================
       2. DOM HELPERS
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
       3. PREMIUM TIMER DESIGN
       ===================================================== */

    function injectAnimationStyles() {
        if (document.getElementById("focusly-premium-timer-style")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "focusly-premium-timer-style";

        style.textContent = `

            #page-timer {
                --timer-color-1: #22D3EE;
                --timer-color-2: #3B82F6;
                --timer-color-3: #8B5CF6;
                --timer-color-4: #EC4899;
                --timer-glow: rgba(59,130,246,.22);
            }

            #page-timer[data-timer-mode="focus"] {
                --timer-color-1: #22D3EE;
                --timer-color-2: #3B82F6;
                --timer-color-3: #8B5CF6;
                --timer-color-4: #EC4899;
                --timer-glow: rgba(59,130,246,.24);
            }

            #page-timer[data-timer-mode="short"] {
                --timer-color-1: #34D399;
                --timer-color-2: #14B8A6;
                --timer-color-3: #06B6D4;
                --timer-color-4: #60A5FA;
                --timer-glow: rgba(20,184,166,.24);
            }

            #page-timer[data-timer-mode="long"] {
                --timer-color-1: #A78BFA;
                --timer-color-2: #8B5CF6;
                --timer-color-3: #6366F1;
                --timer-color-4: #EC4899;
                --timer-glow: rgba(139,92,246,.24);
            }

            #page-timer .timer-progress-ring {
                position: relative;
                isolation: isolate;
                border-radius: 50%;
                transition:
                    transform .35s ease,
                    filter .35s ease;
            }

            #page-timer .timer-progress-ring::before {
                content: "";
                position: absolute;
                inset: 0;
                z-index: 0;
                border-radius: inherit;

                background:
                    conic-gradient(
                        from -90deg,
                        var(--timer-color-1) 0%,
                        var(--timer-color-2) 28%,
                        var(--timer-color-3) 58%,
                        var(--timer-color-4) 82%,
                        var(--timer-color-1) 100%
                    );

                -webkit-mask:
                    radial-gradient(
                        farthest-side,
                        transparent calc(100% - 12px),
                        #000 calc(100% - 11px)
                    );

                mask:
                    radial-gradient(
                        farthest-side,
                        transparent calc(100% - 12px),
                        #000 calc(100% - 11px)
                    );

                transform: rotate(0deg);
                transition: filter .3s ease;
            }

            #page-timer .timer-progress-ring::after {
                content: "";
                position: absolute;
                inset: 13px;
                z-index: -1;
                border-radius: inherit;
                background: var(--card-bg, var(--surface, #fff));
            }

            #page-timer .timer-progress-ring.timer-running {
                animation: focuslyRingFloat 3s ease-in-out infinite;
                filter: drop-shadow(0 0 12px var(--timer-glow));
            }

            #page-timer .timer-progress-ring.timer-paused {
                filter: saturate(.65);
            }

            #page-timer .timer-progress-ring.timer-complete {
                animation: focuslyRingCelebration .8s ease;
                filter: drop-shadow(0 0 18px var(--timer-glow));
            }

            #page-timer #timer-display {
                position: relative;
                z-index: 2;
                font-variant-numeric: tabular-nums;
                transition: transform .2s ease;
            }

            #page-timer #timer-display.timer-tick {
                animation: focuslyNumberTick .28s ease;
            }

            #page-timer #timer-display.timer-countdown {
                animation: focuslyCountdownPulse .55s ease;
            }

            #page-timer .timer-start {
                transition:
                    transform .2s ease,
                    box-shadow .2s ease,
                    filter .2s ease;
            }

            #page-timer .timer-start:active,
            #page-timer #timer-reset:active,
            #page-timer #timer-skip:active {
                transform: scale(.96);
            }

            #page-timer .timer-start:hover {
                filter: brightness(1.08);
            }

            #page-timer .timer-toast {
                opacity: 0;
                transform: translateY(8px);
                transition:
                    opacity .22s ease,
                    transform .22s ease;
            }

            #page-timer .timer-toast.visible {
                opacity: 1;
                transform: translateY(0);
            }

            #page-timer .focusly-timer-audio {
                display: flex;
                align-items: center;
                justify-content: center;
                flex-wrap: wrap;
                gap: 10px;
                margin: 14px auto;
                max-width: 100%;
            }

            #page-timer .focusly-sound-toggle {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                gap: 8px;
                min-height: 42px;
                padding: 9px 15px;
                border: 1px solid var(--border-color, #DCE6EA);
                border-radius: 999px;
                background: var(--card-bg, var(--surface, #fff));
                color: var(--text-color, var(--primaryText, #142F46));
                font: inherit;
                font-size: 13px;
                cursor: pointer;
                transition: .2s ease;
            }

            #page-timer .focusly-sound-toggle[aria-pressed="true"] {
                border-color: var(--timer-color-2);
                background: color-mix(
                    in srgb,
                    var(--timer-color-2) 10%,
                    transparent
                );
            }

            #page-timer .focusly-sound-toggle:focus-visible {
                outline: 3px solid var(--timer-color-2);
                outline-offset: 3px;
            }

            #page-timer .focusly-sound-indicator {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: #9CA3AF;
            }

            #page-timer .focusly-sound-toggle[aria-pressed="true"]
            .focusly-sound-indicator {
                background: #10B981;
                box-shadow: 0 0 8px rgba(16,185,129,.6);
            }

            @keyframes focuslyRingFloat {
                0%, 100% {
                    transform: scale(1);
                }

                50% {
                    transform: scale(1.012);
                }
            }

            @keyframes focuslyRingCelebration {
                0% {
                    transform: scale(1);
                }

                35% {
                    transform: scale(1.07) rotate(4deg);
                }

                70% {
                    transform: scale(.97) rotate(-3deg);
                }

                100% {
                    transform: scale(1);
                }
            }

            @keyframes focuslyNumberTick {
                0% {
                    transform: scale(1);
                }

                45% {
                    transform: scale(1.035);
                }

                100% {
                    transform: scale(1);
                }
            }

            @keyframes focuslyCountdownPulse {
                0% {
                    transform: scale(1);
                }

                45% {
                    transform: scale(1.1);
                }

                100% {
                    transform: scale(1);
                }
            }

            @media (max-width: 600px) {
                #page-timer .focusly-timer-audio {
                    gap: 8px;
                    margin: 10px auto;
                }

                #page-timer .focusly-sound-toggle {
                    min-height: 44px;
                    padding: 10px 14px;
                    font-size: 12px;
                }

                #page-timer .timer-progress-ring::before {
                    -webkit-mask:
                        radial-gradient(
                            farthest-side,
                            transparent calc(100% - 10px),
                            #000 calc(100% - 9px)
                        );

                    mask:
                        radial-gradient(
                            farthest-side,
                            transparent calc(100% - 10px),
                            #000 calc(100% - 9px)
                        );
                }
            }

            @media (prefers-reduced-motion: reduce) {
                #page-timer .timer-progress-ring,
                #page-timer #timer-display,
                #page-timer .timer-start,
                #page-timer .timer-toast,
                #page-timer .focusly-sound-toggle {
                    animation: none !important;
                    transition: none !important;
                }
            }
        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       4. STORAGE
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

        const minutes = Number(
            getSettings()[config.setting]
        );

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

        if (!storage?.saveTimerState) return;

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
       5. SOUND SYSTEM
       ===================================================== */

    function loadSoundPreference() {
        try {
            const saved = localStorage.getItem(SOUND_KEY);

            if (saved === "false") {
                soundEnabled = false;
            } else if (saved === "true") {
                soundEnabled = true;
            } else {
                soundEnabled =
                    getSettings().soundEnabled !== false;
            }

        } catch (error) {
            soundEnabled =
                getSettings().soundEnabled !== false;
        }
    }

    function saveSoundPreference() {
        try {
            localStorage.setItem(
                SOUND_KEY,
                String(soundEnabled)
            );
        } catch (error) {
            console.warn(
                "[Focusly Timer] Sound preference could not be saved.",
                error
            );
        }
    }

    function updateSoundButton() {
        const button = document.getElementById(
            "focusly-sound-toggle"
        );

        if (!button) return;

        button.setAttribute(
            "aria-pressed",
            String(soundEnabled)
        );

        const label = button.querySelector(
            ".focusly-sound-label"
        );

        if (label) {
            label.textContent = soundEnabled
                ? "Sound On"
                : "Sound Off";
        }

        const icon = button.querySelector(
            ".focusly-sound-icon"
        );

        if (icon) {
            icon.textContent = soundEnabled
                ? "♪"
                : "×";
        }
    }

    function createSoundControls() {
        const page = getPage();

        if (!page) return;

        if (
            document.getElementById(
                "focusly-timer-audio-controls"
            )
        ) {
            updateSoundButton();
            return;
        }

        const container = document.createElement("div");

        container.id = "focusly-timer-audio-controls";
        container.className = "focusly-timer-audio";

        const button = document.createElement("button");

        button.type = "button";
        button.id = "focusly-sound-toggle";
        button.className = "focusly-sound-toggle";

        button.innerHTML = `
            <span class="focusly-sound-indicator"></span>
            <span class="focusly-sound-icon" aria-hidden="true">♪</span>
            <span class="focusly-sound-label">Sound On</span>
        `;

        button.addEventListener("click", () => {
            soundEnabled = !soundEnabled;

            saveSoundPreference();
            updateSoundButton();

            if (!soundEnabled) {
                stopAudio();
                showMessage("Timer sounds turned off.");
            } else {
                showMessage("Timer sounds turned on.");
                unlockAudio();
            }
        });

        container.appendChild(button);

        const status = getElement(SELECTORS.status);
        const start = getElement(SELECTORS.start);

        if (status?.parentElement) {
            status.insertAdjacentElement(
                "afterend",
                container
            );
        } else if (start?.parentElement) {
            start.insertAdjacentElement(
                "beforebegin",
                container
            );
        } else {
            page.appendChild(container);
        }

        updateSoundButton();
    }

    function getAudioContext() {
        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) return null;

        if (!audioContext) {
            audioContext = new AudioContextClass();
        }

        return audioContext;
    }

    function unlockAudio() {
        if (!soundEnabled) return;

        try {
            const context = getAudioContext();

            if (!context) return;

            if (context.state === "suspended") {
                context.resume();
            }
        } catch (error) {
            console.warn(
                "[Focusly Timer] Audio could not be unlocked.",
                error
            );
        }
    }

    function playTone(
        frequency = 660,
        duration = 0.15,
        volume = 0.12,
        type = "sine"
    ) {
        if (!soundEnabled) return;

        try {
            const context = getAudioContext();

            if (!context) return;

            if (context.state === "suspended") {
                context.resume();
            }

            const oscillator = context.createOscillator();
            const gain = context.createGain();

            const now = context.currentTime;

            oscillator.type = type;
            oscillator.frequency.setValueAtTime(
                frequency,
                now
            );

            gain.gain.setValueAtTime(
                Math.max(0.001, volume),
                now
            );

            gain.gain.exponentialRampToValueAtTime(
                0.001,
                now + duration
            );

            oscillator.connect(gain);
            gain.connect(context.destination);

            oscillator.start(now);
            oscillator.stop(now + duration);

        } catch (error) {
            console.warn(
                "[Focusly Timer] Tone playback failed.",
                error
            );
        }
    }

    function playTingSound() {
        playTone(1050, 0.12, 0.055, "sine");
    }

    function playCountdownSound(number) {
        const frequencies = {
            3: 660,
            2: 780,
            1: 920
        };

        playTone(
            frequencies[number] || 780,
            0.32,
            0.11,
            "triangle"
        );
    }

    function playCompletionSound() {
        if (!soundEnabled) return;

        const context = getAudioContext();

        if (!context) return;

        if (context.state === "suspended") {
            context.resume();
        }

        const notes = [
            { frequency: 660, delay: 0 },
            { frequency: 830, delay: 0.22 },
            { frequency: 990, delay: 0.44 }
        ];

        notes.forEach(note => {
            try {
                const oscillator = context.createOscillator();
                const gain = context.createGain();

                const startAt =
                    context.currentTime + note.delay;

                oscillator.type = "sine";

                oscillator.frequency.setValueAtTime(
                    note.frequency,
                    startAt
                );

                gain.gain.setValueAtTime(
                    0.001,
                    startAt
                );

                gain.gain.linearRampToValueAtTime(
                    0.17,
                    startAt + 0.04
                );

                gain.gain.exponentialRampToValueAtTime(
                    0.001,
                    startAt + 0.65
                );

                oscillator.connect(gain);
                gain.connect(context.destination);

                oscillator.start(startAt);
                oscillator.stop(startAt + 0.68);

            } catch (error) {
                console.warn(
                    "[Focusly Timer] Completion tone failed.",
                    error
                );
            }
        });
    }

    function stopAudio() {
        if (!audioContext) return;

        try {
            if (audioContext.state === "running") {
                audioContext.suspend();
            }
        } catch (error) {
            console.warn(
                "[Focusly Timer] Audio suspend failed.",
                error
            );
        }
    }

    function handleCountdownSound() {
        if (!soundEnabled) return;

        const remaining = state.remaining;

        if (
            remaining < 1 ||
            remaining > 10 ||
            remaining === lastSoundSecond
        ) {
            return;
        }

        lastSoundSecond = remaining;

        if (remaining <= 3) {
            playCountdownSound(remaining);
            animateCountdown();
        } else {
            playTingSound();
        }
    }

    function resetSoundSequence() {
        lastSoundSecond = null;
    }

    function animateCountdown() {
        const display = getElement(SELECTORS.display);

        if (!display) return;

        display.classList.remove("timer-countdown");

        void display.offsetWidth;

        display.classList.add("timer-countdown");
    }

    /* =====================================================
       6. SUBJECT AND TASK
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
       7. STATISTICS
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
       8. TIMER ENGINE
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

            handleCountdownSound();
            render();

        }, 200);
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

        if (state.status === "idle") {
            resetSoundSequence();
        }

        unlockAudio();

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

        if (Number.isFinite(state.endTime)) {
            state.remaining = Math.max(
                0,
                Math.ceil(
                    (state.endTime - Date.now()) / 1000
                )
            );
        }

        state.status = "paused";
        state.endTime = null;

        stopTicker();

        saveState();
        render();
    }

    function reset() {
        stopTicker();
        stopAudio();

        resetSoundSequence();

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
        stopAudio();

        resetSoundSequence();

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
            stopAudio();

            resetSoundSequence();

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
        stopTicker();
        stopAudio();

        resetSoundSequence();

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
       9. SESSION COMPLETION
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
            }, 850);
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
       10. RENDERING
       ===================================================== */

    function renderProgress() {
        const progress = getElement(
            SELECTORS.progress
        );

        if (!progress) return;

        const percentage = state.duration > 0
            ? Math.max(
                0,
                Math.min(1, state.remaining / state.duration)
            )
            : 0;

        progress.style.setProperty(
            "--timer-progress",
            `${percentage * 100}%`
        );

        progress.setAttribute(
            "role",
            "progressbar"
        );

        progress.setAttribute(
            "aria-valuemin",
            "0"
        );

        progress.setAttribute(
            "aria-valuemax",
            "100"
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

        progress.classList.toggle(
            "timer-complete",
            state.status === "completed"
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

    function renderTheme() {
        const page = getPage();

        if (!page) return;

        const theme = MODE_CONFIG[state.mode].theme;

        page.dataset.timerMode = theme;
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

        renderTheme();
        renderStatus();
        renderProgress();
        renderModeButtons();
        renderControls();
        renderStatistics();
        updateSoundButton();

        document.title =
            state.status === "running"
                ? `${formatTime(state.remaining)} — Focusly`
                : "Focusly — Study Planner";
    }

    /* =====================================================
       11. TIMER RESTORE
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

        resetSoundSequence();

        startTicker();
    }

    /* =====================================================
       12. DURATION INPUTS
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
       13. EVENT BINDING
       ===================================================== */

    function bindEvents() {
        const page = getPage();

        if (!page || page.dataset.timerBound === "true") {
            return;
        }

        page.dataset.timerBound = "true";

        page.querySelectorAll("[data-mode]").forEach(button => {
            button.addEventListener("click", () => {
                setMode(button.dataset.mode);
            });
        });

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

        getElement(SELECTORS.reset)?.addEventListener(
            "click",
            reset
        );

        getElement(SELECTORS.skip)?.addEventListener(
            "click",
            skip
        );

        getElement(SELECTORS.focusDuration)?.addEventListener(
            "change",
            event => {
                setDuration("focus", event.target.value);
            }
        );

        getElement(SELECTORS.shortDuration)?.addEventListener(
            "change",
            event => {
                setDuration("shortBreak", event.target.value);
            }
        );

        getElement(SELECTORS.longDuration)?.addEventListener(
            "change",
            event => {
                setDuration("longBreak", event.target.value);
            }
        );

        getElement(SELECTORS.subject)?.addEventListener(
            "change",
            updateSubject
        );

        getElement(SELECTORS.task)?.addEventListener(
            "input",
            updateTask
        );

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

    /* =====================================================
       14. BACKGROUND RECOVERY
       ===================================================== */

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
       15. INITIALIZATION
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

        loadSoundPreference();

        state = loadState();

        initializeDurationControls();

        populateSubjects();

        restoreInputValues();

        createSoundControls();

        bindEvents();

        restoreTimer();

        render();

        saveState();

        console.info(
            "[Focusly Timer] Premium Timer initialized."
        );
    }

    /* =====================================================
       16. PUBLIC API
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
        },

        setSoundEnabled(enabled) {
            soundEnabled = Boolean(enabled);

            saveSoundPreference();
            updateSoundButton();

            if (!soundEnabled) {
                stopAudio();
            }

            return soundEnabled;
        },

        isSoundEnabled() {
            return soundEnabled;
        }
    };

    /* =====================================================
       17. STARTUP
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
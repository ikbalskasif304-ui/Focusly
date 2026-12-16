/* =========================================================
   FOCUSLY — NAVIGATION & TIMER ENHANCEMENTS
   File: js/focusly-enhancements.js
   Version: 3.0.0

   Features:
   - Safe Analytics navigation positioning
   - Custom timer duration controls
   - Timer API integration
   - Input validation
   - Clear feedback messages
   - Retry initialization when timer loads late
   - Duplicate event binding prevention
   ========================================================= */

(() => {
    "use strict";

    const VERSION = "3.0.0";

    const TIMER_MODES = {
        focus: {
            input: "#focus-duration",
            fallback: 25
        },

        shortBreak: {
            input: "#short-break-duration",
            fallback: 5
        },

        longBreak: {
            input: "#long-break-duration",
            fallback: 15
        }
    };

    const SELECTORS = {
        timerLink: '[data-page="timer"]',
        analyticsLink: '[data-page="analytics"]',

        mode: "#focusly-custom-mode",
        minutes: "#focusly-custom-minutes",
        apply: "#focusly-apply-duration",
        feedback: "#focusly-duration-feedback"
    };

    let retryTimer = null;
    let initialized = false;

    /* =====================================================
       1. DOM HELPERS
    ===================================================== */

    function getElement(selector, root = document) {
        return root.querySelector(selector);
    }

    function getTimerElements() {
        return {
            mode: getElement(SELECTORS.mode),
            minutes: getElement(SELECTORS.minutes),
            applyButton: getElement(SELECTORS.apply),
            feedback: getElement(SELECTORS.feedback)
        };
    }

    function isValidMode(mode) {
        return Object.prototype.hasOwnProperty.call(
            TIMER_MODES,
            mode
        );
    }

    function getTimerInput(mode) {
        const config = TIMER_MODES[mode];

        return config
            ? getElement(config.input)
            : null;
    }

    /* =====================================================
       2. ANALYTICS NAVIGATION
    ===================================================== */

    function moveAnalyticsAfterTimer() {
        const timerLink = getElement(
            SELECTORS.timerLink
        );

        const analyticsLink = getElement(
            SELECTORS.analyticsLink
        );

        if (!timerLink || !analyticsLink) {
            return false;
        }

        const parent = timerLink.parentElement;

        if (
            !parent ||
            analyticsLink.parentElement !== parent
        ) {
            return false;
        }

        if (timerLink.nextElementSibling !== analyticsLink) {
            timerLink.insertAdjacentElement(
                "afterend",
                analyticsLink
            );
        }

        return true;
    }

    /* =====================================================
       3. FEEDBACK
    ===================================================== */

    function showFeedback(message, status = "") {
        const feedback = getElement(
            SELECTORS.feedback
        );

        if (!feedback) return;

        feedback.textContent = message;
        feedback.dataset.state = status;

        feedback.setAttribute(
            "role",
            status === "error" ? "alert" : "status"
        );
    }

    function clearFeedback() {
        showFeedback("", "");
    }

    /* =====================================================
       4. LOAD SELECTED DURATION
    ===================================================== */

    function loadSelectedDuration() {
        const elements = getTimerElements();

        if (!elements.mode || !elements.minutes) {
            return false;
        }

        const mode = elements.mode.value;

        if (!isValidMode(mode)) {
            return false;
        }

        const config = TIMER_MODES[mode];
        const nativeInput = getTimerInput(mode);

        let value = config.fallback;

        if (nativeInput) {
            const parsed = Number(nativeInput.value);

            if (
                Number.isInteger(parsed) &&
                parsed >= 1 &&
                parsed <= 300
            ) {
                value = parsed;
            }
        }

        elements.minutes.value = String(value);

        return true;
    }

    /* =====================================================
       5. VALIDATE DURATION
    ===================================================== */

    function validateDuration(value) {
        const minutes = Number(value);

        if (!Number.isInteger(minutes)) {
            return {
                valid: false,
                message: "Please enter a whole number."
            };
        }

        if (minutes < 1 || minutes > 300) {
            return {
                valid: false,
                message: "Duration must be between 1 and 300 minutes."
            };
        }

        return {
            valid: true,
            value: minutes
        };
    }

    /* =====================================================
       6. APPLY CUSTOM DURATION
    ===================================================== */

    function applyCustomDuration() {
        const elements = getTimerElements();

        if (!elements.mode || !elements.minutes) {
            return false;
        }

        const mode = elements.mode.value;

        if (!isValidMode(mode)) {
            showFeedback(
                "Please select a valid timer mode.",
                "error"
            );

            return false;
        }

        const validation = validateDuration(
            elements.minutes.value
        );

        if (!validation.valid) {
            showFeedback(
                validation.message,
                "error"
            );

            elements.minutes.focus();

            return false;
        }

        const timer = window.FocuslyTimer;

        if (
            !timer ||
            typeof timer.setDuration !== "function"
        ) {
            showFeedback(
                "Timer is still loading. Please try again.",
                "error"
            );

            return false;
        }

        const minutes = validation.value;

        try {
            const result = timer.setDuration(
                mode,
                minutes
            );

            if (result === false) {
                showFeedback(
                    "Unable to update the timer duration.",
                    "error"
                );

                return false;
            }

            const nativeInput = getTimerInput(mode);

            if (nativeInput) {
                nativeInput.value = String(minutes);
            }

            showFeedback(
                "Custom duration applied successfully.",
                "success"
            );

            return true;

        } catch (error) {
            console.error(
                "[Focusly Enhancements] Timer update failed:",
                error
            );

            showFeedback(
                "Something went wrong while updating the timer.",
                "error"
            );

            return false;
        }
    }

    /* =====================================================
       7. CUSTOM TIMER EVENTS
    ===================================================== */

    function initializeCustomTimer() {
        const elements = getTimerElements();

        if (
            !elements.mode ||
            !elements.minutes ||
            !elements.applyButton
        ) {
            return false;
        }

        if (
            elements.applyButton.dataset.enhancementBound === "true"
        ) {
            return true;
        }

        elements.applyButton.dataset.enhancementBound = "true";

        elements.mode.addEventListener(
            "change",
            () => {
                loadSelectedDuration();
                clearFeedback();
            }
        );

        elements.minutes.addEventListener(
            "input",
            clearFeedback
        );

        elements.applyButton.addEventListener(
            "click",
            event => {
                event.preventDefault();
                applyCustomDuration();
            }
        );

        elements.minutes.addEventListener(
            "keydown",
            event => {
                if (event.key === "Enter") {
                    event.preventDefault();
                    applyCustomDuration();
                }
            }
        );

        loadSelectedDuration();

        return true;
    }

    /* =====================================================
       8. TIMER PAGE REFRESH
    ===================================================== */

    function refreshTimerControls() {
        const elements = getTimerElements();

        if (
            !elements.mode ||
            !elements.minutes
        ) {
            return false;
        }

        if (!isValidMode(elements.mode.value)) {
            elements.mode.value = "focus";
        }

        return loadSelectedDuration();
    }

    /* =====================================================
       9. INITIALIZATION
    ===================================================== */

    function initializeEnhancements() {
        moveAnalyticsAfterTimer();

        initializeCustomTimer();

        initialized = true;
    }

    function startRetry() {
        if (retryTimer) {
            clearInterval(retryTimer);
        }

        let attempts = 0;

        retryTimer = setInterval(() => {
            attempts++;

            initializeEnhancements();

            const elements = getTimerElements();

            const ready =
                elements.mode &&
                elements.minutes &&
                elements.applyButton;

            if (ready || attempts >= 20) {
                clearInterval(retryTimer);
                retryTimer = null;
            }
        }, 300);
    }

    /* =====================================================
       10. PAGE CHANGE SUPPORT
    ===================================================== */

    document.addEventListener(
        "focusly:page-changed",
        event => {
            const page = event.detail?.page;

            if (page === "timer") {
                initializeEnhancements();
                refreshTimerControls();
            }

            if (page === "analytics" || page === "timer") {
                moveAnalyticsAfterTimer();
            }
        }
    );

    /* =====================================================
       11. STORAGE / SETTINGS REFRESH
    ===================================================== */

    document.addEventListener(
        "focusly:settings-updated",
        () => {
            refreshTimerControls();
        }
    );

    document.addEventListener(
        "focusly:storage-updated",
        () => {
            refreshTimerControls();
        }
    );

    /* =====================================================
       12. STARTUP
    ===================================================== */

    function start() {
        initializeEnhancements();
        startRetry();
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            start,
            { once: true }
        );
    } else {
        start();
    }

    window.addEventListener(
        "load",
        initializeEnhancements,
        { once: true }
    );

    /* =====================================================
       13. PUBLIC API
    ===================================================== */

    window.FocuslyEnhancements = {
        version: VERSION,

        init: initializeEnhancements,

        refresh: refreshTimerControls,

        applyCustomDuration,

        moveAnalyticsAfterTimer,

        isInitialized: () => initialized
    };

    console.info(
        `[Focusly] Enhancements ${VERSION} loaded.`
    );

})();
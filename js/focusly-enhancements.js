/* =========================================================
   FOCUSLY — NAVIGATION + CUSTOM TIMER ENHANCEMENTS
   File: js/focusly-enhancements.js
   Version: 2.1.0
========================================================= */

(() => {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
    ===================================================== */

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


    /* =====================================================
       2. ANALYTICS NAVIGATION POSITION
    ===================================================== */

    function moveAnalyticsAfterTimer() {
        const timerLink = document.querySelector(
            '.sidebar-navigation [data-page="timer"]'
        );

        const analyticsLink = document.querySelector(
            '.sidebar-navigation [data-page="analytics"]'
        );

        if (!timerLink || !analyticsLink) {
            return;
        }

        if (
            timerLink.parentElement ===
            analyticsLink.parentElement
        ) {
            timerLink.insertAdjacentElement(
                "afterend",
                analyticsLink
            );
        }
    }


    /* =====================================================
       3. CUSTOM TIMER ELEMENTS
    ===================================================== */

    function getCustomTimerElements() {
        return {
            mode: document.getElementById(
                "focusly-custom-mode"
            ),

            minutes: document.getElementById(
                "focusly-custom-minutes"
            ),

            applyButton: document.getElementById(
                "focusly-apply-duration"
            ),

            feedback: document.getElementById(
                "focusly-duration-feedback"
            )
        };
    }


    /* =====================================================
       4. LOAD SELECTED MODE DURATION
    ===================================================== */

    function loadSelectedDuration(elements) {
        const mode = elements.mode.value;

        const config = TIMER_MODES[mode];

        if (!config) {
            return;
        }

        const nativeInput = document.querySelector(
            config.input
        );

        if (!nativeInput) {
            elements.minutes.value = config.fallback;
            return;
        }

        const value = Number(nativeInput.value);

        elements.minutes.value = (
            Number.isInteger(value) &&
            value >= 1 &&
            value <= 300
        )
            ? String(value)
            : String(config.fallback);
    }


    /* =====================================================
       5. FEEDBACK MESSAGE
    ===================================================== */

    function showFeedback(elements, message, status) {
        if (!elements.feedback) {
            return;
        }

        elements.feedback.textContent = message;

        elements.feedback.dataset.state = status;
    }


    /* =====================================================
       6. APPLY CUSTOM DURATION
    ===================================================== */

    function applyCustomDuration(elements) {
        const mode = elements.mode.value;

        const minutes = Number(
            elements.minutes.value
        );

        const config = TIMER_MODES[mode];

        if (!config) {
            showFeedback(
                elements,
                "Please select a valid timer mode.",
                "error"
            );

            return;
        }

        if (
            !Number.isInteger(minutes) ||
            minutes < 1 ||
            minutes > 300
        ) {
            showFeedback(
                elements,
                "Duration must be between 1 and 300 minutes.",
                "error"
            );

            return;
        }

        const timer = window.FocuslyTimer;

        if (
            !timer ||
            typeof timer.setDuration !== "function"
        ) {
            showFeedback(
                elements,
                "Timer is still loading. Please try again.",
                "error"
            );

            return;
        }

        const nativeInput = document.querySelector(
            config.input
        );

        if (nativeInput) {
            nativeInput.value = String(minutes);
        }

        timer.setDuration(mode, minutes);

        showFeedback(
            elements,
            "Custom duration applied successfully.",
            "success"
        );
    }


    /* =====================================================
       7. INITIALIZE CUSTOM TIMER
    ===================================================== */

    function initializeCustomTimer() {
        const elements = getCustomTimerElements();

        if (
            !elements.mode ||
            !elements.minutes ||
            !elements.applyButton
        ) {
            console.warn(
                "[Focusly Enhancements] Custom timer elements not found."
            );

            return;
        }

        if (
            elements.applyButton.dataset.enhancementBound === "true"
        ) {
            return;
        }

        elements.applyButton.dataset.enhancementBound = "true";

        elements.mode.addEventListener(
            "change",
            () => {
                loadSelectedDuration(elements);

                showFeedback(
                    elements,
                    "",
                    ""
                );
            }
        );

        elements.applyButton.addEventListener(
            "click",
            () => {
                applyCustomDuration(elements);
            }
        );

        elements.minutes.addEventListener(
            "input",
            () => {
                showFeedback(
                    elements,
                    "",
                    ""
                );
            }
        );

        loadSelectedDuration(elements);
    }


    /* =====================================================
       8. MAIN INITIALIZATION
    ===================================================== */

    function initializeEnhancements() {
        moveAnalyticsAfterTimer();

        initializeCustomTimer();
    }


    /* =====================================================
       9. STARTUP
    ===================================================== */

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeEnhancements,
            {
                once: true
            }
        );
    } else {
        initializeEnhancements();
    }

    window.addEventListener(
        "load",
        initializeEnhancements,
        {
            once: true
        }
    );

})();
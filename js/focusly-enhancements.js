/* =========================================================
   FOCUSLY — NAVIGATION + CUSTOM TIMER ENHANCEMENTS
   Add-on module. Keeps existing Focusly modules intact.
========================================================= */
(() => {
    "use strict";

    const MODES = [
        { key: "focus", label: "Focus", selector: "#focus-duration", fallback: 25 },
        { key: "shortBreak", label: "Short Break", selector: "#short-break-duration", fallback: 5 },
        { key: "longBreak", label: "Long Break", selector: "#long-break-duration", fallback: 20 }
    ];

    function moveAnalyticsAfterTimer() {
        const sidebar = document.querySelector(
            '.sidebar-navigation [data-page="timer"]'
        );
        const analytics = document.querySelector(
            '.sidebar-navigation [data-page="analytics"]'
        );

        if (sidebar && analytics && sidebar.parentElement === analytics.parentElement) {
            sidebar.insertAdjacentElement("afterend", analytics);
        }
    }

    function buildCustomDurationEditor() {
        const page = document.querySelector("#page-timer");
        const settingsCard = page?.querySelector(".timer-side-panel .dashboard-card");
        if (!settingsCard || settingsCard.querySelector(".focusly-custom-duration")) return;

        const section = document.createElement("section");
        section.className = "focusly-custom-duration";
        section.setAttribute("aria-labelledby", "focusly-custom-duration-title");
        section.innerHTML = `
            <div class="focusly-custom-heading">
                <div>
                    <span class="focusly-custom-eyebrow">PERSONALIZE YOUR SESSION</span>
                    <h4 id="focusly-custom-duration-title">Custom Duration</h4>
                </div>
                <span class="focusly-custom-badge">Up to 5 hours</span>
            </div>
            <label class="focusly-custom-label" for="focusly-duration-mode">Apply to</label>
            <select id="focusly-duration-mode" class="focusly-custom-input">
                <option value="focus">Focus</option>
                <option value="shortBreak">Short Break</option>
                <option value="longBreak">Long Break</option>
            </select>
            <div class="focusly-duration-fields">
                <label>
                    <span>Hours</span>
                    <input id="focusly-duration-hours" class="focusly-custom-input"
                        type="number" inputmode="numeric" min="0" max="5" value="0">
                </label>
                <label>
                    <span>Minutes</span>
                    <input id="focusly-duration-minutes" class="focusly-custom-input"
                        type="number" inputmode="numeric" min="0" max="59" value="25">
                </label>
            </div>
            <p class="focusly-custom-hint">Choose a duration from 1 minute to 5 hours.</p>
            <button type="button" id="focusly-apply-duration" class="focusly-apply-button">
                Apply Custom Duration
            </button>
            <p id="focusly-duration-feedback" class="focusly-duration-feedback"
                role="status" aria-live="polite"></p>
        `;

        settingsCard.appendChild(section);

        const modeSelect = section.querySelector("#focusly-duration-mode");
        const hoursInput = section.querySelector("#focusly-duration-hours");
        const minutesInput = section.querySelector("#focusly-duration-minutes");
        const feedback = section.querySelector("#focusly-duration-feedback");

        function loadCurrentDuration() {
            const mode = modeSelect.value;
            const modeConfig = MODES.find(item => item.key === mode);
            const nativeSelect = document.querySelector(modeConfig.selector);
            const total = Math.max(1, Number(nativeSelect?.value || modeConfig.fallback));
            hoursInput.value = String(Math.floor(total / 60));
            minutesInput.value = String(total % 60);
        }

        modeSelect.addEventListener("change", loadCurrentDuration);
        loadCurrentDuration();

        section.querySelector("#focusly-apply-duration").addEventListener("click", () => {
            const hours = Number(hoursInput.value);
            const minutes = Number(minutesInput.value);

            if (!Number.isInteger(hours) || !Number.isInteger(minutes) ||
                hours < 0 || hours > 5 || minutes < 0 || minutes > 59) {
                feedback.textContent = "Enter valid hours and minutes.";
                feedback.dataset.state = "error";
                return;
            }

            const totalMinutes = hours * 60 + minutes;
            if (totalMinutes < 1 || totalMinutes > 300) {
                feedback.textContent = "Duration must be between 1 minute and 5 hours.";
                feedback.dataset.state = "error";
                return;
            }

            const mode = modeSelect.value;
            const modeConfig = MODES.find(item => item.key === mode);
            const nativeSelect = document.querySelector(modeConfig.selector);

            // Keep the original select in sync for compatibility with existing settings.
            if (nativeSelect) {
                let option = Array.from(nativeSelect.options)
                    .find(item => Number(item.value) === totalMinutes);
                if (!option) {
                    option = new Option(`${totalMinutes} Minutes`, String(totalMinutes));
                    nativeSelect.add(option);
                }
                nativeSelect.value = String(totalMinutes);
            }

            if (window.FocuslyTimer?.setDuration) {
                window.FocuslyTimer.setDuration(mode, totalMinutes);
                feedback.textContent = "Custom duration applied and saved.";
                feedback.dataset.state = "success";
            } else {
                feedback.textContent = "Timer is still loading. Please try again.";
                feedback.dataset.state = "error";
            }
        });
    }

    function init() {
        moveAnalyticsAfterTimer();
        buildCustomDurationEditor();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, { once: true });
    } else {
        init();
    }

    // Focusly's timer module may initialize after this add-on on some deployments.
    window.addEventListener("load", init, { once: true });
})();

/* =========================================================
   FOCUSLY — SETTINGS CENTER
   File: js/settings.js
   Version: 3.0.0

   Features:
   - Profile management
   - Light / Dark theme
   - Daily study goal
   - Focus timer preferences
   - Application preferences
   - Local backup export
   - Backup restore
   - Storage monitoring
   - Database reset
   - Responsive settings interface

   Storage: FocuslyStorage
========================================================= */

(function (window, document) {
    "use strict";

    const SETTINGS_KEY = "settings";
    const PROFILE_KEY = "profile";

    const DEFAULT_SETTINGS = {
        theme: "light",
        dailyStudyGoal: 180,
        focusDuration: 25,
        shortBreakDuration: 5,
        longBreakDuration: 15,
        sessionsBeforeLongBreak: 4,
        soundEnabled: true,
        animationsEnabled: true,
        autoSaveEnabled: true,
        showMotivation: true,
        weekStartsOn: "monday",
        timeFormat: "12h"
    };

    const DEFAULT_PROFILE = {
        name: "Student",
        email: "",
        institution: "",
        studyLevel: "",
        bio: ""
    };

    const state = {
        settings: { ...DEFAULT_SETTINGS },
        profile: { ...DEFAULT_PROFILE },
        activeTab: "profile",
        initialized: false,
        eventsBound: false
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        Array.from(root.querySelectorAll(selector));

    const getPage = () =>
        $("#page-settings");

    const query = selector => {
        const page = getPage();
        return page ? $(selector, page) : null;
    };

    const queryAll = selector => {
        const page = getPage();
        return page ? $$(selector, page) : [];
    };

    /* =====================================================
       1. UTILITIES
    ===================================================== */

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.showToast === "function"
        ) {
            window.FocuslyApp.showToast(message, type);
            return;
        }

        console.log("[Focusly Settings]", message);
    }

    async function confirmAction(message) {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.confirmAction === "function"
        ) {
            return Boolean(
                await window.FocuslyApp.confirmAction(message)
            );
        }

        return window.confirm(message);
    }

    function getStorage() {
        if (!window.FocuslyStorage) {
            throw new Error(
                "Focusly storage is not available."
            );
        }

        return window.FocuslyStorage;
    }

    function dispatch(name, detail = {}) {
        window.dispatchEvent(
            new CustomEvent(name, { detail })
        );
    }

    function validNumber(value, min, max) {
        const number = Number(value);

        return (
            Number.isInteger(number) &&
            number >= min &&
            number <= max
        );
    }

    function formatBytes(bytes) {
        const value = Math.max(
            0,
            Number(bytes) || 0
        );

        if (value < 1024) {
            return `${value} Bytes`;
        }

        if (value < 1024 * 1024) {
            return `${(value / 1024).toFixed(2)} KB`;
        }

        return `${(value / (1024 * 1024)).toFixed(2)} MB`;
    }

    function formatMinutes(minutes) {
        const value = Math.max(
            0,
            Number(minutes) || 0
        );

        const hours = Math.floor(value / 60);
        const remaining = value % 60;

        if (hours && remaining) {
            return `${hours}h ${remaining}m`;
        }

        if (hours) {
            return `${hours} hour${hours === 1 ? "" : "s"}`;
        }

        return `${remaining} minutes`;
    }

    function safeValue(value, fallback = "") {
        return value === null || value === undefined
            ? fallback
            : value;
    }

    /* =====================================================
       2. STORAGE
    ===================================================== */

    function readSettings() {
        try {
            const storage = getStorage();

            const saved = typeof storage.getSettings === "function"
                ? storage.getSettings()
                : storage.get(SETTINGS_KEY);

            state.settings = {
                ...DEFAULT_SETTINGS,
                ...(saved && typeof saved === "object"
                    ? saved
                    : {})
            };

            state.settings.theme =
                state.settings.theme === "dark"
                    ? "dark"
                    : "light";

            state.settings.weekStartsOn =
                state.settings.weekStartsOn === "sunday"
                    ? "sunday"
                    : "monday";

            state.settings.timeFormat =
                state.settings.timeFormat === "24h"
                    ? "24h"
                    : "12h";

        } catch (error) {
            console.error(
                "[Focusly Settings] Settings loading error:",
                error
            );

            state.settings = { ...DEFAULT_SETTINGS };
        }
    }

    function writeSettings() {
        try {
            const storage = getStorage();

            if (typeof storage.updateSettings === "function") {
                storage.updateSettings({
                    ...state.settings
                });
            } else if (typeof storage.set === "function") {
                storage.set(
                    SETTINGS_KEY,
                    { ...state.settings }
                );
            } else {
                throw new Error(
                    "Settings saving is unavailable."
                );
            }

            dispatch("focusly:settings-updated", {
                ...state.settings
            });

            return true;

        } catch (error) {
            console.error(
                "[Focusly Settings] Settings saving error:",
                error
            );

            notify(
                "Unable to save settings.",
                "error"
            );

            return false;
        }
    }

    function readProfile() {
        try {
            const storage = getStorage();

            const saved = typeof storage.getProfile === "function"
                ? storage.getProfile()
                : storage.get(PROFILE_KEY);

            state.profile = {
                ...DEFAULT_PROFILE,
                ...(saved && typeof saved === "object"
                    ? saved
                    : {})
            };

        } catch (error) {
            console.error(
                "[Focusly Settings] Profile loading error:",
                error
            );

            state.profile = { ...DEFAULT_PROFILE };
        }
    }

    function writeProfile() {
        try {
            const storage = getStorage();

            if (typeof storage.updateProfile === "function") {
                storage.updateProfile({
                    ...state.profile
                });
            } else if (typeof storage.set === "function") {
                storage.set(
                    PROFILE_KEY,
                    { ...state.profile }
                );
            } else {
                throw new Error(
                    "Profile saving is unavailable."
                );
            }

            dispatch("focusly:profile-updated", {
                ...state.profile
            });

            return true;

        } catch (error) {
            console.error(
                "[Focusly Settings] Profile saving error:",
                error
            );

            notify(
                "Unable to save profile.",
                "error"
            );

            return false;
        }
    }

    /* =====================================================
       3. THEME MANAGEMENT
    ===================================================== */

    function applyTheme(theme, save = true) {
        const selectedTheme =
            theme === "dark" ? "dark" : "light";

        const changed =
            state.settings.theme !== selectedTheme;

        state.settings.theme = selectedTheme;

        document.documentElement.setAttribute(
            "data-theme",
            selectedTheme
        );

        document.documentElement.classList.toggle(
            "dark-theme",
            selectedTheme === "dark"
        );

        if (document.body) {
            document.body.classList.toggle(
                "dark-theme",
                selectedTheme === "dark"
            );
        }

        syncThemeControls();
        renderThemeControls();

        if (save && changed) {
            writeSettings();
        }

        dispatch("focusly:theme-changed", {
            theme: selectedTheme
        });

        return selectedTheme;
    }

    function renderThemeControls() {
        const light = query("#st-theme-light");
        const dark = query("#st-theme-dark");

        if (light) {
            const active =
                state.settings.theme === "light";

            light.classList.toggle("active", active);

            light.setAttribute(
                "aria-pressed",
                String(active)
            );
        }

        if (dark) {
            const active =
                state.settings.theme === "dark";

            dark.classList.toggle("active", active);

            dark.setAttribute(
                "aria-pressed",
                String(active)
            );
        }
    }

    function syncThemeControls() {
        const selectors = [
            "#theme-toggle",
            "#settings-theme",
            "#dark-mode-toggle",
            "#theme-switch",
            "[data-theme-toggle]"
        ];

        selectors.forEach(selector => {
            $$(selector).forEach(control => {
                if (
                    control instanceof HTMLSelectElement
                ) {
                    control.value = state.settings.theme;
                }

                if (
                    control instanceof HTMLInputElement &&
                    control.type === "checkbox"
                ) {
                    control.checked =
                        state.settings.theme === "dark";
                }

                control.setAttribute(
                    "aria-pressed",
                    String(state.settings.theme === "dark")
                );
            });
        });
    }

    function handleExternalThemeChange(event) {
        const theme = event.detail?.theme;

        if (
            theme !== "light" &&
            theme !== "dark"
        ) {
            return;
        }

        state.settings.theme = theme;

        document.documentElement.setAttribute(
            "data-theme",
            theme
        );

        document.documentElement.classList.toggle(
            "dark-theme",
            theme === "dark"
        );

        if (document.body) {
            document.body.classList.toggle(
                "dark-theme",
                theme === "dark"
            );
        }

        renderThemeControls();
        syncThemeControls();
    }

    /* =====================================================
       4. SETTINGS INTERFACE
    ===================================================== */

    function createInterface() {
        const page = getPage();

        if (!page) {
            return false;
        }

        let container = $("#settings-container", page);

        if (!container) {
            container = document.createElement("div");
            container.id = "settings-container";
            page.appendChild(container);
        }

        container.innerHTML = `
            <div class="st-app">

                <style>
                    .st-app {
                        --st-primary: #5B5CE2;
                        --st-secondary: #27B7A5;
                        --st-card: var(--bg-card, #FFFFFF);
                        --st-bg: var(--bg-primary, #F5F6FA);
                        --st-text: var(--text-primary, #20243A);
                        --st-muted: var(--text-muted, #777E91);
                        color: var(--st-text);
                        padding: 8px 0 40px;
                    }

                    .st-app * {
                        box-sizing: border-box;
                    }

                    .st-header {
                        margin-bottom: 23px;
                    }

                    .st-header h2 {
                        font-size: 25px;
                        margin: 0 0 6px;
                        font-weight: 800;
                    }

                    .st-header p {
                        margin: 0;
                        font-size: 13px;
                        color: var(--st-muted);
                    }

                    .st-layout {
                        display: grid;
                        grid-template-columns: 215px minmax(0, 1fr);
                        gap: 18px;
                        align-items: start;
                    }

                    .st-sidebar {
                        background: var(--st-card);
                        border: 1px solid var(--border-color, #E8EAF0);
                        border-radius: 16px;
                        padding: 10px;
                        position: sticky;
                        top: 15px;
                    }

                    .st-nav {
                        width: 100%;
                        border: 0;
                        background: transparent;
                        color: var(--st-muted);
                        display: flex;
                        align-items: center;
                        gap: 10px;
                        padding: 12px;
                        border-radius: 10px;
                        text-align: left;
                        cursor: pointer;
                        font-size: 12px;
                        font-weight: 700;
                        margin-bottom: 3px;
                        transition: background .2s, color .2s;
                    }

                    .st-nav:hover {
                        background: var(--st-bg);
                    }

                    .st-nav.active {
                        color: var(--st-primary);
                        background: rgba(91,92,226,.11);
                    }

                    .st-content {
                        min-width: 0;
                    }

                    .st-section {
                        display: none;
                        background: var(--st-card);
                        border: 1px solid var(--border-color, #E8EAF0);
                        border-radius: 17px;
                        padding: 21px;
                        margin-bottom: 16px;
                    }

                    .st-section.active {
                        display: block;
                        animation: stFade .2s ease;
                    }

                    @keyframes stFade {
                        from {
                            opacity: 0;
                            transform: translateY(5px);
                        }

                        to {
                            opacity: 1;
                            transform: translateY(0);
                        }
                    }

                    .st-section h3 {
                        margin: 0 0 6px;
                        font-size: 17px;
                    }

                    .st-description {
                        font-size: 11px;
                        color: var(--st-muted);
                        margin: 0 0 20px;
                        line-height: 1.6;
                    }

                    .st-field {
                        margin-bottom: 17px;
                    }

                    .st-field label {
                        display: block;
                        font-size: 12px;
                        font-weight: 700;
                        margin-bottom: 7px;
                    }

                    .st-input,
                    .st-select,
                    .st-textarea {
                        width: 100%;
                        padding: 12px;
                        border: 1px solid var(--border-color, #DDD);
                        border-radius: 10px;
                        background: var(--st-card);
                        color: var(--st-text);
                        font: inherit;
                        font-size: 12px;
                        outline: none;
                    }

                    .st-input:focus,
                    .st-select:focus,
                    .st-textarea:focus {
                        border-color: var(--st-primary);
                        box-shadow: 0 0 0 3px rgba(91,92,226,.1);
                    }

                    .st-textarea {
                        min-height: 90px;
                        resize: vertical;
                    }

                    .st-grid {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 14px;
                    }

                    .st-btn {
                        border: 0;
                        border-radius: 10px;
                        padding: 11px 16px;
                        font-size: 12px;
                        font-weight: 700;
                        cursor: pointer;
                        transition: transform .2s, opacity .2s;
                    }

                    .st-btn:hover {
                        transform: translateY(-1px);
                    }

                    .st-btn:disabled {
                        opacity: .55;
                        cursor: not-allowed;
                        transform: none;
                    }

                    .st-primary {
                        background: var(--st-primary);
                        color: white;
                    }

                    .st-secondary {
                        background: var(--st-bg);
                        color: var(--st-text);
                    }

                    .st-danger {
                        background: #FDE8E8;
                        color: #B42318;
                    }

                    .st-actions {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 9px;
                        margin-top: 18px;
                    }

                    .st-theme-grid {
                        display: grid;
                        grid-template-columns: repeat(2, 1fr);
                        gap: 12px;
                        margin: 15px 0 22px;
                    }

                    .st-theme-card {
                        border: 2px solid var(--border-color, #DDD);
                        border-radius: 13px;
                        background: var(--st-card);
                        padding: 14px;
                        text-align: left;
                        color: var(--st-text);
                        cursor: pointer;
                    }

                    .st-theme-card.active {
                        border-color: var(--st-primary);
                        background: rgba(91,92,226,.06);
                    }

                    .st-theme-preview {
                        height: 65px;
                        border-radius: 8px;
                        margin-bottom: 10px;
                        padding: 9px;
                    }

                    .st-theme-preview.light {
                        background: #F2F3F8;
                    }

                    .st-theme-preview.dark {
                        background: #1C2030;
                    }

                    .st-theme-preview span {
                        display: block;
                        width: 55%;
                        height: 7px;
                        border-radius: 5px;
                        background: #5B5CE2;
                        margin-bottom: 7px;
                    }

                    .st-theme-preview i {
                        display: block;
                        width: 80%;
                        height: 24px;
                        border-radius: 5px;
                        background: #FFFFFF;
                    }

                    .st-theme-preview.dark i {
                        background: #30364A;
                    }

                    .st-setting-row {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 15px;
                        padding: 15px 0;
                        border-bottom: 1px solid var(--border-color, #EEE);
                    }

                    .st-setting-row strong {
                        display: block;
                        font-size: 12px;
                    }

                    .st-setting-row small {
                        display: block;
                        color: var(--st-muted);
                        font-size: 10px;
                        margin-top: 4px;
                        line-height: 1.5;
                    }

                    .st-switch {
                        width: 42px;
                        height: 23px;
                        appearance: none;
                        background: #D0D4DE;
                        border-radius: 20px;
                        position: relative;
                        cursor: pointer;
                        flex-shrink: 0;
                    }

                    .st-switch::before {
                        content: "";
                        position: absolute;
                        width: 17px;
                        height: 17px;
                        border-radius: 50%;
                        background: white;
                        top: 3px;
                        left: 3px;
                        transition: .2s;
                    }

                    .st-switch:checked {
                        background: var(--st-primary);
                    }

                    .st-switch:checked::before {
                        transform: translateX(19px);
                    }

                    .st-progress {
                        height: 10px;
                        background: var(--st-bg);
                        border-radius: 20px;
                        overflow: hidden;
                        margin: 12px 0;
                    }

                    .st-progress-fill {
                        height: 100%;
                        width: 0;
                        background: linear-gradient(
                            90deg,
                            var(--st-primary),
                            var(--st-secondary)
                        );
                        border-radius: 20px;
                        transition: width .3s;
                    }

                    .st-info-card {
                        padding: 17px;
                        border-radius: 13px;
                        background: var(--st-bg);
                        margin-top: 15px;
                    }

                    .st-info-card p {
                        color: var(--st-muted);
                        font-size: 11px;
                        line-height: 1.7;
                        margin-bottom: 0;
                    }

                    .st-danger-zone {
                        border: 1px solid #F2B8B5;
                        background: rgba(220,53,69,.04);
                        border-radius: 13px;
                        padding: 17px;
                        margin-top: 25px;
                    }

                    .st-danger-zone h4 {
                        color: #B42318;
                        margin: 0 0 7px;
                    }

                    .st-danger-zone p {
                        font-size: 11px;
                        line-height: 1.7;
                        color: var(--st-muted);
                    }

                    .st-goal-preview {
                        font-size: 12px;
                        color: var(--st-primary);
                        font-weight: 700;
                        margin-top: 8px;
                    }

                    .st-version {
                        color: var(--st-muted);
                        font-size: 11px;
                    }

                    @media(max-width:750px) {
                        .st-layout {
                            grid-template-columns: 1fr;
                        }

                        .st-sidebar {
                            position: static;
                            display: flex;
                            overflow-x: auto;
                            gap: 5px;
                        }

                        .st-nav {
                            width: auto;
                            min-width: max-content;
                            margin: 0;
                        }

                        .st-section {
                            padding: 16px;
                        }
                    }

                    @media(max-width:480px) {
                        .st-grid {
                            grid-template-columns: 1fr;
                        }

                        .st-header h2 {
                            font-size: 22px;
                        }

                        .st-theme-card {
                            padding: 9px;
                        }

                        .st-setting-row {
                            align-items: flex-start;
                        }
                    }

                    @media(prefers-reduced-motion: reduce) {
                        .st-app *,
                        .st-app *::before,
                        .st-app *::after {
                            animation-duration: .01ms !important;
                            transition-duration: .01ms !important;
                        }
                    }

                    html.reduce-animations .st-app *,
                    html.reduce-animations .st-app *::before,
                    html.reduce-animations .st-app *::after {
                        animation: none !important;
                        transition: none !important;
                    }
                </style>

                <div class="st-header">
                    <h2>Settings</h2>
                    <p>Personalize your Focusly experience.</p>
                </div>

                <div class="st-layout">

                    <aside class="st-sidebar" aria-label="Settings sections">
                        <button type="button" class="st-nav active" data-tab="profile">Profile</button>
                        <button type="button" class="st-nav" data-tab="appearance">Appearance</button>
                        <button type="button" class="st-nav" data-tab="study">Study Goals</button>
                        <button type="button" class="st-nav" data-tab="timer">Timer</button>
                        <button type="button" class="st-nav" data-tab="preferences">Preferences</button>
                        <button type="button" class="st-nav" data-tab="data">Data & Backup</button>
                        <button type="button" class="st-nav" data-tab="about">About</button>
                    </aside>

                    <div class="st-content">

                        <section class="st-section active" data-section="profile">
                            <h3>Personal Profile</h3>
                            <p class="st-description">Manage your personal study profile. This information stays in this browser.</p>

                            <form id="st-profile-form">
                                <div class="st-field">
                                    <label for="st-name">Full Name</label>
                                    <input class="st-input" id="st-name" maxlength="80" required>
                                </div>

                                <div class="st-grid">
                                    <div class="st-field">
                                        <label for="st-email">Email</label>
                                        <input class="st-input" id="st-email" type="email" maxlength="150">
                                    </div>

                                    <div class="st-field">
                                        <label for="st-institution">School / Institution</label>
                                        <input class="st-input" id="st-institution" maxlength="150">
                                    </div>
                                </div>

                                <div class="st-field">
                                    <label for="st-level">Study Level</label>
                                    <select class="st-select" id="st-level">
                                        <option value="">Select your level</option>
                                        <option value="Middle School">Middle School</option>
                                        <option value="High School">High School</option>
                                        <option value="Higher Secondary">Higher Secondary</option>
                                        <option value="College">College</option>
                                        <option value="University">University</option>
                                        <option value="Other">Other</option>
                                    </select>
                                </div>

                                <div class="st-field">
                                    <label for="st-bio">About Me</label>
                                    <textarea class="st-textarea" id="st-bio" maxlength="500" placeholder="Write a short introduction..."></textarea>
                                </div>

                                <div class="st-actions">
                                    <button class="st-btn st-primary" type="submit">Save Profile</button>
                                </div>
                            </form>
                        </section>

                        <section class="st-section" data-section="appearance">
                            <h3>Appearance</h3>
                            <p class="st-description">Choose the visual theme of your workspace.</p>

                            <div class="st-theme-grid">
                                <button type="button" class="st-theme-card" id="st-theme-light" data-theme-choice="light">
                                    <div class="st-theme-preview light"><span></span><i></i></div>
                                    <strong>Light Mode</strong>
                                </button>

                                <button type="button" class="st-theme-card" id="st-theme-dark" data-theme-choice="dark">
                                    <div class="st-theme-preview dark"><span></span><i></i></div>
                                    <strong>Dark Mode</strong>
                                </button>
                            </div>

                            <div class="st-info-card">
                                <strong>Theme Preference</strong>
                                <p>Your selected theme is saved locally and applied when Focusly opens again.</p>
                            </div>
                        </section>

                        <section class="st-section" data-section="study">
                            <h3>Daily Study Goal</h3>
                            <p class="st-description">Set a realistic daily study target.</p>

                            <form id="st-goal-form">
                                <div class="st-field">
                                    <label for="st-daily-goal">Daily Goal (Minutes)</label>
                                    <input class="st-input" id="st-daily-goal" type="number" min="1" max="1440" required>
                                    <div class="st-goal-preview" id="st-goal-preview"></div>
                                </div>

                                <div class="st-info-card">
                                    <strong>Study Goal Tip</strong>
                                    <p>Choose a manageable target that fits your schedule. You can change it whenever your routine changes.</p>
                                </div>

                                <div class="st-actions">
                                    <button class="st-btn st-primary" type="submit">Save Study Goal</button>
                                </div>
                            </form>
                        </section>

                        <section class="st-section" data-section="timer">
                            <h3>Focus Timer Settings</h3>
                            <p class="st-description">Customize your focus and break durations.</p>

                            <form id="st-timer-form">
                                <div class="st-grid">
                                    <div class="st-field">
                                        <label for="st-focus">Focus Duration (Minutes)</label>
                                        <input class="st-input" id="st-focus" type="number" min="1" max="180" required>
                                    </div>

                                    <div class="st-field">
                                        <label for="st-short-break">Short Break (Minutes)</label>
                                        <input class="st-input" id="st-short-break" type="number" min="1" max="60" required>
                                    </div>

                                    <div class="st-field">
                                        <label for="st-long-break">Long Break (Minutes)</label>
                                        <input class="st-input" id="st-long-break" type="number" min="1" max="90" required>
                                    </div>

                                    <div class="st-field">
                                        <label for="st-long-after">Sessions Before Long Break</label>
                                        <input class="st-input" id="st-long-after" type="number" min="1" max="12" required>
                                    </div>
                                </div>

                                <div class="st-info-card">
                                    <strong>Current Timer Plan</strong>
                                    <p id="st-timer-summary"></p>
                                </div>

                                <div class="st-actions">
                                    <button class="st-btn st-primary" type="submit">Save Timer Settings</button>
                                </div>
                            </form>
                        </section>

                        <section class="st-section" data-section="preferences">
                            <h3>Application Preferences</h3>
                            <p class="st-description">Control how Focusly behaves.</p>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Sound Effects</strong>
                                    <small>Enable supported interface sounds.</small>
                                </div>
                                <input class="st-switch" type="checkbox" id="st-sound">
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Animations</strong>
                                    <small>Enable interface animations.</small>
                                </div>
                                <input class="st-switch" type="checkbox" id="st-animations">
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Auto Save</strong>
                                    <small>Enable automatic saving where supported.</small>
                                </div>
                                <input class="st-switch" type="checkbox" id="st-autosave">
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Motivational Messages</strong>
                                    <small>Show motivational messages in supported sections.</small>
                                </div>
                                <input class="st-switch" type="checkbox" id="st-motivation">
                            </div>

                            <div class="st-field" style="margin-top:20px">
                                <label for="st-week-start">First Day of the Week</label>
                                <select class="st-select" id="st-week-start">
                                    <option value="monday">Monday</option>
                                    <option value="sunday">Sunday</option>
                                </select>
                            </div>

                            <div class="st-field">
                                <label for="st-time-format">Time Format</label>
                                <select class="st-select" id="st-time-format">
                                    <option value="12h">12-hour format</option>
                                    <option value="24h">24-hour format</option>
                                </select>
                            </div>

                            <div class="st-actions">
                                <button type="button" class="st-btn st-primary" id="st-save-preferences">Save Preferences</button>
                            </div>
                        </section>

                        <section class="st-section" data-section="data">
                            <h3>Data & Backup</h3>
                            <p class="st-description">Your Focusly information is stored in this browser using LocalStorage.</p>

                            <div class="st-info-card">
                                <strong>Browser Storage Usage</strong>
                                <p id="st-storage-text">Checking storage...</p>
                                <div class="st-progress">
                                    <div class="st-progress-fill" id="st-storage-fill"></div>
                                </div>
                                <p id="st-storage-detail">Storage information is approximate.</p>
                                <button type="button" class="st-btn st-secondary" id="st-refresh-storage">Refresh Storage Information</button>
                            </div>

                            <div class="st-info-card">
                                <strong>Export Backup</strong>
                                <p>Download a JSON backup of your Focusly database. Keep it somewhere safe.</p>
                                <div class="st-actions">
                                    <button type="button" class="st-btn st-primary" id="st-export">Download Backup</button>
                                </div>
                            </div>

                            <div class="st-info-card">
                                <strong>Restore Backup</strong>
                                <p>Restore a previously downloaded Focusly JSON backup. Restoring replaces your current database.</p>

                                <div class="st-field">
                                    <label for="st-import-file">Select Backup File</label>
                                    <input type="file" id="st-import-file" accept=".json,application/json" class="st-input">
                                </div>

                                <div class="st-actions">
                                    <button type="button" class="st-btn st-secondary" id="st-import">Restore Backup</button>
                                </div>
                            </div>

                            <div class="st-danger-zone">
                                <h4>Reset Focusly Data</h4>
                                <p>This action resets the locally stored Focusly database. Export a backup before proceeding. This action cannot be undone.</p>
                                <button type="button" class="st-btn st-danger" id="st-reset">Reset App Data</button>
                            </div>
                        </section>

                        <section class="st-section" data-section="about">
                            <h3>About Focusly</h3>

                            <div class="st-info-card">
                                <div style="font-size:30px">F</div>
                                <h2 style="margin:8px 0">Focusly</h2>
                                <p>Your personal study and productivity workspace.</p>
                            </div>

                            <div class="st-setting-row">
                                <strong>Application</strong>
                                <span>Focusly</span>
                            </div>

                            <div class="st-setting-row">
                                <strong>Version</strong>
                                <span class="st-version">3.0.0</span>
                            </div>

                            <div class="st-setting-row">
                                <strong>Data Storage</strong>
                                <span>Browser LocalStorage</span>
                            </div>

                            <div class="st-info-card">
                                <strong>Privacy Information</strong>
                                <p>Focusly stores application data locally in your browser. Data is not automatically synchronized between devices. Clearing browser data may remove your locally saved information.</p>
                            </div>
                        </section>

                    </div>
                </div>
            </div>
        `;

        return true;
    }

    /* =====================================================
       5. RENDER PROFILE
    ===================================================== */

    function renderProfile() {
        const fields = {
            "#st-name": state.profile.name,
            "#st-email": state.profile.email,
            "#st-institution": state.profile.institution,
            "#st-level": state.profile.studyLevel,
            "#st-bio": state.profile.bio
        };

        Object.entries(fields).forEach(([selector, value]) => {
            const element = query(selector);

            if (element) {
                element.value = safeValue(value);
            }
        });
    }

    /* =====================================================
       6. RENDER SETTINGS
    ===================================================== */

    function renderSettings() {
        const settings = state.settings;

        const values = {
            "#st-daily-goal": settings.dailyStudyGoal,
            "#st-focus": settings.focusDuration,
            "#st-short-break": settings.shortBreakDuration,
            "#st-long-break": settings.longBreakDuration,
            "#st-long-after": settings.sessionsBeforeLongBreak,
            "#st-week-start": settings.weekStartsOn,
            "#st-time-format": settings.timeFormat
        };

        Object.entries(values).forEach(([selector, value]) => {
            const element = query(selector);

            if (element) {
                element.value = value;
            }
        });

        const switches = {
            "#st-sound": settings.soundEnabled,
            "#st-animations": settings.animationsEnabled,
            "#st-autosave": settings.autoSaveEnabled,
            "#st-motivation": settings.showMotivation
        };

        Object.entries(switches).forEach(([selector, value]) => {
            const element = query(selector);

            if (element) {
                element.checked = Boolean(value);
            }
        });

        updateGoalPreview();
        updateTimerSummary();
        renderThemeControls();
        syncThemeControls();

        document.documentElement.classList.toggle(
            "reduce-animations",
            !settings.animationsEnabled
        );
    }

    /* =====================================================
       7. PROFILE SAVE
    ===================================================== */

    function saveProfile(event) {
        event.preventDefault();

        const name =
            query("#st-name")?.value.trim() || "";

        const email =
            query("#st-email")?.value.trim() || "";

        const emailInput =
            query("#st-email");

        if (!name) {
            notify(
                "Please enter your name.",
                "error"
            );
            return;
        }

        if (
            email &&
            emailInput &&
            !emailInput.checkValidity()
        ) {
            notify(
                "Please enter a valid email address.",
                "error"
            );
            return;
        }

        const previousProfile = {
            ...state.profile
        };

        state.profile = {
            ...state.profile,
            name,
            email,
            institution:
                query("#st-institution")?.value.trim() || "",
            studyLevel:
                query("#st-level")?.value || "",
            bio:
                query("#st-bio")?.value.trim() || ""
        };

        if (writeProfile()) {
            notify("Profile updated successfully.");
        } else {
            state.profile = previousProfile;
        }
    }

    /* =====================================================
       8. STUDY GOAL
    ===================================================== */

    function updateGoalPreview() {
        const input = query("#st-daily-goal");
        const preview = query("#st-goal-preview");

        if (!input || !preview) {
            return;
        }

        const minutes = Number(input.value) || 0;

        preview.textContent = minutes > 0
            ? `${formatMinutes(minutes)} Daily`
            : "Set a daily goal";
    }

    function saveStudyGoal(event) {
        event.preventDefault();

        const value = Number(
            query("#st-daily-goal")?.value
        );

        if (!validNumber(value, 1, 1440)) {
            notify(
                "Enter a valid daily goal between 1 and 1440 minutes.",
                "error"
            );
            return;
        }

        const previous = state.settings.dailyStudyGoal;

        state.settings.dailyStudyGoal = value;

        if (writeSettings()) {
            notify("Study goal saved.");
        } else {
            state.settings.dailyStudyGoal = previous;
        }
    }

    /* =====================================================
       9. TIMER SETTINGS
    ===================================================== */

    function updateTimerSummary() {
        const summary = query("#st-timer-summary");

        if (!summary) {
            return;
        }

        summary.textContent =
            `${state.settings.focusDuration} minutes focus · ` +
            `${state.settings.shortBreakDuration} minutes short break · ` +
            `${state.settings.longBreakDuration} minutes long break · ` +
            `${state.settings.sessionsBeforeLongBreak} sessions before long break`;
    }

    function saveTimerSettings(event) {
        event.preventDefault();

        const focus =
            Number(query("#st-focus")?.value);

        const shortBreak =
            Number(query("#st-short-break")?.value);

        const longBreak =
            Number(query("#st-long-break")?.value);

        const sessions =
            Number(query("#st-long-after")?.value);

        if (
            !validNumber(focus, 1, 180) ||
            !validNumber(shortBreak, 1, 60) ||
            !validNumber(longBreak, 1, 90) ||
            !validNumber(sessions, 1, 12)
        ) {
            notify(
                "Please enter valid timer durations.",
                "error"
            );
            return;
        }

        const previous = {
            focusDuration: state.settings.focusDuration,
            shortBreakDuration: state.settings.shortBreakDuration,
            longBreakDuration: state.settings.longBreakDuration,
            sessionsBeforeLongBreak:
                state.settings.sessionsBeforeLongBreak
        };

        state.settings.focusDuration = focus;
        state.settings.shortBreakDuration = shortBreak;
        state.settings.longBreakDuration = longBreak;
        state.settings.sessionsBeforeLongBreak = sessions;

        if (writeSettings()) {
            updateTimerSummary();
            notify("Timer settings saved.");
        } else {
            Object.assign(state.settings, previous);
        }
    }

    /* =====================================================
       10. APPLICATION PREFERENCES
    ===================================================== */

    function savePreferences() {
        const previous = {
            soundEnabled: state.settings.soundEnabled,
            animationsEnabled: state.settings.animationsEnabled,
            autoSaveEnabled: state.settings.autoSaveEnabled,
            showMotivation: state.settings.showMotivation,
            weekStartsOn: state.settings.weekStartsOn,
            timeFormat: state.settings.timeFormat
        };

        state.settings.soundEnabled =
            query("#st-sound")?.checked ?? true;

        state.settings.animationsEnabled =
            query("#st-animations")?.checked ?? true;

        state.settings.autoSaveEnabled =
            query("#st-autosave")?.checked ?? true;

        state.settings.showMotivation =
            query("#st-motivation")?.checked ?? true;

        state.settings.weekStartsOn =
            query("#st-week-start")?.value || "monday";

        state.settings.timeFormat =
            query("#st-time-format")?.value || "12h";

        if (writeSettings()) {
            document.documentElement.classList.toggle(
                "reduce-animations",
                !state.settings.animationsEnabled
            );

            notify("Preferences saved.");
        } else {
            Object.assign(state.settings, previous);
            renderSettings();
        }
    }

    /* =====================================================
       11. TAB NAVIGATION
    ===================================================== */

    function switchTab(tab) {
        const validTabs = [
            "profile",
            "appearance",
            "study",
            "timer",
            "preferences",
            "data",
            "about"
        ];

        if (!validTabs.includes(tab)) {
            return false;
        }

        state.activeTab = tab;

        queryAll(".st-nav").forEach(button => {
            const active = button.dataset.tab === tab;

            button.classList.toggle("active", active);

            button.setAttribute(
                "aria-current",
                active ? "page" : "false"
            );
        });

        queryAll(".st-section").forEach(section => {
            const active =
                section.dataset.section === tab;

            section.classList.toggle("active", active);
            section.setAttribute(
                "aria-hidden",
                String(!active)
            );
        });

        if (tab === "data") {
            updateStorageInfo();
        }

        return true;
    }

    /* =====================================================
       12. STORAGE INFORMATION
    ===================================================== */

    function updateStorageInfo() {
        const text = query("#st-storage-text");
        const fill = query("#st-storage-fill");
        const detail = query("#st-storage-detail");

        if (!text || !fill || !detail) {
            return;
        }

        try {
            const storage = getStorage();

            if (
                typeof storage.getStorageUsage !== "function"
            ) {
                throw new Error(
                    "Storage usage information is unavailable."
                );
            }

            const usage =
                storage.getStorageUsage() || {};

            const usedBytes =
                Number(usage.usedBytes) || 0;

            const limitMB =
                Number(usage.estimatedLimitMB) || 5;

            const limitBytes =
                limitMB * 1024 * 1024;

            const percentage = Math.min(
                100,
                Math.round(
                    (usedBytes / limitBytes) * 100
                )
            );

            text.textContent =
                `${formatBytes(usedBytes)} used`;

            fill.style.width =
                `${percentage}%`;

            detail.textContent =
                `${percentage}% of the estimated ${limitMB} MB browser storage limit. ` +
                `${Number(usage.totalKeys) || 0} LocalStorage keys detected.`;

            if (usage.warning) {
                detail.textContent +=
                    " Storage usage is high. Consider exporting a backup.";
            }

        } catch (error) {
            console.error(
                "[Focusly Settings] Storage information error:",
                error
            );

            text.textContent =
                "Storage information unavailable.";

            detail.textContent =
                error.message;

            fill.style.width = "0%";
        }
    }

    /* =====================================================
       13. BACKUP EXPORT
    ===================================================== */

    function exportBackup() {
        try {
            const storage = getStorage();

            if (
                typeof storage.exportBackup !== "function"
            ) {
                throw new Error(
                    "Backup export is unavailable."
                );
            }

            const result = storage.exportBackup();

            if (result === false) {
                throw new Error(
                    "Backup export failed."
                );
            }

            notify("Backup download started.");

        } catch (error) {
            console.error(
                "[Focusly Settings] Backup export error:",
                error
            );

            notify(
                error.message || "Unable to export backup.",
                "error"
            );
        }
    }

    /* =====================================================
       14. BACKUP RESTORE
    ===================================================== */

    async function importBackup() {
        const input = query("#st-import-file");
        const file = input?.files?.[0];

        if (!file) {
            notify(
                "Please select a backup file first.",
                "error"
            );
            return;
        }

        if (
            !file.name.toLowerCase().endsWith(".json")
        ) {
            notify(
                "Please select a JSON backup file.",
                "error"
            );
            return;
        }

        const confirmed = await confirmAction(
            "Restoring this backup will replace your current Focusly database. Make sure you have exported a backup of your current data. Continue?"
        );

        if (!confirmed) {
            return;
        }

        try {
            const storage = getStorage();

            if (
                typeof storage.importBackupFile !== "function" ||
                typeof storage.restoreBackup !== "function"
            ) {
                throw new Error(
                    "Backup restore is unavailable."
                );
            }

            const backup =
                await storage.importBackupFile(file);

            if (!backup) {
                throw new Error(
                    "The selected backup file is invalid."
                );
            }

            const result =
                await storage.restoreBackup(backup);

            if (result === false) {
                throw new Error(
                    "Backup restoration failed."
                );
            }

            notify(
                "Backup restored successfully. Reloading Focusly."
            );

            window.setTimeout(() => {
                window.location.reload();
            }, 1000);

        } catch (error) {
            console.error(
                "[Focusly Settings] Backup restore error:",
                error
            );

            notify(
                error.message || "Unable to restore backup.",
                "error"
            );
        }
    }

    /* =====================================================
       15. DATABASE RESET
    ===================================================== */

    async function resetDatabase() {
        const confirmed = await confirmAction(
            "This will reset all Focusly data stored in this browser. Export a backup before proceeding. Do you want to continue?"
        );

        if (!confirmed) {
            return;
        }

        const finalConfirmation = await confirmAction(
            "Final confirmation: are you absolutely sure you want to reset your Focusly database?"
        );

        if (!finalConfirmation) {
            return;
        }

        try {
            const storage = getStorage();

            if (
                typeof storage.resetDatabase !== "function"
            ) {
                throw new Error(
                    "Database reset is unavailable."
                );
            }

            const result = await storage.resetDatabase({
                confirm: true
            });

            if (result === false) {
                throw new Error(
                    "Database reset failed."
                );
            }

            notify(
                "Focusly data has been reset. Reloading."
            );

            window.setTimeout(() => {
                window.location.reload();
            }, 1000);

        } catch (error) {
            console.error(
                "[Focusly Settings] Database reset error:",
                error
            );

            notify(
                error.message || "Unable to reset database.",
                "error"
            );
        }
    }

    /* =====================================================
       16. EVENT BINDING
    ===================================================== */

    function bindEvents() {
        const page = getPage();

        if (
            !page ||
            page.dataset.settingsBound === "true"
        ) {
            return;
        }

        page.dataset.settingsBound = "true";

        page.addEventListener("click", event => {
            const target =
                event.target instanceof Element
                    ? event.target
                    : event.target?.parentElement;

            if (!target) {
                return;
            }

            const nav = target.closest(".st-nav");

            if (nav && page.contains(nav)) {
                switchTab(nav.dataset.tab);
                return;
            }

            const themeButton =
                target.closest("[data-theme-choice]");

            if (
                themeButton &&
                page.contains(themeButton)
            ) {
                applyTheme(
                    themeButton.dataset.themeChoice
                );
                return;
            }

            const button = target.closest("button[id]");

            if (!button || !page.contains(button)) {
                return;
            }

            switch (button.id) {
                case "st-save-preferences":
                    event.preventDefault();
                    savePreferences();
                    break;

                case "st-export":
                    exportBackup();
                    break;

                case "st-import":
                    event.preventDefault();
                    importBackup();
                    break;

                case "st-reset":
                    resetDatabase();
                    break;

                case "st-refresh-storage":
                    updateStorageInfo();
                    notify(
                        "Storage information refreshed."
                    );
                    break;
            }
        });

        page.addEventListener("submit", event => {
            switch (event.target.id) {
                case "st-profile-form":
                    saveProfile(event);
                    break;

                case "st-goal-form":
                    saveStudyGoal(event);
                    break;

                case "st-timer-form":
                    saveTimerSettings(event);
                    break;
            }
        });

        page.addEventListener("input", event => {
            if (
                event.target.id === "st-daily-goal"
            ) {
                updateGoalPreview();
            }
        });

        page.addEventListener("change", event => {
            if (
                event.target.id === "st-import-file"
            ) {
                const file =
                    event.target.files?.[0];

                if (file) {
                    notify(`Selected: ${file.name}`);
                }
            }
        });
    }

    /* =====================================================
       17. EXTERNAL EVENTS
    ===================================================== */

    function bindExternalEvents() {
        if (state.eventsBound) {
            return;
        }

        state.eventsBound = true;

        window.addEventListener(
            "focusly:theme-changed",
            handleExternalThemeChange
        );

        window.addEventListener("storage", event => {
            if (!event.key) {
                return;
            }

            if (
                event.key === SETTINGS_KEY ||
                event.key.includes("settings") ||
                event.key === "focusly_database"
            ) {
                readSettings();
                readProfile();
                renderSettings();
                renderProfile();
                applyTheme(
                    state.settings.theme,
                    false
                );
            }
        });

        window.addEventListener(
            "focusly:storage-updated",
            event => {
                const key = event.detail?.key;

                if (
                    key === "settings" ||
                    key === "profile" ||
                    key === "database"
                ) {
                    readSettings();
                    readProfile();
                    renderSettings();
                    renderProfile();
                }
            }
        );
    }

    /* =====================================================
       18. INITIALIZATION
    ===================================================== */

    function init() {
        if (state.initialized) {
            return true;
        }

        if (!window.FocuslyStorage) {
            console.warn(
                "[Focusly Settings] FocuslyStorage is not ready."
            );

            return false;
        }

        if (!getPage()) {
            console.warn(
                "[Focusly Settings] Settings page not found."
            );

            return false;
        }

        if (!createInterface()) {
            return false;
        }

        readSettings();
        readProfile();

        applyTheme(
            state.settings.theme,
            false
        );

        renderProfile();
        renderSettings();

        bindEvents();
        bindExternalEvents();

        switchTab(state.activeTab);

        state.initialized = true;

        return true;
    }

    /* =====================================================
       19. REFRESH
    ===================================================== */

    function refresh() {
        if (!state.initialized) {
            return init();
        }

        readSettings();
        readProfile();

        renderProfile();
        renderSettings();

        switchTab(state.activeTab);

        return true;
    }

    /* =====================================================
       20. PUBLIC API
    ===================================================== */

    window.FocuslySettings = {
        init,
        refresh,

        getSettings: () => ({
            ...state.settings
        }),

        getProfile: () => ({
            ...state.profile
        }),

        applyTheme,
        switchTab,
        updateStorageInfo
    };

    /* =====================================================
       21. STARTUP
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

})(window, document);
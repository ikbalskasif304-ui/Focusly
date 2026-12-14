/* =========================================================
   FOCUSLY - SETTINGS CENTER
   File: js/settings.js
   Storage: LocalStorage through FocuslyStorage
========================================================= */

(function () {
    "use strict";

    const SETTINGS_KEY = "settings";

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

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[char]);

    const state = {
        settings: { ...DEFAULT_SETTINGS },
        profile: { ...DEFAULT_PROFILE },
        initialized: false
    };

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof FocuslyApp.showToast === "function"
        ) {
            FocuslyApp.showToast(message, type);
        } else {
            console.log(message);
        }
    }

    /* -----------------------------------------------------
       STORAGE HELPERS
    ----------------------------------------------------- */

    function readSettings() {
        try {
            const saved = FocuslyStorage.getSettings
                ? FocuslyStorage.getSettings()
                : FocuslyStorage.get(SETTINGS_KEY);

            state.settings = {
                ...DEFAULT_SETTINGS,
                ...(saved && typeof saved === "object" ? saved : {})
            };
        } catch (error) {
            console.error("Settings loading error:", error);
            state.settings = { ...DEFAULT_SETTINGS };
        }
    }

    function writeSettings() {
        try {
            if (typeof FocuslyStorage.updateSettings === "function") {
                FocuslyStorage.updateSettings(state.settings);
            } else {
                FocuslyStorage.set(SETTINGS_KEY, state.settings);
            }

            window.dispatchEvent(
                new CustomEvent("focusly:settings-updated", {
                    detail: { ...state.settings }
                })
            );

            return true;
        } catch (error) {
            console.error("Settings saving error:", error);
            notify("Unable to save settings.", "error");
            return false;
        }
    }

    function readProfile() {
        try {
            const saved = typeof FocuslyStorage.getProfile === "function"
                ? FocuslyStorage.getProfile()
                : FocuslyStorage.get("profile");

            state.profile = {
                ...DEFAULT_PROFILE,
                ...(saved && typeof saved === "object" ? saved : {})
            };
        } catch (error) {
            console.error("Profile loading error:", error);
            state.profile = { ...DEFAULT_PROFILE };
        }
    }

    function writeProfile() {
        try {
            if (typeof FocuslyStorage.updateProfile === "function") {
                FocuslyStorage.updateProfile(state.profile);
            } else {
                FocuslyStorage.set("profile", state.profile);
            }

            window.dispatchEvent(
                new CustomEvent("focusly:profile-updated", {
                    detail: { ...state.profile }
                })
            );

            return true;
        } catch (error) {
            console.error("Profile saving error:", error);
            notify("Unable to save profile.", "error");
            return false;
        }
    }

    /* -----------------------------------------------------
       THEME
    ----------------------------------------------------- */

    function applyTheme(theme) {
        const selectedTheme =
            theme === "dark" ? "dark" : "light";

        state.settings.theme = selectedTheme;

        document.documentElement.setAttribute(
            "data-theme",
            selectedTheme
        );

        document.documentElement.classList.toggle(
            "dark-theme",
            selectedTheme === "dark"
        );

        document.body.classList.toggle(
            "dark-theme",
            selectedTheme === "dark"
        );

        writeSettings();

        window.dispatchEvent(
            new CustomEvent("focusly:theme-changed", {
                detail: { theme: selectedTheme }
            })
        );

        renderThemeControls();
    }

    function renderThemeControls() {
        const light = $("#st-theme-light");
        const dark = $("#st-theme-dark");

        if (!light || !dark) return;

        light.classList.toggle(
            "active",
            state.settings.theme === "light"
        );

        dark.classList.toggle(
            "active",
            state.settings.theme === "dark"
        );
    }

    /* -----------------------------------------------------
       INTERFACE
    ----------------------------------------------------- */

    function createInterface() {
        const page = $("#page-settings");

        if (!page) return false;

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
                        --st-primary: #5146E5;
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
                    }

                    .st-nav.active {
                        color: var(--st-primary);
                        background: rgba(81,70,229,.11);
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
                        border: 1px solid var(--border-color, #DDD);
                        border-radius: 10px;
                        padding: 11px 12px;
                        background: var(--st-card);
                        color: var(--st-text);
                        font: inherit;
                        outline: none;
                    }

                    .st-input:focus,
                    .st-select:focus,
                    .st-textarea:focus {
                        border-color: var(--st-primary);
                    }

                    .st-textarea {
                        min-height: 85px;
                        resize: vertical;
                    }

                    .st-grid {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 14px;
                    }

                    .st-setting-row {
                        display: flex;
                        justify-content: space-between;
                        align-items: center;
                        gap: 15px;
                        padding: 14px 0;
                        border-bottom: 1px solid var(--border-color, #EEE);
                    }

                    .st-setting-row:last-child {
                        border-bottom: 0;
                    }

                    .st-setting-row strong {
                        display: block;
                        font-size: 12px;
                        margin-bottom: 4px;
                    }

                    .st-setting-row small {
                        color: var(--st-muted);
                        font-size: 10px;
                        line-height: 1.5;
                    }

                    .st-switch {
                        width: 43px;
                        height: 24px;
                        position: relative;
                        flex-shrink: 0;
                    }

                    .st-switch input {
                        opacity: 0;
                        width: 0;
                        height: 0;
                    }

                    .st-slider {
                        position: absolute;
                        inset: 0;
                        border-radius: 30px;
                        background: #B8BDCA;
                        cursor: pointer;
                        transition: .2s;
                    }

                    .st-slider::before {
                        content: "";
                        position: absolute;
                        height: 18px;
                        width: 18px;
                        left: 3px;
                        top: 3px;
                        border-radius: 50%;
                        background: white;
                        transition: .2s;
                    }

                    .st-switch input:checked + .st-slider {
                        background: var(--st-primary);
                    }

                    .st-switch input:checked + .st-slider::before {
                        transform: translateX(19px);
                    }

                    .st-theme-options {
                        display: flex;
                        gap: 12px;
                        flex-wrap: wrap;
                    }

                    .st-theme-card {
                        flex: 1;
                        min-width: 125px;
                        border: 2px solid var(--border-color, #DDD);
                        border-radius: 13px;
                        padding: 14px;
                        background: var(--st-card);
                        color: var(--st-text);
                        cursor: pointer;
                        text-align: left;
                    }

                    .st-theme-card.active {
                        border-color: var(--st-primary);
                        background: rgba(81,70,229,.07);
                    }

                    .st-theme-preview {
                        height: 48px;
                        border-radius: 8px;
                        margin-bottom: 10px;
                        border: 1px solid #DDD;
                    }

                    .st-theme-light {
                        background: linear-gradient(90deg,#FFFFFF 60%,#E9EAF2 60%);
                    }

                    .st-theme-dark {
                        background: linear-gradient(90deg,#202332 60%,#34384A 60%);
                    }

                    .st-btn {
                        border: 0;
                        border-radius: 10px;
                        padding: 11px 15px;
                        font-size: 11px;
                        font-weight: 700;
                        cursor: pointer;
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
                        background: #FCE9E9;
                        color: #B42318;
                    }

                    .st-actions {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 9px;
                        margin-top: 15px;
                    }

                    .st-storage-bar {
                        height: 10px;
                        border-radius: 20px;
                        background: var(--st-bg);
                        overflow: hidden;
                        margin: 13px 0 8px;
                    }

                    .st-storage-fill {
                        height: 100%;
                        width: 0;
                        background: var(--st-primary);
                        border-radius: inherit;
                        transition: width .3s;
                    }

                    .st-info-card {
                        background: var(--st-bg);
                        padding: 15px;
                        border-radius: 12px;
                        margin: 12px 0;
                    }

                    .st-info-card p {
                        color: var(--st-muted);
                        font-size: 11px;
                        line-height: 1.7;
                        margin: 5px 0 0;
                    }

                    .st-danger-zone {
                        border: 1px solid #F1B7B7;
                        background: rgba(220,53,69,.04);
                        border-radius: 13px;
                        padding: 16px;
                        margin-top: 18px;
                    }

                    .st-danger-zone h4 {
                        color: #B42318;
                        margin: 0 0 7px;
                        font-size: 13px;
                    }

                    .st-danger-zone p {
                        color: var(--st-muted);
                        font-size: 11px;
                        line-height: 1.6;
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
                            white-space: nowrap;
                            margin: 0;
                        }
                    }

                    @media(max-width:500px) {
                        .st-grid {
                            grid-template-columns: 1fr;
                        }

                        .st-section {
                            padding: 15px;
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
                </style>

                <div class="st-header">
                    <h2>⚙️ Settings</h2>
                    <p>Personalize your Focusly experience.</p>
                </div>

                <div class="st-layout">

                    <nav class="st-sidebar">

                        <button class="st-nav active"
                            data-tab="profile">
                            👤 Profile
                        </button>

                        <button class="st-nav"
                            data-tab="appearance">
                            🎨 Appearance
                        </button>

                        <button class="st-nav"
                            data-tab="study">
                            📚 Study Goals
                        </button>

                        <button class="st-nav"
                            data-tab="timer">
                            ⏱️ Timer
                        </button>

                        <button class="st-nav"
                            data-tab="preferences">
                            🔔 Preferences
                        </button>

                        <button class="st-nav"
                            data-tab="data">
                            💾 Data & Backup
                        </button>

                        <button class="st-nav"
                            data-tab="about">
                            ℹ️ About
                        </button>

                    </nav>

                    <div class="st-content">

                        <!-- PROFILE -->

                        <section class="st-section active"
                            data-section="profile">

                            <h3>Personal Profile</h3>

                            <p class="st-description">
                                Manage your personal study profile.
                            </p>

                            <form id="st-profile-form">

                                <div class="st-field">
                                    <label for="st-name">
                                        Display Name
                                    </label>

                                    <input class="st-input"
                                        id="st-name"
                                        maxlength="60"
                                        required>
                                </div>

                                <div class="st-grid">

                                    <div class="st-field">
                                        <label for="st-email">
                                            Email
                                        </label>

                                        <input class="st-input"
                                            type="email"
                                            id="st-email"
                                            maxlength="120">
                                    </div>

                                    <div class="st-field">
                                        <label for="st-institution">
                                            School / Institution
                                        </label>

                                        <input class="st-input"
                                            id="st-institution"
                                            maxlength="100">
                                    </div>

                                </div>

                                <div class="st-field">
                                    <label for="st-level">
                                        Study Level
                                    </label>

                                    <select class="st-select"
                                        id="st-level">

                                        <option value="">
                                            Select your level
                                        </option>

                                        <option value="School">
                                            School
                                        </option>

                                        <option value="Higher Secondary">
                                            Higher Secondary
                                        </option>

                                        <option value="College">
                                            College
                                        </option>

                                        <option value="University">
                                            University
                                        </option>

                                        <option value="Other">
                                            Other
                                        </option>

                                    </select>
                                </div>

                                <div class="st-field">
                                    <label for="st-bio">
                                        About Me
                                    </label>

                                    <textarea class="st-textarea"
                                        id="st-bio"
                                        maxlength="400"
                                        placeholder="Write a short introduction..."></textarea>
                                </div>

                                <button class="st-btn st-primary"
                                    type="submit">
                                    Save Profile
                                </button>

                            </form>

                        </section>

                        <!-- APPEARANCE -->

                        <section class="st-section"
                            data-section="appearance">

                            <h3>Appearance</h3>

                            <p class="st-description">
                                Choose how Focusly looks on your device.
                            </p>

                            <div class="st-field">
                                <label>Choose Theme</label>

                                <div class="st-theme-options">

                                    <button type="button"
                                        class="st-theme-card"
                                        id="st-theme-light"
                                        data-theme-choice="light">

                                        <div class="st-theme-preview st-theme-light"></div>

                                        <strong>☀️ Light Mode</strong>
                                    </button>

                                    <button type="button"
                                        class="st-theme-card"
                                        id="st-theme-dark"
                                        data-theme-choice="dark">

                                        <div class="st-theme-preview st-theme-dark"></div>

                                        <strong>🌙 Dark Mode</strong>
                                    </button>

                                </div>
                            </div>

                            <div class="st-info-card">
                                <strong>Theme Preference</strong>

                                <p>
                                    Your selected theme is saved locally
                                    and will be used when you reopen Focusly.
                                </p>
                            </div>

                        </section>

                        <!-- STUDY GOALS -->

                        <section class="st-section"
                            data-section="study">

                            <h3>Study Goals</h3>

                            <p class="st-description">
                                Set your personal daily learning target.
                            </p>

                            <form id="st-study-form">

                                <div class="st-field">
                                    <label for="st-daily-goal">
                                        Daily Study Goal (Minutes)
                                    </label>

                                    <input class="st-input"
                                        type="number"
                                        id="st-daily-goal"
                                        min="1"
                                        max="1440"
                                        required>
                                </div>

                                <div class="st-info-card">
                                    <strong id="st-goal-preview">
                                        3 Hours Daily
                                    </strong>

                                    <p>
                                        Your daily target is used by
                                        Focusly to show study progress.
                                    </p>
                                </div>

                                <button class="st-btn st-primary"
                                    type="submit">
                                    Save Study Goal
                                </button>

                            </form>

                        </section>

                        <!-- TIMER -->

                        <section class="st-section"
                            data-section="timer">

                            <h3>Focus Timer</h3>

                            <p class="st-description">
                                Customize your Pomodoro study sessions.
                            </p>

                            <form id="st-timer-form">

                                <div class="st-grid">

                                    <div class="st-field">
                                        <label for="st-focus">
                                            Focus Duration (Minutes)
                                        </label>

                                        <input class="st-input"
                                            type="number"
                                            id="st-focus"
                                            min="1"
                                            max="180">
                                    </div>

                                    <div class="st-field">
                                        <label for="st-short-break">
                                            Short Break (Minutes)
                                        </label>

                                        <input class="st-input"
                                            type="number"
                                            id="st-short-break"
                                            min="1"
                                            max="60">
                                    </div>

                                    <div class="st-field">
                                        <label for="st-long-break">
                                            Long Break (Minutes)
                                        </label>

                                        <input class="st-input"
                                            type="number"
                                            id="st-long-break"
                                            min="1"
                                            max="90">
                                    </div>

                                    <div class="st-field">
                                        <label for="st-long-after">
                                            Long Break After Sessions
                                        </label>

                                        <input class="st-input"
                                            type="number"
                                            id="st-long-after"
                                            min="1"
                                            max="12">
                                    </div>

                                </div>

                                <div class="st-info-card">
                                    <strong>Pomodoro Tip</strong>

                                    <p>
                                        Work in focused sessions and
                                        take regular breaks to maintain
                                        a balanced study routine.
                                    </p>
                                </div>

                                <button class="st-btn st-primary"
                                    type="submit">
                                    Save Timer Settings
                                </button>

                            </form>

                        </section>

                        <!-- PREFERENCES -->

                        <section class="st-section"
                            data-section="preferences">

                            <h3>App Preferences</h3>

                            <p class="st-description">
                                Control optional features and interface behavior.
                            </p>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Sound Effects</strong>
                                    <small>Enable supported interface sounds.</small>
                                </div>

                                <label class="st-switch">
                                    <input type="checkbox"
                                        id="st-sound">

                                    <span class="st-slider"></span>
                                </label>
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Animations</strong>
                                    <small>Enable interface transitions and effects.</small>
                                </div>

                                <label class="st-switch">
                                    <input type="checkbox"
                                        id="st-animations">

                                    <span class="st-slider"></span>
                                </label>
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Auto Save Preference</strong>
                                    <small>Allow supported editors to save automatically.</small>
                                </div>

                                <label class="st-switch">
                                    <input type="checkbox"
                                        id="st-autosave">

                                    <span class="st-slider"></span>
                                </label>
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Motivational Messages</strong>
                                    <small>Show encouragement in supported sections.</small>
                                </div>

                                <label class="st-switch">
                                    <input type="checkbox"
                                        id="st-motivation">

                                    <span class="st-slider"></span>
                                </label>
                            </div>

                            <div class="st-grid" style="margin-top:18px">

                                <div class="st-field">
                                    <label for="st-week-start">
                                        Week Starts On
                                    </label>

                                    <select class="st-select"
                                        id="st-week-start">

                                        <option value="monday">Monday</option>
                                        <option value="sunday">Sunday</option>

                                    </select>
                                </div>

                                <div class="st-field">
                                    <label for="st-time-format">
                                        Time Format
                                    </label>

                                    <select class="st-select"
                                        id="st-time-format">

                                        <option value="12h">12 Hour</option>
                                        <option value="24h">24 Hour</option>

                                    </select>
                                </div>

                            </div>

                            <button class="st-btn st-primary"
                                id="st-save-preferences">
                                Save Preferences
                            </button>

                        </section>

                        <!-- DATA -->

                        <section class="st-section"
                            data-section="data">

                            <h3>Data & Backup</h3>

                            <p class="st-description">
                                Manage your locally stored Focusly information.
                            </p>

                            <div class="st-info-card">

                                <strong>Local Storage Usage</strong>

                                <div class="st-storage-bar">
                                    <div class="st-storage-fill"
                                        id="st-storage-fill"></div>
                                </div>

                                <p id="st-storage-text">
                                    Calculating storage usage...
                                </p>

                            </div>

                            <div class="st-field">
                                <strong>Export Your Data</strong>

                                <p class="st-description">
                                    Download a JSON backup of your Focusly data.
                                </p>

                                <button class="st-btn st-primary"
                                    id="st-export">
                                    ↓ Export Backup
                                </button>
                            </div>

                            <div class="st-field">
                                <strong>Restore Your Data</strong>

                                <p class="st-description">
                                    Import a previously exported Focusly JSON backup.
                                    Restoring may replace existing app data.
                                </p>

                                <input type="file"
                                    id="st-import-file"
                                    accept=".json,application/json"
                                    class="st-input">

                                <div class="st-actions">
                                    <button class="st-btn st-secondary"
                                        id="st-import">
                                        Restore Backup
                                    </button>
                                </div>
                            </div>

                            <div class="st-danger-zone">

                                <h4>Reset Focusly Data</h4>

                                <p>
                                    This action may permanently remove your
                                    locally stored profile, notes, tasks,
                                    subjects, and other app data.
                                    Export a backup before proceeding.
                                </p>

                                <button class="st-btn st-danger"
                                    id="st-reset">
                                    Reset App Data
                                </button>

                            </div>

                        </section>

                        <!-- ABOUT -->

                        <section class="st-section"
                            data-section="about">

                            <h3>About Focusly</h3>

                            <div class="st-info-card">
                                <div style="font-size:30px">🎓</div>

                                <h2 style="margin:8px 0">
                                    Focusly
                                </h2>

                                <p>
                                    Your personal study and productivity
                                    companion.
                                </p>
                            </div>

                            <div class="st-setting-row">
                                <strong>Application</strong>
                                <span>Focusly</span>
                            </div>

                            <div class="st-setting-row">
                                <strong>Version</strong>
                                <span>1.0.0</span>
                            </div>

                            <div class="st-setting-row">
                                <strong>Data Storage</strong>
                                <span>Browser LocalStorage</span>
                            </div>

                            <div class="st-setting-row">
                                <strong>Account</strong>
                                <span>Local Profile</span>
                            </div>

                            <div class="st-info-card">
                                <strong>Privacy Information</strong>

                                <p>
                                    Focusly stores its application data
                                    locally in your browser. Data is not
                                    automatically synchronized between
                                    different devices.
                                </p>
                            </div>

                        </section>

                    </div>
                </div>
            </div>
        `;

        return true;
    }

    /* -----------------------------------------------------
       RENDER PROFILE
    ----------------------------------------------------- */

    function renderProfile() {
        $("#st-name").value = state.profile.name || "";
        $("#st-email").value = state.profile.email || "";
        $("#st-institution").value =
            state.profile.institution || "";

        $("#st-level").value =
            state.profile.studyLevel || "";

        $("#st-bio").value =
            state.profile.bio || "";
    }

    /* -----------------------------------------------------
       RENDER SETTINGS
    ----------------------------------------------------- */

    function renderSettings() {
        const s = state.settings;

        $("#st-daily-goal").value = s.dailyStudyGoal;
        $("#st-focus").value = s.focusDuration;
        $("#st-short-break").value = s.shortBreakDuration;
        $("#st-long-break").value = s.longBreakDuration;
        $("#st-long-after").value = s.sessionsBeforeLongBreak;

        $("#st-sound").checked = Boolean(s.soundEnabled);
        $("#st-animations").checked = Boolean(s.animationsEnabled);
        $("#st-autosave").checked = Boolean(s.autoSaveEnabled);
        $("#st-motivation").checked = Boolean(s.showMotivation);

        $("#st-week-start").value = s.weekStartsOn;
        $("#st-time-format").value = s.timeFormat;

        renderThemeControls();
        updateGoalPreview();
    }

    /* -----------------------------------------------------
       PROFILE SAVE
    ----------------------------------------------------- */

    function saveProfile(event) {
        event.preventDefault();

        const name = $("#st-name").value.trim();
        const email = $("#st-email").value.trim();

        if (!name) {
            notify("Please enter your name.", "error");
            return;
        }

        state.profile = {
            ...state.profile,
            name,
            email,
            institution: $("#st-institution").value.trim(),
            studyLevel: $("#st-level").value,
            bio: $("#st-bio").value.trim()
        };

        if (writeProfile()) {
            notify("Profile updated successfully.");
        }
    }

    /* -----------------------------------------------------
       STUDY GOAL SAVE
    ----------------------------------------------------- */

    function updateGoalPreview() {
        const input = $("#st-daily-goal");

        if (!input) return;

        const minutes = Number(input.value) || 0;

        const hours = Math.floor(minutes / 60);
        const remaining = minutes % 60;

        let text = "";

        if (hours > 0) {
            text += `${hours} Hour${hours > 1 ? "s" : ""}`;
        }

        if (remaining > 0) {
            text += `${text ? " " : ""}${remaining} Minutes`;
        }

        $("#st-goal-preview").textContent =
            text ? `${text} Daily` : "Set a daily goal";
    }

    function saveStudyGoal(event) {
        event.preventDefault();

        const value = Number($("#st-daily-goal").value);

        if (!Number.isInteger(value) || value < 1 || value > 1440) {
            notify("Enter a valid daily goal.", "error");
            return;
        }

        state.settings.dailyStudyGoal = value;

        if (writeSettings()) {
            notify("Study goal saved.");
        }
    }

    /* -----------------------------------------------------
       TIMER SETTINGS SAVE
    ----------------------------------------------------- */

    function saveTimerSettings(event) {
        event.preventDefault();

        const focus = Number($("#st-focus").value);
        const shortBreak = Number($("#st-short-break").value);
        const longBreak = Number($("#st-long-break").value);
        const sessions = Number($("#st-long-after").value);

        if (
            !Number.isInteger(focus) ||
            focus < 1 || focus > 180 ||
            !Number.isInteger(shortBreak) ||
            shortBreak < 1 || shortBreak > 60 ||
            !Number.isInteger(longBreak) ||
            longBreak < 1 || longBreak > 90 ||
            !Number.isInteger(sessions) ||
            sessions < 1 || sessions > 12
        ) {
            notify("Please enter valid timer durations.", "error");
            return;
        }

        state.settings.focusDuration = focus;
        state.settings.shortBreakDuration = shortBreak;
        state.settings.longBreakDuration = longBreak;
        state.settings.sessionsBeforeLongBreak = sessions;

        if (writeSettings()) {
            notify("Timer settings saved.");
        }
    }

    /* -----------------------------------------------------
       PREFERENCES SAVE
    ----------------------------------------------------- */

    function savePreferences() {
        state.settings.soundEnabled = $("#st-sound").checked;
        state.settings.animationsEnabled =
            $("#st-animations").checked;

        state.settings.autoSaveEnabled =
            $("#st-autosave").checked;

        state.settings.showMotivation =
            $("#st-motivation").checked;

        state.settings.weekStartsOn =
            $("#st-week-start").value;

        state.settings.timeFormat =
            $("#st-time-format").value;

        if (writeSettings()) {
            document.documentElement.classList.toggle(
                "reduce-animations",
                !state.settings.animationsEnabled
            );

            notify("Preferences saved.");
        }
    }

    /* -----------------------------------------------------
       NAVIGATION
    ----------------------------------------------------- */

    function switchTab(tab) {
        $$(".st-nav").forEach(button => {
            button.classList.toggle(
                "active",
                button.dataset.tab === tab
            );
        });

        $$(".st-section").forEach(section => {
            section.classList.toggle(
                "active",
                section.dataset.section === tab
            );
        });
    }

    /* -----------------------------------------------------
       STORAGE INFORMATION
    ----------------------------------------------------- */

    function updateStorageInfo() {
        const text = $("#st-storage-text");
        const fill = $("#st-storage-fill");

        if (!text || !fill) return;

        try {
            let usage = 0;

            if (
                typeof FocuslyStorage.getStorageUsage === "function"
            ) {
                const result = FocuslyStorage.getStorageUsage();
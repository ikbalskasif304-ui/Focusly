/* =========================================================
   FOCUSLY — COMPLETE SETTINGS MODULE
   File: js/settings.js

   Features:
   - Profile management
   - Profile photo upload and removal
   - Light / Dark theme
   - Daily study goal
   - Focus timer preferences
   - Application preferences
   - Local storage monitor
   - Backup export and restore
   - Database reset
   - Responsive interface
   - Existing FocuslyStorage integration
   ========================================================= */

(function (window, document) {
    "use strict";

    /* =====================================================
       1. CONFIGURATION
       ===================================================== */

    const APP = {
        version: "5.0.0",

        defaults: {
            theme: "light",
            dailyStudyGoal: 240,
            focusDuration: 25,
            shortBreakDuration: 5,
            longBreakDuration: 15,
            sessionsBeforeLongBreak: 4,
            soundEnabled: true,
            notificationsEnabled: true,
            animationsEnabled: true,
            autoSaveEnabled: true,
            showMotivation: true,
            weekStartsOn: "monday",
            timeFormat: "12h"
        },

        profileDefaults: {
            name: "",
            email: "",
            avatar: "",
            institution: "",
            studyLevel: "",
            bio: ""
        }
    };

    const state = {
        initialized: false,
        activeTab: "profile",
        settings: {},
        profile: {},
        storage: null,
        searchQuery: ""
    };

    const TABS = [
        {
            id: "profile",
            label: "My Profile",
            icon: "user-round"
        },
        {
            id: "appearance",
            label: "Appearance",
            icon: "palette"
        },
        {
            id: "study",
            label: "Study Goals",
            icon: "target"
        },
        {
            id: "timer",
            label: "Focus Timer",
            icon: "timer"
        },
        {
            id: "preferences",
            label: "Preferences",
            icon: "sliders-horizontal"
        },
        {
            id: "data",
            label: "Data & Backup",
            icon: "database"
        },
        {
            id: "about",
            label: "About Focusly",
            icon: "info"
        }
    ];

    /* =====================================================
       2. DOM HELPERS
       ===================================================== */

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        Array.from(root.querySelectorAll(selector));

    function getContainer() {
        return $("#settings-container");
    }

    function getStorage() {
        if (!window.FocuslyStorage) {
            throw new Error(
                "Focusly storage is not available."
            );
        }

        return window.FocuslyStorage;
    }

    function escapeHTML(value) {
        return String(value ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    function clamp(value, min, max, fallback) {
        const number = Number(value);

        if (!Number.isFinite(number)) {
            return fallback;
        }

        return Math.min(
            max,
            Math.max(min, Math.round(number))
        );
    }

    function formatMinutes(minutes) {
        const value = Math.max(
            0,
            Number(minutes) || 0
        );

        const hours = Math.floor(value / 60);
        const remaining = value % 60;

        if (hours && remaining) {
            return hours + " hr " + remaining + " min";
        }

        if (hours) {
            return hours + " hr";
        }

        return remaining + " min";
    }

    function formatBytes(bytes) {
        const value = Number(bytes) || 0;

        if (value < 1024) {
            return value + " B";
        }

        if (value < 1024 * 1024) {
            return (value / 1024).toFixed(1) + " KB";
        }

        return (value / (1024 * 1024)).toFixed(2) + " MB";
    }

    function initials(name) {
        const parts = String(name || "Student")
            .trim()
            .split(/\s+/)
            .filter(Boolean);

        return parts
            .slice(0, 2)
            .map(part => part.charAt(0).toUpperCase())
            .join("") || "S";
    }

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.showToast === "function"
        ) {
            window.FocuslyApp.showToast(
                message,
                type
            );

            return;
        }

        let toast = $("#st-fallback-toast");

        if (!toast) {
            toast = document.createElement("div");
            toast.id = "st-fallback-toast";

            document.body.appendChild(toast);
        }

        toast.className = "st-fallback-toast " + type;
        toast.textContent = message;
        toast.classList.add("visible");

        window.clearTimeout(toast._timer);

        toast._timer = window.setTimeout(() => {
            toast.classList.remove("visible");
        }, 3000);
    }

    async function confirmAction(options = {}) {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.confirmAction === "function"
        ) {
            return window.FocuslyApp.confirmAction(options);
        }

        return window.confirm(
            (options.title || "Confirm action") +
            "\n\n" +
            (options.message || "Are you sure?")
        );
    }

    function emit(name, detail = {}) {
        window.dispatchEvent(
            new CustomEvent("focusly:" + name, {
                detail
            })
        );
    }

    /* =====================================================
       3. STORAGE INTEGRATION
       ===================================================== */

    function readSettings() {
        const storage = getStorage();

        const saved = storage.getSettings() || {};

        state.settings = {
            ...APP.defaults,
            ...saved
        };

        return state.settings;
    }

    function readProfile() {
        const storage = getStorage();

        const saved = storage.getProfile() || {};

        state.profile = {
            ...APP.profileDefaults,
            ...saved
        };

        return state.profile;
    }

    function saveSettings(changes) {
        const storage = getStorage();

        state.settings = storage.updateSettings({
            ...changes
        });

        emit("settings-updated", changes);

        return state.settings;
    }

    function saveProfile(changes) {
        const storage = getStorage();

        state.profile = storage.updateProfile({
            ...changes
        });

        emit("profile-updated", changes);

        return state.profile;
    }

    /* =====================================================
       4. THEME MANAGEMENT
       ===================================================== */

    function applyTheme(theme, save = false) {
        const selected = theme === "dark"
            ? "dark"
            : "light";

        document.documentElement.dataset.theme = selected;
        document.body.dataset.theme = selected;

        document.documentElement.classList.toggle(
            "dark-theme",
            selected === "dark"
        );

        document.body.classList.toggle(
            "dark-theme",
            selected === "dark"
        );

        const meta = $('meta[name="theme-color"]');

        if (meta) {
            meta.content = selected === "dark"
                ? "#111827"
                : "#ffffff";
        }

        if (save) {
            saveSettings({
                theme: selected
            });
        }

        renderThemeButtons(selected);

        window.dispatchEvent(
            new CustomEvent("focusly:theme-changed", {
                detail: {
                    theme: selected
                }
            })
        );

        return selected;
    }

    function renderThemeButtons(theme) {
        $$("[data-st-theme]").forEach(button => {
            const active =
                button.dataset.stTheme === theme;

            button.classList.toggle("active", active);

            button.setAttribute(
                "aria-pressed",
                String(active)
            );
        });
    }

    function selectTheme(theme) {
        if (!["light", "dark"].includes(theme)) {
            return;
        }

        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.setTheme === "function"
        ) {
            window.FocuslyApp.setTheme(theme);

            saveSettings({
                theme
            });

            renderThemeButtons(theme);

            return;
        }

        applyTheme(theme, true);

        notify(
            "Appearance updated.",
            "success"
        );
    }

    /* =====================================================
       5. SETTINGS INTERFACE STYLES
       ===================================================== */

    function injectStyles() {
        if ($("#focusly-settings-styles")) {
            return;
        }

        const style = document.createElement("style");

        style.id = "focusly-settings-styles";

        style.textContent = `

        #settings-container {
            width: 100%;
            color: var(--text-primary, #172033);
        }

        #settings-container * {
            box-sizing: border-box;
        }

        .st-app {
            width: 100%;
            animation: stFadeIn .35s ease both;
        }

        @keyframes stFadeIn {
            from {
                opacity: 0;
                transform: translateY(8px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }

        .st-layout {
            display: grid;
            grid-template-columns: 245px minmax(0, 1fr);
            gap: 22px;
            align-items: start;
        }

        .st-sidebar {
            position: sticky;
            top: 90px;
            padding: 14px;
            border: 1px solid var(--border, #e5e7eb);
            border-radius: 18px;
            background: var(--surface, #ffffff);
            box-shadow: 0 5px 22px rgba(20,30,60,.045);
        }

        .st-sidebar-title {
            padding: 8px 10px 14px;
            font-size: 11px;
            font-weight: 800;
            letter-spacing: 1.4px;
            color: var(--text-muted, #7b8495);
            text-transform: uppercase;
        }

        .st-nav {
            display: flex;
            width: 100%;
            align-items: center;
            gap: 12px;
            padding: 12px 13px;
            margin-bottom: 5px;
            border: 0;
            border-radius: 11px;
            background: transparent;
            color: var(--text-secondary, #657084);
            font: inherit;
            font-size: 13px;
            font-weight: 650;
            text-align: left;
            cursor: pointer;
            transition:
                background .2s ease,
                color .2s ease,
                transform .2s ease;
        }

        .st-nav:hover {
            background: var(--surface-soft, #f3f5fa);
            color: var(--text-primary, #172033);
            transform: translateX(3px);
        }

        .st-nav.active {
            background: var(--primary-light, #eeeeff);
            color: var(--primary, #5b5ce2);
        }

        .st-nav svg {
            width: 18px;
            height: 18px;
            flex-shrink: 0;
        }

        .st-content {
            min-width: 0;
            padding: 25px;
            border: 1px solid var(--border, #e5e7eb);
            border-radius: 20px;
            background: var(--surface, #ffffff);
            box-shadow: 0 5px 22px rgba(20,30,60,.045);
        }

        .st-section {
            display: none;
            animation: stFadeIn .25s ease both;
        }

        .st-section.active {
            display: block;
        }

        .st-heading {
            margin-bottom: 24px;
        }

        .st-heading h2 {
            margin: 0 0 7px;
            color: var(--text-primary, #172033);
            font-size: 23px;
            font-weight: 800;
        }

        .st-heading p {
            margin: 0;
            color: var(--text-secondary, #657084);
            font-size: 13px;
            line-height: 1.65;
        }

        .st-profile-header {
            display: flex;
            align-items: center;
            gap: 17px;
            padding: 19px;
            margin-bottom: 25px;
            border: 1px solid var(--border, #e5e7eb);
            border-radius: 16px;
            background: var(--surface-soft, #f7f8fc);
        }

        .st-avatar {
            display: flex;
            width: 76px;
            height: 76px;
            flex-shrink: 0;
            align-items: center;
            justify-content: center;
            overflow: hidden;
            border-radius: 50%;
            background: linear-gradient(135deg,#6667ed,#22b8a7);
            color: white;
            font-size: 23px;
            font-weight: 800;
        }

        .st-avatar img {
            width: 100%;
            height: 100%;
            object-fit: cover;
        }

        .st-profile-info h3 {
            margin: 0 0 5px;
            font-size: 17px;
        }

        .st-profile-info p {
            margin: 0 0 11px;
            color: var(--text-secondary, #657084);
            font-size: 12px;
        }

        .st-grid {
            display: grid;
            grid-template-columns: repeat(2,minmax(0,1fr));
            gap: 17px;
        }

        .st-field {
            min-width: 0;
            margin-bottom: 19px;
        }

        .st-field label {
            display: block;
            margin-bottom: 8px;
            color: var(--text-primary, #172033);
            font-size: 12px;
            font-weight: 750;
        }

        .st-input,
        .st-select,
        .st-textarea {
            display: block;
            width: 100%;
            min-height: 44px;
            padding: 11px 13px;
            border: 1px solid var(--border, #dfe3eb);
            border-radius: 10px;
            outline: none;
            background: var(--surface, #ffffff);
            color: var(--text-primary, #172033);
            font: inherit;
            font-size: 13px;
            transition:
                border-color .2s ease,
                box-shadow .2s ease;
        }

        .st-textarea {
            min-height: 95px;
            resize: vertical;
        }

        .st-input:focus,
        .st-select:focus,
        .st-textarea:focus {
            border-color: var(--primary, #5b5ce2);
            box-shadow: 0 0 0 3px rgba(91,92,226,.12);
        }

        .st-description {
            margin: 7px 0 0;
            color: var(--text-muted, #8992a3);
            font-size: 11px;
            line-height: 1.6;
        }

        .st-card {
            padding: 19px;
            margin-bottom: 17px;
            border: 1px solid var(--border, #e5e7eb);
            border-radius: 15px;
            background: var(--surface-soft, #f8f9fc);
        }

        .st-card h3 {
            margin: 0 0 7px;
            font-size: 14px;
        }

        .st-card p {
            margin: 0;
            color: var(--text-secondary, #657084);
            font-size: 12px;
            line-height: 1.7;
        }

        .st-theme-grid {
            display: grid;
            grid-template-columns: repeat(2,minmax(0,1fr));
            gap: 15px;
        }

        .st-theme-option {
            display: flex;
            min-height: 115px;
            flex-direction: column;
            align-items: flex-start;
            justify-content: space-between;
            padding: 17px;
            border: 2px solid var(--border, #e5e7eb);
            border-radius: 15px;
            background: var(--surface, #ffffff);
            color: var(--text-primary, #172033);
            cursor: pointer;
            transition: .2s ease;
        }

        .st-theme-option:hover {
            transform: translateY(-3px);
            box-shadow: 0 8px 22px rgba(20,30,60,.08);
        }

        .st-theme-option.active {
            border-color: var(--primary, #5b5ce2);
            background: var(--primary-light, #eeeeff);
        }

        .st-theme-option svg {
            width: 25px;
            height: 25px;
        }

        .st-theme-option strong {
            font-size: 13px;
        }

        .st-actions {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
            margin-top: 19px;
        }

        .st-btn {
            display: inline-flex;
            min-height: 42px;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 10px 16px;
            border: 1px solid transparent;
            border-radius: 10px;
            font: inherit;
            font-size: 12px;
            font-weight: 750;
            cursor: pointer;
            transition:
                transform .2s ease,
                box-shadow .2s ease,
                background .2s ease;
        }

        .st-btn:hover {
            transform: translateY(-2px);
            box-shadow: 0 5px 14px rgba(20,30,60,.12);
        }

        .st-btn:active {
            transform: scale(.97);
        }

        .st-btn svg {
            width: 16px;
            height: 16px;
        }

        .st-primary {
            background: var(--primary, #5b5ce2);
            color: white;
        }

        .st-secondary {
            border-color: var(--border, #dfe3eb);
            background: var(--surface, #ffffff);
            color: var(--text-primary, #172033);
        }

        .st-danger {
            background: #fff0f0;
            color: #b42318;
            border-color: #ffd4d4;
        }

        .st-ghost {
            min-height: 34px;
            padding: 7px 11px;
            border: 1px solid var(--border, #e5e7eb);
            border-radius: 8px;
            background: var(--surface, #ffffff);
            color: var(--text-primary, #172033);
            font-size: 11px;
            font-weight: 700;
            cursor: pointer;
        }

        .st-switch-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 15px;
            padding: 14px 0;
            border-bottom: 1px solid var(--border, #e5e7eb);
        }

        .st-switch-row:last-child {
            border-bottom: 0;
        }

        .st-switch-copy strong {
            display: block;
            margin-bottom: 4px;
            font-size: 13px;
        }

        .st-switch-copy small {
            color: var(--text-secondary, #657084);
            font-size: 11px;
        }

        .st-switch {
            position: relative;
            width: 43px;
            height: 24px;
            flex-shrink: 0;
        }

        .st-switch input {
            width: 0;
            height: 0;
            opacity: 0;
        }

        .st-switch span {
            position: absolute;
            inset: 0;
            border-radius: 30px;
            background: #cbd0da;
            cursor: pointer;
            transition: .2s ease;
        }

        .st-switch span::before {
            position: absolute;
            content: "";
            width: 18px;
            height: 18px;
            top: 3px;
            left: 3px;
            border-radius: 50%;
            background: white;
            transition: .2s ease;
        }

        .st-switch input:checked + span {
            background: var(--primary, #5b5ce2);
        }

        .st-switch input:checked + span::before {
            transform: translateX(19px);
        }

        .st-progress {
            width: 100%;
            height: 9px;
            margin-top: 12px;
            overflow: hidden;
            border-radius: 20px;
            background: var(--border, #e5e7eb);
        }

        .st-progress-fill {
            width: 0;
            height: 100%;
            border-radius: inherit;
            background: linear-gradient(90deg,#5b5ce2,#20b9a7);
            transition: width .4s ease;
        }

        .st-storage-number {
            margin: 8px 0;
            font-size: 25px;
            font-weight: 850;
        }

        .st-hidden {
            display: none !important;
        }

        .st-danger-heading {
            color: #b42318;
        }

        .st-fallback-toast {
            position: fixed;
            z-index: 99999;
            right: 18px;
            bottom: 22px;
            max-width: calc(100vw - 36px);
            padding: 13px 18px;
            border-radius: 11px;
            background: #172033;
            color: white;
            font-size: 13px;
            opacity: 0;
            pointer-events: none;
            transform: translateY(12px);
            transition: .25s ease;
        }

        .st-fallback-toast.visible {
            opacity: 1;
            transform: translateY(0);
        }

        .st-fallback-toast.error {
            background: #b42318;
        }

        @media (max-width: 850px) {
            .st-layout {
                grid-template-columns: 1fr;
            }

            .st-sidebar {
                position: static;
                display: flex;
                gap: 6px;
                overflow-x: auto;
                padding: 9px;
            }

            .st-sidebar-title {
                display: none;
            }

            .st-nav {
                width: auto;
                min-width: max-content;
                margin: 0;
                padding: 10px 12px;
            }

            .st-nav:hover {
                transform: none;
            }

            .st-content {
                padding: 19px;
            }
        }

        @media (max-width: 560px) {
            .st-grid,
            .st-theme-grid {
                grid-template-columns: 1fr;
            }

            .st-content {
                padding: 15px;
                border-radius: 15px;
            }

            .st-heading h2 {
                font-size: 20px;
            }

            .st-profile-header {
                align-items: flex-start;
                padding: 14px;
            }

            .st-avatar {
                width: 61px;
                height: 61px;
            }

            .st-actions .st-btn {
                flex: 1 1 100%;
            }
        }

        @media (prefers-reduced-motion: reduce) {
            .st-app *,
            .st-app *::before,
            .st-app *::after {
                animation-duration: .01ms !important;
                transition-duration: .01ms !important;
            }
        }

        `;

        document.head.appendChild(style);
    }

    /* =====================================================
       6. BUILD INTERFACE
       ===================================================== */

    function createInterface() {
        const container = getContainer();

        if (!container) {
            return false;
        }

        injectStyles();

        const navigation = TABS.map(tab => `
            <button
                type="button"
                class="st-nav"
                data-tab="${tab.id}"
                aria-current="false">

                <i data-lucide="${tab.icon}"></i>
                <span>${tab.label}</span>

            </button>
        `).join("");

        container.innerHTML = `

        <div class="st-app">

            <div class="st-layout">

                <aside class="st-sidebar">

                    <div class="st-sidebar-title">
                        Settings Menu
                    </div>

                    ${navigation}

                </aside>

                <main class="st-content">

                    <!-- PROFILE -->

                    <section
                        class="st-section"
                        data-section="profile">

                        <div class="st-heading">
                            <h2>My Profile</h2>
                            <p>
                                Manage your personal information
                                and student profile.
                            </p>
                        </div>

                        <div class="st-profile-header">

                            <div
                                class="st-avatar"
                                id="st-avatar">
                                S
                            </div>

                            <div class="st-profile-info">

                                <h3 id="st-profile-name">
                                    Student
                                </h3>

                                <p id="st-profile-email">
                                    Your personal study profile
                                </p>

                                <div class="st-actions">

                                    <button
                                        class="st-ghost"
                                        type="button"
                                        id="st-upload-photo">
                                        Upload Photo
                                    </button>

                                    <button
                                        class="st-ghost"
                                        type="button"
                                        id="st-remove-photo">
                                        Remove Photo
                                    </button>

                                </div>

                            </div>

                        </div>

                        <input
                            type="file"
                            id="st-photo-input"
                            class="st-hidden"
                            accept="image/png,image/jpeg,image/webp">

                        <div class="st-grid">

                            <div class="st-field">

                                <label for="st-name">
                                    Full Name
                                </label>

                                <input
                                    class="st-input"
                                    id="st-name"
                                    type="text"
                                    maxlength="70"
                                    placeholder="Enter your name">

                            </div>

                            <div class="st-field">

                                <label for="st-email">
                                    Email Address
                                </label>

                                <input
                                    class="st-input"
                                    id="st-email"
                                    type="email"
                                    maxlength="120"
                                    placeholder="Enter email address">

                            </div>

                            <div class="st-field">

                                <label for="st-institution">
                                    School / Institution
                                </label>

                                <input
                                    class="st-input"
                                    id="st-institution"
                                    type="text"
                                    maxlength="120"
                                    placeholder="Your institution">

                            </div>

                            <div class="st-field">

                                <label for="st-study-level">
                                    Study Level
                                </label>

                                <input
                                    class="st-input"
                                    id="st-study-level"
                                    type="text"
                                    maxlength="80"
                                    placeholder="e.g. Secondary, College">

                            </div>

                        </div>

                        <div class="st-field">

                            <label for="st-bio">
                                About Me
                            </label>

                            <textarea
                                class="st-textarea"
                                id="st-bio"
                                maxlength="500"
                                placeholder="Write something about your learning goals..."></textarea>

                        </div>

                        <div class="st-actions">

                            <button
                                type="button"
                                class="st-btn st-primary"
                                id="st-save-profile">

                                <i data-lucide="save"></i>
                                Save Profile

                            </button>

                        </div>

                    </section>


                    <!-- APPEARANCE -->

                    <section
                        class="st-section"
                        data-section="appearance">

                        <div class="st-heading">

                            <h2>Appearance</h2>

                            <p>
                                Choose the visual theme
                                for your Focusly workspace.
                            </p>

                        </div>

                        <div class="st-theme-grid">

                            <button
                                type="button"
                                class="st-theme-option"
                                data-st-theme="light">

                                <i data-lucide="sun"></i>
                                <strong>Light Mode</strong>

                            </button>

                            <button
                                type="button"
                                class="st-theme-option"
                                data-st-theme="dark">

                                <i data-lucide="moon"></i>
                                <strong>Dark Mode</strong>

                            </button>

                        </div>

                        <div class="st-card" style="margin-top:20px;">

                            <h3>Consistent Appearance</h3>

                            <p>
                                The selected theme is applied to
                                the complete application, including
                                the Settings page.
                            </p>

                        </div>

                    </section>


                    <!-- STUDY GOALS -->

                    <section
                        class="st-section"
                        data-section="study">

                        <div class="st-heading">

                            <h2>Study Goals</h2>

                            <p>
                                Set a daily study target and
                                track your progress.
                            </p>

                        </div>

                        <div class="st-field">

                            <label for="st-daily-goal">
                                Daily Study Goal (Minutes)
                            </label>

                            <input
                                class="st-input"
                                id="st-daily-goal"
                                type="number"
                                min="15"
                                max="1440"
                                step="15">

                            <p class="st-description">
                                Minimum 15 minutes and maximum
                                1440 minutes.
                            </p>

                        </div>

                        <div class="st-card">

                            <h3>Your Daily Target</h3>

                            <div
                                class="st-storage-number"
                                id="st-goal-preview">
                                4 hr
                            </div>

                            <p>
                                This target can be used by
                                Dashboard and Analytics.
                            </p>

                        </div>

                        <div class="st-actions">

                            <button
                                type="button"
                                class="st-btn st-primary"
                                id="st-save-goal">

                                <i data-lucide="save"></i>
                                Save Study Goal

                            </button>

                        </div>

                    </section>


                    <!-- TIMER -->

                    <section
                        class="st-section"
                        data-section="timer">

                        <div class="st-heading">

                            <h2>Focus Timer</h2>

                            <p>
                                Customize your focus sessions
                                and break durations.
                            </p>

                        </div>

                        <div class="st-grid">

                            <div class="st-field">

                                <label for="st-focus">
                                    Focus Duration (Minutes)
                                </label>

                                <input
                                    class="st-input"
                                    id="st-focus"
                                    type="number"
                                    min="1"
                                    max="180">

                            </div>

                            <div class="st-field">

                                <label for="st-short">
                                    Short Break (Minutes)
                                </label>

                                <input
                                    class="st-input"
                                    id="st-short"
                                    type="number"
                                    min="1"
                                    max="60">

                            </div>

                            <div class="st-field">

                                <label for="st-long">
                                    Long Break (Minutes)
                                </label>

                                <input
                                    class="st-input"
                                    id="st-long"
                                    type="number"
                                    min="1"
                                    max="90">

                            </div>

                            <div class="st-field">

                                <label for="st-sessions">
                                    Sessions Before Long Break
                                </label>

                                <input
                                    class="st-input"
                                    id="st-sessions"
                                    type="number"
                                    min="2"
                                    max="12">

                            </div>

                        </div>

                        <div class="st-card">

                            <h3>Focus Routine</h3>

                            <p>
                                Complete your focus session,
                                take a short break, and use a
                                longer break after several sessions.
                            </p>

                        </div>

                        <div class="st-actions">

                            <button
                                type="button"
                                class="st-btn st-primary"
                                id="st-save-timer">

                                <i data-lucide="save"></i>
                                Save Timer Settings

                            </button>

                        </div>

                    </section>


                    <!-- PREFERENCES -->

                    <section
                        class="st-section"
                        data-section="preferences">

                        <div class="st-heading">

                            <h2>Preferences</h2>

                            <p>
                                Configure your preferred
                                application behaviour.
                            </p>

                        </div>

                        <div class="st-card">

                            <div class="st-switch-row">

                                <div class="st-switch-copy">

                                    <strong>Sound Effects</strong>

                                    <small>
                                        Enable supported interface sounds.
                                    </small>

                                </div>

                                <label class="st-switch">

                                    <input
                                        type="checkbox"
                                        id="st-sound">

                                    <span></span>

                                </label>

                            </div>

                            <div class="st-switch-row">

                                <div class="st-switch-copy">

                                    <strong>Notifications</strong>

                                    <small>
                                        Enable supported reminders.
                                    </small>

                                </div>

                                <label class="st-switch">

                                    <input
                                        type="checkbox"
                                        id="st-notifications">

                                    <span></span>

                                </label>

                            </div>

                            <div class="st-switch-row">

                                <div class="st-switch-copy">

                                    <strong>Animations</strong>

                                    <small>
                                        Enable interface animations.
                                    </small>

                                </div>

                                <label class="st-switch">

                                    <input
                                        type="checkbox"
                                        id="st-animations">

                                    <span></span>

                                </label>

                            </div>

                            <div class="st-switch-row">

                                <div class="st-switch-copy">

                                    <strong>Auto Save</strong>

                                    <small>
                                        Enable automatic saving
                                        where supported.
                                    </small>

                                </div>

                                <label class="st-switch">

                                    <input
                                        type="checkbox"
                                        id="st-autosave">

                                    <span></span>

                                </label>

                            </div>

                            <div class="st-switch-row">

                                <div class="st-switch-copy">

                                    <strong>Motivation Messages</strong>

                                    <small>
                                        Show supported motivational
                                        messages.
                                    </small>

                                </div>

                                <label class="st-switch">

                                    <input
                                        type="checkbox"
                                        id="st-motivation">

                                    <span></span>

                                </label>

                            </div>

                        </div>

                        <div class="st-grid">

                            <div class="st-field">

                                <label for="st-week-start">
                                    First Day of the Week
                                </label>

                                <select
                                    class="st-select"
                                    id="st-week-start">

                                    <option value="monday">
                                        Monday
                                    </option>

                                    <option value="sunday">
                                        Sunday
                                    </option>

                                </select>

                            </div>

                            <div class="st-field">

                                <label for="st-time-format">
                                    Time Format
                                </label>

                                <select
                                    class="st-select"
                                    id="st-time-format">

                                    <option value="12h">
                                        12-hour
                                    </option>

                                    <option value="24h">
                                        24-hour
                                    </option>

                                </select>

                            </div>

                        </div>

                        <div class="st-actions">

                            <button
                                type="button"
                                class="st-btn st-primary"
                                id="st-save-preferences">

                                <i data-lucide="save"></i>
                                Save Preferences

                            </button>

                        </div>

                    </section>


                    <!-- DATA & BACKUP -->

                    <section
                        class="st-section"
                        data-section="data">

                        <div class="st-heading">

                            <h2>Data & Backup</h2>

                            <p>
                                Manage your locally stored
                                Focusly information.
                            </p>

                        </div>

                        <div class="st-card">

                            <h3>Local Storage Usage</h3>

                            <div
                                class="st-storage-number"
                                id="st-storage-number">
                                Checking...
                            </div>

                            <div class="st-progress">

                                <div
                                    class="st-progress-fill"
                                    id="st-storage-fill">
                                </div>

                            </div>

                            <p
                                id="st-storage-detail"
                                style="margin-top:10px;">
                                Checking storage information...
                            </p>

                        </div>

                        <div class="st-card">

                            <h3>Export Your Backup</h3>

                            <p>
                                Download a JSON backup containing
                                your Focusly database.
                            </p>

                            <div class="st-actions">

                                <button
                                    type="button"
                                    class="st-btn st-primary"
                                    id="st-export">

                                    <i data-lucide="download"></i>
                                    Export Backup

                                </button>

                            </div>

                        </div>

                        <div class="st-card">

                            <h3>Restore Backup</h3>

                            <p>
                                Restore a previously exported
                                Focusly JSON backup. Restoring
                                replaces the current database.
                            </p>

                            <div class="st-actions">

                                <button
                                    type="button"
                                    class="st-btn st-secondary"
                                    id="st-import">

                                    <i data-lucide="upload"></i>
                                    Choose Backup File

                                </button>

                                <input
                                    type="file"
                                    id="st-import-file"
                                    class="st-hidden"
                                    accept=".json,application/json">

                            </div>

                        </div>

                        <div class="st-card">

                            <h3 class="st-danger-heading">
                                Reset Application Data
                            </h3>

                            <p>
                                This resets the Focusly database
                                stored in this browser. A backup
                                is created before resetting.
                            </p>

                            <div class="st-actions">

                                <button
                                    type="button"
                                    class="st-btn st-danger"
                                    id="st-reset">

                                    <i data-lucide="refresh-ccw"></i>
                                    Reset Database

                                </button>

                            </div>

                        </div>

                    </section>


                    <!-- ABOUT -->

                    <section
                        class="st-section"
                        data-section="about">

                        <div class="st-heading">

                            <h2>About Focusly</h2>

                            <p>
                                Your personal study and
                                productivity workspace.
                            </p>

                        </div>

                        <div class="st-card">

                            <h3>Focusly</h3>

                            <p>
                                Focusly is designed to help
                                students organize study sessions,
                                manage learning activities,
                                track progress and build
                                productive study routines.
                            </p>

                        </div>

                        <div class="st-grid">

                            <div class="st-card">
                                <h3>Application</h3>
                                <p>Focusly</p>
                            </div>

                            <div class="st-card">
                                <h3>Version</h3>
                                <p>${APP.version}</p>
                            </div>

                            <div class="st-card">
                                <h3>Storage</h3>
                                <p>Local Browser Storage</p>
                            </div>

                            <div class="st-card">
                                <h3>Platform</h3>
                                <p>Web Application</p>
                            </div>

                        </div>

                    </section>

                </main>

            </div>

        </div>
        `;

        if (window.lucide) {
            window.lucide.createIcons();
        }

        return true;
    }

    /* =====================================================
       7. PROFILE RENDERING
       ===================================================== */

    function renderProfile() {
        const profile = state.profile;

        const fields = {
            "st-name": profile.name,
            "st-email": profile.email,
            "st-institution": profile.institution,
            "st-study-level": profile.studyLevel,
            "st-bio": profile.bio
        };

        Object.entries(fields).forEach(([id, value]) => {
            const field = $("#" + id);

            if (
                field &&
                document.activeElement !== field
            ) {
                field.value = value || "";
            }
        });

        const avatar = $("#st-avatar");

        if (avatar) {
            if (profile.avatar) {
                avatar.innerHTML = `
                    <img
                        src="${escapeHTML(profile.avatar)}"
                        alt="Profile photo">
                `;
            } else {
                avatar.textContent = initials(profile.name);
            }
        }

        const name = $("#st-profile-name");

        if (name) {
            name.textContent = profile.name || "Student";
        }

        const email = $("#st-profile-email");

        if (email) {
            email.textContent =
                profile.email || "Your personal study profile";
        }
    }

    /* =====================================================
       8. SETTINGS RENDERING
       ===================================================== */

    function renderSettings() {
        const settings = state.settings;

        const values = {
            "st-daily-goal": settings.dailyStudyGoal,
            "st-focus": settings.focusDuration,
            "st-short": settings.shortBreakDuration,
            "st-long": settings.longBreakDuration,
            "st-sessions": settings.sessionsBeforeLongBreak
        };

        Object.entries(values).forEach(([id, value]) => {
            const field = $("#" + id);

            if (field) {
                field.value = value;
            }
        });

        const checks = {
            "st-sound": settings.soundEnabled,
            "st-notifications": settings.notificationsEnabled,
            "st-animations": settings.animationsEnabled,
            "st-autosave": settings.autoSaveEnabled,
            "st-motivation": settings.showMotivation
        };

        Object.entries(checks).forEach(([id, value]) => {
            const field = $("#" + id);

            if (field) {
                field.checked = value !== false;
            }
        });

        const week = $("#st-week-start");
        const time = $("#st-time-format");

        if (week) {
            week.value = settings.weekStartsOn || "monday";
        }

        if (time) {
            time.value = settings.timeFormat || "12h";
        }

        updateGoalPreview();
        renderThemeButtons(settings.theme);
    }

    /* =====================================================
       9. TAB NAVIGATION
       ===================================================== */

    function switchTab(tab) {
        if (!TABS.some(item => item.id === tab)) {
            return false;
        }

        state.activeTab = tab;

        $$(".st-nav").forEach(button => {
            const active = button.dataset.tab === tab;

            button.classList.toggle("active", active);

            button.setAttribute(
                "aria-current",
                active ? "page" : "false"
            );
        });

        $$(".st-section").forEach(section => {
            const active = section.dataset.section === tab;

            section.classList.toggle("active", active);
            section.hidden = !active;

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
       10. GOAL PREVIEW
       ===================================================== */

    function updateGoalPreview() {
        const input = $("#st-daily-goal");
        const preview = $("#st-goal-preview");

        if (!input || !preview) {
            return;
        }

        const value = clamp(
            input.value,
            15,
            1440,
            240
        );

        preview.textContent = formatMinutes(value);
    }

    /* =====================================================
       11. SAVE PROFILE
       ===================================================== */

    function saveProfileForm() {
        const changes = {
            name: $("#st-name")?.value.trim() || "",
            email: $("#st-email")?.value.trim() || "",
            institution:
                $("#st-institution")?.value.trim() || "",
            studyLevel:
                $("#st-study-level")?.value.trim() || "",
            bio: $("#st-bio")?.value.trim() || ""
        };

        if (
            changes.email &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(changes.email)
        ) {
            notify(
                "Please enter a valid email address.",
                "error"
            );

            return false;
        }

        try {
            saveProfile(changes);
            renderProfile();

            notify(
                "Profile saved successfully.",
                "success"
            );

            return true;

        } catch (error) {
            console.error(error);

            notify(
                error.message || "Could not save profile.",
                "error"
            );

            return false;
        }
    }

    /* =====================================================
       12. PROFILE PHOTO
       ===================================================== */

    function uploadProfilePhoto(file) {
        if (!file) return;

        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowed.includes(file.type)) {
            notify(
                "Choose a JPG, PNG or WebP image.",
                "error"
            );

            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            notify(
                "Profile image must be smaller than 2 MB.",
                "error"
            );

            return;
        }

        const reader = new FileReader();

        reader.onload = function () {
            try {
                saveProfile({
                    avatar: reader.result
                });

                renderProfile();

                notify(
                    "Profile photo updated.",
                    "success"
                );

            } catch (error) {
                console.error(error);

                notify(
                    "Could not save profile photo.",
                    "error"
                );
            }
        };

        reader.onerror = function () {
            notify(
                "Could not read the selected image.",
                "error"
            );
        };

        reader.readAsDataURL(file);
    }

    function removeProfilePhoto() {
        if (!state.profile.avatar) {
            notify(
                "There is no profile photo to remove.",
                "info"
            );

            return;
        }

        saveProfile({
            avatar: ""
        });

        renderProfile();

        notify(
            "Profile photo removed.",
            "success"
        );
    }

    /* =====================================================
       13. SAVE STUDY GOAL
       ===================================================== */

    function saveStudyGoal() {
        const input = $("#st-daily-goal");

        if (!input) return false;

        const goal = Number(input.value);

        if (
            !Number.isInteger(goal) ||
            goal < 15 ||
            goal > 1440
        ) {
            notify(
                "Daily goal must be between 15 and 1440 minutes.",
                "error"
            );

            return false;
        }

        try {
            saveSettings({
                dailyStudyGoal: goal
            });

            updateGoalPreview();

            notify(
                "Study goal saved successfully.",
                "success"
            );

            return true;

        } catch (error) {
            console.error(error);

            notify(
                "Could not save study goal.",
                "error"
            );

            return false;
        }
    }

    /* =====================================================
       14. SAVE TIMER SETTINGS
       ===================================================== */

    function saveTimerSettings() {
        const focus = Number($("#st-focus")?.value);
        const shortBreak = Number($("#st-short")?.value);
        const longBreak = Number($("#st-long")?.value);
        const sessions = Number($("#st-sessions")?.value);

        const valid =
            Number.isInteger(focus) &&
            focus >= 1 &&
            focus <= 180 &&

            Number.isInteger(shortBreak) &&
            shortBreak >= 1 &&
            shortBreak <= 60 &&

            Number.isInteger(longBreak) &&
            longBreak >= 1 &&
            longBreak <= 90 &&

            Number.isInteger(sessions) &&
            sessions >= 2 &&
            sessions <= 12;

        if (!valid) {
            notify(
                "Please check the timer values.",
                "error"
            );

            return false;
        }

        try {
            saveSettings({
                focusDuration: focus,
                shortBreakDuration: shortBreak,
                longBreakDuration: longBreak,
                sessionsBeforeLongBreak: sessions
            });

            notify(
                "Timer settings saved.",
                "success"
            );

            return true;

        } catch (error) {
            console.error(error);

            notify(
                "Could not save timer settings.",
                "error"
            );

            return false;
        }
    }

    /* =====================================================
       15. SAVE PREFERENCES
       ===================================================== */

    function savePreferences() {
        const week = $("#st-week-start")?.value;
        const time = $("#st-time-format")?.value;

        if (
            !["monday", "sunday"].includes(week) ||
            !["12h", "24h"].includes(time)
        ) {
            notify(
                "Please select valid preferences.",
                "error"
            );

            return false;
        }

        const changes = {
            soundEnabled: $("#st-sound").checked,
            notificationsEnabled:
                $("#st-notifications").checked,
            animationsEnabled:
                $("#st-animations").checked,
            autoSaveEnabled:
                $("#st-autosave").checked,
            showMotivation:
                $("#st-motivation").checked,
            weekStartsOn: week,
            timeFormat: time
        };

        try {
            saveSettings(changes);

            document.documentElement.dataset.animations =
                changes.animationsEnabled
                    ? "enabled"
                    : "disabled";

            document.documentElement.dataset.sound =
                changes.soundEnabled
                    ? "enabled"
                    : "disabled";

            notify(
                "Preferences saved successfully.",
                "success"
            );

            return true;

        } catch (error) {
            console.error(error);

            notify(
                "Could not save preferences.",
                "error"
            );

            return false;
        }
    }

    /* =====================================================
       16. STORAGE MONITOR
       ===================================================== */

    function updateStorageInfo() {
        const number = $("#st-storage-number");
        const fill = $("#st-storage-fill");
        const detail = $("#st-storage-detail");

        if (!number || !fill || !detail) {
            return;
        }

        try {
            const usage = getStorage().getStorageUsage();

            const used = Number(usage.usedBytes) || 0;

            const limitMB =
                Number(usage.estimatedLimitMB) || 5;

            const limit = limitMB * 1024 * 1024;

            const percentage = Math.min(
                100,
                Math.round((used / limit) * 100)
            );

            number.textContent = formatBytes(used);

            fill.style.width = percentage + "%";

            detail.textContent =
                percentage +
                "% of estimated " +
                limitMB +
                " MB browser storage used. " +
                (Number(usage.totalKeys) || 0) +
                " LocalStorage keys detected.";

            if (usage.warning) {
                detail.textContent +=
                    " Storage usage is high. Export a backup.";
            }

        } catch (error) {
            console.error(error);

            number.textContent = "Unavailable";
            detail.textContent =
                "Storage information could not be loaded.";

            fill.style.width = "0%";
        }
    }

    /* =====================================================
       17. EXPORT BACKUP
       ===================================================== */

    function exportBackup() {
        try {
            const result = getStorage().exportBackup();

            if (result === false) {
                throw new Error("Backup export failed.");
            }

            notify(
                "Backup download started.",
                "success"
            );

        } catch (error) {
            console.error(error);

            notify(
                error.message || "Unable to export backup.",
                "error"
            );
        }
    }

    /* =====================================================
       18. IMPORT BACKUP
       ===================================================== */

    async function importBackup() {
        const input = $("#st-import-file");
        const file = input?.files?.[0];

        if (!file) {
            notify(
                "Please select a backup file.",
                "error"
            );

            return;
        }

        if (!file.name.toLowerCase().endsWith(".json")) {
            notify(
                "Please select a JSON backup file.",
                "error"
            );

            input.value = "";

            return;
        }

        const confirmed = await confirmAction({
            title: "Restore Focusly Backup",
            message:
                "Restoring this backup replaces the current Focusly database. Export your current data before continuing.",
            confirmText: "Restore Backup",
            cancelText: "Cancel"
        });

        if (!confirmed) {
            input.value = "";
            return;
        }

        try {
            const storage = getStorage();

            const backup = await storage.importBackupFile(file);

            if (!backup) {
                throw new Error("Invalid backup file.");
            }

            const result = storage.restoreBackup(backup);

            if (result === false) {
                throw new Error("Backup restoration failed.");
            }

            notify(
                "Backup restored. Reloading Focusly...",
                "success"
            );

            window.setTimeout(() => {
                window.location.reload();
            }, 1000);

        } catch (error) {
            console.error(error);

            notify(
                error.message || "Unable to restore backup.",
                "error"
            );

        } finally {
            input.value = "";
        }
    }

    /* =====================================================
       19. RESET DATABASE
       ===================================================== */

    async function resetDatabase() {
        const first = await confirmAction({
            title: "Reset Focusly Data",
            message:
                "This will reset the database stored in this browser. A backup will be created before resetting.",
            confirmText: "Continue",
            cancelText: "Cancel"
        });

        if (!first) return;

        const second = await confirmAction({
            title: "Final Confirmation",
            message:
                "Are you sure you want to reset all Focusly database information?",
            confirmText: "Reset Everything",
            cancelText: "Keep My Data"
        });

        if (!second) return;

        try {
            const result = getStorage().resetDatabase({
                confirm: true
            });

            if (result === false) {
                throw new Error("Database reset failed.");
            }

            notify(
                "Database reset. Reloading Focusly...",
                "success"
            );

            window.setTimeout(() => {
                window.location.reload();
            }, 1000);

        } catch (error) {
            console.error(error);

            notify(
                error.message || "Unable to reset database.",
                "error"
            );
        }
    }

    /* =====================================================
       20. EVENT HANDLERS
       ===================================================== */

    function bindEvents() {
        const container = getContainer();

        if (!container || container.dataset.stBound === "true") {
            return;
        }

        container.dataset.stBound = "true";

        container.addEventListener("click", event => {
            const target = event.target instanceof Element
                ? event.target
                : event.target?.parentElement;

            if (!target) return;

            const nav = target.closest(".st-nav");

            if (nav && container.contains(nav)) {
                switchTab(nav.dataset.tab);
                return;
            }

            const theme = target.closest("[data-st-theme]");

            if (theme && container.contains(theme)) {
                selectTheme(theme.dataset.stTheme);
                return;
            }

            const button = target.closest("button[id]");

            if (!button || !container.contains(button)) {
                return;
            }

            switch (button.id) {
                case "st-upload-photo":
                    $("#st-photo-input")?.click();
                    break;

                case "st-remove-photo":
                    removeProfilePhoto();
                    break;

                case "st-save-profile":
                    saveProfileForm();
                    break;

                case "st-save-goal":
                    saveStudyGoal();
                    break;

                case "st-save-timer":
                    saveTimerSettings();
                    break;

                case "st-save-preferences":
                    savePreferences();
                    break;

                case "st-export":
                    exportBackup();
                    break;

                case "st-import":
                    $("#st-import-file")?.click();
                    break;

                case "st-reset":
                    resetDatabase();
                    break;
            }
        });

        container.addEventListener("input", event => {
            if (event.target.id === "st-daily-goal") {
                updateGoalPreview();
            }
        });

        container.addEventListener("change", event => {
            if (event.target.id === "st-photo-input") {
                const file = event.target.files?.[0];

                if (file) {
                    uploadProfilePhoto(file);
                }

                event.target.value = "";
            }

            if (event.target.id === "st-import-file") {
                const file = event.target.files?.[0];

                if (file) {
                    notify(
                        "Selected backup: " + file.name,
                        "info"
                    );

                    importBackup();
                }
            }
        });
    }

    /* =====================================================
       21. EXTERNAL THEME EVENTS
       ===================================================== */

    function bindExternalEvents() {
        window.addEventListener(
            "focusly:theme-changed",
            event => {
                const theme =
                    event.detail?.theme ||
                    document.documentElement.dataset.theme ||
                    "light";

                state.settings.theme = theme;

                renderThemeButtons(theme);
            }
        );

        window.addEventListener(
            "storage",
            event => {
                if (
                    event.key === "focusly_database" ||
                    event.key === null
                ) {
                    try {
                        readSettings();
                        readProfile();

                        renderSettings();
                        renderProfile();

                        applyTheme(
                            state.settings.theme,
                            false
                        );

                    } catch (error) {
                        console.warn(
                            "[Focusly Settings] Storage refresh failed.",
                            error
                        );
                    }
                }
            }
        );

        window.addEventListener(
            "focusly:storage-updated",
            () => {
                try {
                    readSettings();
                    readProfile();

                    renderSettings();
                    renderProfile();

                } catch (error) {
                    console.warn(error);
                }
            }
        );
    }

    /* =====================================================
       22. INITIALIZATION
       ===================================================== */

    function init() {
        if (state.initialized) {
            return true;
        }

        if (!window.FocuslyStorage) {
            console.warn(
                "[Focusly Settings] FocuslyStorage is not available yet."
            );

            return false;
        }

        if (!getContainer()) {
            console.warn(
                "[Focusly Settings] #settings-container was not found."
            );

            return false;
        }

        try {
            state.storage = getStorage();

            createInterface();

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

            switchTab("profile");

            state.initialized = true;

            console.info(
                "[Focusly Settings] Initialized successfully."
            );

            return true;

        } catch (error) {
            console.error(
                "[Focusly Settings] Initialization failed:",
                error
            );

            notify(
                "Settings could not be initialized.",
                "error"
            );

            return false;
        }
    }

    /* =====================================================
       23. REFRESH
       ===================================================== */

    function refresh() {
        if (!state.initialized) {
            return init();
        }

        try {
            readSettings();
            readProfile();

            renderSettings();
            renderProfile();

            updateStorageInfo();

            return true;

        } catch (error) {
            console.error(error);
            return false;
        }
    }

    /* =====================================================
       24. PUBLIC API
       ===================================================== */

    window.FocuslySettings = {

        init,

        refresh,

        getSettings() {
            return {
                ...state.settings
            };
        },

        getProfile() {
            return {
                ...state.profile
            };
        },

        switchTab,

        applyTheme,

        updateStorageInfo,

        saveProfile: saveProfileForm,

        saveStudyGoal,

        saveTimerSettings,

        savePreferences,

        exportBackup,

        importBackup,

        resetDatabase

    };

    /* =====================================================
       25. STARTUP
       ===================================================== */

    function start() {
        if (init()) {
            return;
        }

        let attempts = 0;

        const retry = window.setInterval(() => {
            attempts++;

            if (init() || attempts >= 20) {
                window.clearInterval(retry);
            }

        }, 250);
    }

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            start,
            {
                once: true
            }
        );
    } else {
        start();
    }

})(window, document);
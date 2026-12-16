/* =========================================================
   FOCUSLY — PREMIUM SETTINGS CENTER
   File: js/settings.js
   Version: 4.0.0

   Features:
   - Profile management and profile photo
   - Light / Dark theme
   - Settings search
   - Daily study goal
   - Focus timer preferences
   - Application preferences
   - Local backup export
   - Backup restore
   - Storage monitoring
   - Database reset
   - Responsive settings interface
========================================================= */

(function (window, document) {
    "use strict";

    const DEFAULT_SETTINGS = {
        theme: "light",
        dailyStudyGoal: 240,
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
        bio: "",
        avatar: ""
    };

    const TABS = [
        { id: "profile", label: "Profile", icon: "user-round" },
        { id: "appearance", label: "Appearance", icon: "palette" },
        { id: "study", label: "Study Goals", icon: "target" },
        { id: "timer", label: "Focus Timer", icon: "timer" },
        { id: "preferences", label: "Preferences", icon: "sliders-horizontal" },
        { id: "data", label: "Data & Backup", icon: "database" },
        { id: "about", label: "About Focusly", icon: "info" }
    ];

    const state = {
        settings: { ...DEFAULT_SETTINGS },
        profile: { ...DEFAULT_PROFILE },
        activeTab: "profile",
        initialized: false,
        eventsBound: false,
        searchQuery: ""
    };

    const $ = (selector, root = document) =>
        root.querySelector(selector);

    const $$ = (selector, root = document) =>
        Array.from(root.querySelectorAll(selector));

    const getPage = () =>
        document.getElementById("page-settings");

    const getContainer = () =>
        document.getElementById("settings-container");

    const query = selector => {
        const container = getContainer();
        return container ? $(selector, container) : null;
    };

    const queryAll = selector => {
        const container = getContainer();
        return container ? $$(selector, container) : [];
    };

    /* =====================================================
       UTILITIES
    ===================================================== */

    function notify(message, type = "success") {
        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.showToast === "function"
        ) {
            window.FocuslyApp.showToast(message, type);
        } else {
            console.log("[Focusly Settings]", message);
        }
    }

    async function confirmAction(options = {}) {
        const config = typeof options === "string"
            ? { message: options }
            : options;

        if (
            window.FocuslyApp &&
            typeof window.FocuslyApp.confirmAction === "function"
        ) {
            return Boolean(
                await window.FocuslyApp.confirmAction({
                    title: config.title || "Please confirm",
                    message: config.message || "Continue?",
                    confirmText: config.confirmText || "Continue",
                    cancelText: config.cancelText || "Cancel"
                })
            );
        }

        return window.confirm(config.message || "Continue?");
    }

    function getStorage() {
        if (!window.FocuslyStorage) {
            throw new Error("Focusly storage is not available.");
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
        const value = Math.max(0, Number(bytes) || 0);

        if (value < 1024) return `${value} Bytes`;
        if (value < 1024 * 1024) {
            return `${(value / 1024).toFixed(1)} KB`;
        }

        return `${(value / (1024 * 1024)).toFixed(2)} MB`;
    }

    function formatMinutes(minutes) {
        const value = Math.max(0, Number(minutes) || 0);
        const hours = Math.floor(value / 60);
        const remaining = value % 60;

        if (hours && remaining) return `${hours}h ${remaining}m`;
        if (hours) return `${hours} hour${hours === 1 ? "" : "s"}`;

        return `${remaining} minutes`;
    }

    function safeValue(value) {
        return value === null || value === undefined ? "" : value;
    }

    function initials(name) {
        const words = String(name || "Student")
            .trim()
            .split(/\s+/)
            .filter(Boolean);

        return words.slice(0, 2)
            .map(word => word.charAt(0).toUpperCase())
            .join("") || "S";
    }

    /* =====================================================
       STORAGE
    ===================================================== */

    function readSettings() {
        try {
            const storage = getStorage();
            const saved = storage.getSettings();

            state.settings = {
                ...DEFAULT_SETTINGS,
                ...(saved && typeof saved === "object" ? saved : {})
            };

            state.settings.theme =
                state.settings.theme === "dark" ? "dark" : "light";

            state.settings.weekStartsOn =
                state.settings.weekStartsOn === "sunday"
                    ? "sunday"
                    : "monday";

            state.settings.timeFormat =
                state.settings.timeFormat === "24h"
                    ? "24h"
                    : "12h";

        } catch (error) {
            console.error("[Focusly Settings] Settings read error:", error);
            state.settings = { ...DEFAULT_SETTINGS };
        }
    }

    function writeSettings() {
        try {
            getStorage().updateSettings({ ...state.settings });

            dispatch("focusly:settings-updated", {
                ...state.settings
            });

            return true;

        } catch (error) {
            console.error("[Focusly Settings] Settings save error:", error);
            notify("Unable to save settings.", "error");
            return false;
        }
    }

    function readProfile() {
        try {
            const saved = getStorage().getProfile();

            state.profile = {
                ...DEFAULT_PROFILE,
                ...(saved && typeof saved === "object" ? saved : {})
            };

        } catch (error) {
            console.error("[Focusly Settings] Profile read error:", error);
            state.profile = { ...DEFAULT_PROFILE };
        }
    }

    function writeProfile() {
        try {
            getStorage().updateProfile({ ...state.profile });

            dispatch("focusly:profile-updated", {
                ...state.profile
            });

            return true;

        } catch (error) {
            console.error("[Focusly Settings] Profile save error:", error);
            notify("Unable to save profile.", "error");
            return false;
        }
    }

    /* =====================================================
       THEME
    ===================================================== */

    function applyTheme(theme, save = true) {
        const selected = theme === "dark" ? "dark" : "light";

        state.settings.theme = selected;

        document.documentElement.dataset.theme = selected;
        document.documentElement.classList.toggle(
            "dark-theme",
            selected === "dark"
        );

        if (document.body) {
            document.body.dataset.theme = selected;
            document.body.classList.toggle(
                "dark-theme",
                selected === "dark"
            );
        }

        const themeColor = $('meta[name="theme-color"]');

        if (themeColor) {
            themeColor.content =
                selected === "dark" ? "#111827" : "#ffffff";
        }

        renderThemeControls();

        if (save) {
            if (
                window.FocuslyApp &&
                typeof window.FocuslyApp.setTheme === "function"
            ) {
                window.FocuslyApp.setTheme(selected);
            } else {
                writeSettings();
            }
        }

        dispatch("focusly:theme-changed", {
            theme: selected
        });

        return selected;
    }

    function renderThemeControls() {
        ["light", "dark"].forEach(theme => {
            const button = query(`#st-theme-${theme}`);

            if (!button) return;

            const active = state.settings.theme === theme;

            button.classList.toggle("active", active);
            button.setAttribute("aria-pressed", String(active));
        });
    }

    function handleExternalTheme(event) {
        const theme = event.detail?.theme;

        if (theme !== "light" && theme !== "dark") return;

        state.settings.theme = theme;

        document.documentElement.dataset.theme = theme;
        document.documentElement.classList.toggle(
            "dark-theme",
            theme === "dark"
        );

        document.body?.classList.toggle(
            "dark-theme",
            theme === "dark"
        );

        renderThemeControls();
    }

    /* =====================================================
       INTERFACE
    ===================================================== */

    function createInterface() {
        const page = getPage();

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
                        --st-primary: #625CF4;
                        --st-primary-dark: #5148D9;
                        --st-accent: #26B7A5;
                        --st-bg: var(--bg-primary, #F5F6FC);
                        --st-card: var(--bg-card, #FFFFFF);
                        --st-text: var(--text-primary, #20243A);
                        --st-muted: var(--text-muted, #778096);
                        --st-border: var(--border-color, #E7E9F1);
                        color: var(--st-text);
                        width: 100%;
                        padding: 4px 0 36px;
                    }

                    .st-app * {
                        box-sizing: border-box;
                    }

                    .st-top {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 18px;
                        margin: 0 0 22px;
                    }

                    .st-top-copy {
                        min-width: 0;
                    }

                    .st-top-copy h2 {
                        margin: 0 0 5px;
                        font-size: 20px;
                        font-weight: 800;
                        letter-spacing: -.4px;
                    }

                    .st-top-copy p {
                        margin: 0;
                        color: var(--st-muted);
                        font-size: 12px;
                        line-height: 1.6;
                    }

                    .st-search-wrap {
                        position: relative;
                        width: min(310px, 42%);
                        flex-shrink: 0;
                    }

                    .st-search-wrap i {
                        position: absolute;
                        left: 13px;
                        top: 50%;
                        transform: translateY(-50%);
                        color: var(--st-muted);
                        pointer-events: none;
                    }

                    .st-search {
                        width: 100%;
                        height: 43px;
                        padding: 0 38px 0 39px;
                        border: 1px solid var(--st-border);
                        border-radius: 12px;
                        background: var(--st-card);
                        color: var(--st-text);
                        outline: none;
                        font: inherit;
                        font-size: 12px;
                        transition: .2s;
                    }

                    .st-search:focus {
                        border-color: var(--st-primary);
                        box-shadow: 0 0 0 3px rgba(98,92,244,.11);
                    }

                    .st-search-clear {
                        position: absolute;
                        right: 8px;
                        top: 50%;
                        transform: translateY(-50%);
                        border: 0;
                        background: transparent;
                        color: var(--st-muted);
                        cursor: pointer;
                        width: 27px;
                        height: 27px;
                        border-radius: 7px;
                    }

                    .st-search-clear:hover {
                        background: var(--st-bg);
                    }

                    .st-layout {
                        display: grid;
                        grid-template-columns: 220px minmax(0, 1fr);
                        gap: 18px;
                        align-items: start;
                    }

                    .st-sidebar {
                        background: var(--st-card);
                        border: 1px solid var(--st-border);
                        border-radius: 16px;
                        padding: 9px;
                        position: sticky;
                        top: 16px;
                    }

                    .st-sidebar-label {
                        padding: 10px 11px 8px;
                        color: var(--st-muted);
                        font-size: 9px;
                        font-weight: 800;
                        letter-spacing: 1.1px;
                        text-transform: uppercase;
                    }

                    .st-nav {
                        width: 100%;
                        display: flex;
                        align-items: center;
                        gap: 11px;
                        border: 0;
                        background: transparent;
                        color: var(--st-muted);
                        padding: 12px 11px;
                        border-radius: 10px;
                        text-align: left;
                        cursor: pointer;
                        font: inherit;
                        font-size: 12px;
                        font-weight: 700;
                        margin-bottom: 3px;
                        transition: background .18s, color .18s;
                    }

                    .st-nav i {
                        width: 17px;
                        height: 17px;
                        flex-shrink: 0;
                    }

                    .st-nav:hover {
                        background: var(--st-bg);
                        color: var(--st-text);
                    }

                    .st-nav.active {
                        color: var(--st-primary);
                        background: rgba(98,92,244,.10);
                    }

                    .st-nav[hidden] {
                        display: none !important;
                    }

                    .st-content {
                        min-width: 0;
                    }

                    .st-section {
                        display: none;
                        background: var(--st-card);
                        border: 1px solid var(--st-border);
                        border-radius: 17px;
                        padding: 23px;
                        margin-bottom: 15px;
                        min-width: 0;
                    }

                    .st-section.active {
                        display: block;
                        animation: stEnter .2s ease;
                    }

                    .st-section.st-search-match {
                        display: block;
                    }

                    @keyframes stEnter {
                        from {
                            opacity: 0;
                            transform: translateY(5px);
                        }
                        to {
                            opacity: 1;
                            transform: translateY(0);
                        }
                    }

                    .st-section-heading {
                        margin-bottom: 22px;
                    }

                    .st-section-heading h3 {
                        margin: 0 0 6px;
                        font-size: 17px;
                        font-weight: 800;
                    }

                    .st-description {
                        color: var(--st-muted);
                        font-size: 11px;
                        line-height: 1.7;
                        margin: 0;
                    }

                    .st-field {
                        min-width: 0;
                        margin-bottom: 17px;
                    }

                    .st-field label {
                        display: block;
                        margin-bottom: 7px;
                        font-size: 11px;
                        font-weight: 750;
                    }

                    .st-input,
                    .st-select,
                    .st-textarea {
                        display: block;
                        width: 100%;
                        min-width: 0;
                        border: 1px solid var(--st-border);
                        border-radius: 10px;
                        background: var(--st-card);
                        color: var(--st-text);
                        padding: 12px 13px;
                        font: inherit;
                        font-size: 12px;
                        outline: none;
                        transition: border-color .18s, box-shadow .18s;
                    }

                    .st-input:focus,
                    .st-select:focus,
                    .st-textarea:focus {
                        border-color: var(--st-primary);
                        box-shadow: 0 0 0 3px rgba(98,92,244,.10);
                    }

                    .st-textarea {
                        min-height: 92px;
                        resize: vertical;
                    }

                    .st-grid {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 0 14px;
                    }

                    .st-btn {
                        display: inline-flex;
                        align-items: center;
                        justify-content: center;
                        gap: 8px;
                        min-height: 40px;
                        border: 0;
                        border-radius: 10px;
                        padding: 10px 15px;
                        font: inherit;
                        font-size: 11px;
                        font-weight: 750;
                        cursor: pointer;
                        transition: transform .18s, opacity .18s, background .18s;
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
                        color: #fff;
                    }

                    .st-primary:hover {
                        background: var(--st-primary-dark);
                    }

                    .st-secondary {
                        background: var(--st-bg);
                        color: var(--st-text);
                        border: 1px solid var(--st-border);
                    }

                    .st-danger {
                        background: #FCE9E9;
                        color: #B42318;
                    }

                    .st-actions {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 9px;
                        margin-top: 17px;
                    }

                    .st-profile-hero {
                        display: flex;
                        align-items: center;
                        gap: 17px;
                        padding: 17px;
                        margin-bottom: 22px;
                        border: 1px solid var(--st-border);
                        border-radius: 14px;
                        background: var(--st-bg);
                    }

                    .st-avatar {
                        width: 76px;
                        height: 76px;
                        flex: 0 0 76px;
                        display: grid;
                        place-items: center;
                        overflow: hidden;
                        border-radius: 22px;
                        background: linear-gradient(135deg, #625CF4, #26B7A5);
                        color: white;
                        font-size: 24px;
                        font-weight: 800;
                    }

                    .st-avatar img {
                        width: 100%;
                        height: 100%;
                        object-fit: cover;
                    }

                    .st-profile-info {
                        min-width: 0;
                    }

                    .st-profile-info strong {
                        display: block;
                        font-size: 13px;
                        margin-bottom: 5px;
                    }

                    .st-profile-info small {
                        display: block;
                        color: var(--st-muted);
                        font-size: 10px;
                        line-height: 1.6;
                    }

                    .st-photo-actions {
                        display: flex;
                        flex-wrap: wrap;
                        gap: 7px;
                        margin-top: 9px;
                    }

                    .st-photo-actions .st-btn {
                        min-height: 32px;
                        padding: 7px 10px;
                        font-size: 10px;
                    }

                    .st-hidden-file {
                        display: none !important;
                    }

                    .st-theme-grid {
                        display: grid;
                        grid-template-columns: repeat(2, minmax(0, 1fr));
                        gap: 13px;
                        margin: 17px 0 20px;
                    }

                    .st-theme-card {
                        min-width: 0;
                        padding: 13px;
                        border: 2px solid var(--st-border);
                        border-radius: 13px;
                        background: var(--st-card);
                        color: var(--st-text);
                        text-align: left;
                        cursor: pointer;
                        transition: border-color .18s, background .18s;
                    }

                    .st-theme-card.active {
                        border-color: var(--st-primary);
                        background: rgba(98,92,244,.055);
                    }

                    .st-theme-preview {
                        height: 75px;
                        padding: 10px;
                        border-radius: 8px;
                        margin-bottom: 10px;
                    }

                    .st-theme-preview.light {
                        background: #F0F2FA;
                    }

                    .st-theme-preview.dark {
                        background: #171C2B;
                    }

                    .st-theme-preview span {
                        display: block;
                        height: 7px;
                        width: 55%;
                        border-radius: 5px;
                        background: #625CF4;
                        margin-bottom: 8px;
                    }

                    .st-theme-preview i {
                        display: block;
                        width: 85%;
                        height: 29px;
                        border-radius: 5px;
                        background: white;
                    }

                    .st-theme-preview.dark i {
                        background: #30384B;
                    }

                    .st-theme-card strong {
                        font-size: 11px;
                    }

                    .st-setting-row {
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 15px;
                        padding: 15px 0;
                        border-bottom: 1px solid var(--st-border);
                    }

                    .st-setting-row:last-child {
                        border-bottom: 0;
                    }

                    .st-setting-row strong {
                        display: block;
                        font-size: 11px;
                    }

                    .st-setting-row small {
                        display: block;
                        color: var(--st-muted);
                        font-size: 10px;
                        line-height: 1.6;
                        margin-top: 4px;
                    }

                    .st-switch {
                        appearance: none;
                        width: 42px;
                        height: 23px;
                        flex: 0 0 42px;
                        position: relative;
                        border: 0;
                        border-radius: 20px;
                        background: #C9CED9;
                        cursor: pointer;
                        transition: background .2s;
                    }

                    .st-switch::before {
                        content: "";
                        position: absolute;
                        top: 3px;
                        left: 3px;
                        width: 17px;
                        height: 17px;
                        border-radius: 50%;
                        background: #fff;
                        transition: transform .2s;
                    }

                    .st-switch:checked {
                        background: var(--st-primary);
                    }

                    .st-switch:checked::before {
                        transform: translateX(19px);
                    }

                    .st-info-card {
                        padding: 16px;
                        margin-top: 14px;
                        border: 1px solid var(--st-border);
                        border-radius: 13px;
                        background: var(--st-bg);
                    }

                    .st-info-card strong {
                        font-size: 12px;
                    }

                    .st-info-card p {
                        color: var(--st-muted);
                        font-size: 10px;
                        line-height: 1.7;
                        margin: 7px 0 0;
                    }

                    .st-progress {
                        width: 100%;
                        height: 9px;
                        overflow: hidden;
                        margin: 12px 0;
                        border-radius: 20px;
                        background: var(--st-border);
                    }

                    .st-progress-fill {
                        width: 0;
                        height: 100%;
                        border-radius: inherit;
                        background: linear-gradient(90deg, #625CF4, #26B7A5);
                        transition: width .3s;
                    }

                    .st-danger-zone {
                        padding: 17px;
                        margin-top: 23px;
                        border: 1px solid #F0B8B8;
                        border-radius: 13px;
                        background: rgba(220,53,69,.045);
                    }

                    .st-danger-zone h4 {
                        margin: 0 0 7px;
                        color: #B42318;
                        font-size: 13px;
                    }

                    .st-danger-zone p {
                        color: var(--st-muted);
                        font-size: 10px;
                        line-height: 1.7;
                        margin: 0 0 13px;
                    }

                    .st-goal-preview {
                        color: var(--st-primary);
                        font-size: 11px;
                        font-weight: 750;
                        margin-top: 8px;
                    }

                    .st-version {
                        color: var(--st-muted);
                        font-size: 11px;
                    }

                    .st-empty-search {
                        padding: 28px 16px;
                        text-align: center;
                        color: var(--st-muted);
                        font-size: 12px;
                        border: 1px dashed var(--st-border);
                        border-radius: 13px;
                    }

                    .st-empty-search i {
                        display: block;
                        margin: 0 auto 10px;
                    }

                    .st-search-count {
                        color: var(--st-muted);
                        font-size: 10px;
                        margin: 0 0 12px;
                    }

                    @media(max-width: 800px) {
                        .st-layout {
                            grid-template-columns: 1fr;
                        }

                        .st-sidebar {
                            position: static;
                            display: flex;
                            overflow-x: auto;
                            gap: 5px;
                            scrollbar-width: thin;
                        }

                        .st-sidebar-label {
                            display: none;
                        }

                        .st-nav {
                            flex: 0 0 auto;
                            width: auto;
                            white-space: nowrap;
                            margin: 0;
                        }
                    }

                    @media(max-width: 600px) {
                        .st-top {
                            align-items: stretch;
                            flex-direction: column;
                            gap: 13px;
                        }

                        .st-search-wrap {
                            width: 100%;
                        }

                        .st-section {
                            padding: 16px;
                            border-radius: 14px;
                        }

                        .st-profile-hero {
                            padding: 12px;
                            gap: 12px;
                        }

                        .st-avatar {
                            width: 62px;
                            height: 62px;
                            flex-basis: 62px;
                            border-radius: 17px;
                            font-size: 20px;
                        }
                    }

                    @media(max-width: 420px) {
                        .st-grid {
                            grid-template-columns: 1fr;
                        }

                        .st-theme-grid {
                            gap: 8px;
                        }

                        .st-theme-card {
                            padding: 9px;
                        }

                        .st-profile-hero {
                            align-items: flex-start;
                        }

                        .st-actions .st-btn {
                            flex: 1 1 auto;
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

                <div class="st-top">
                    <div class="st-top-copy">
                        <h2>Personalize your workspace</h2>
                        <p>Manage your profile, study preferences and app data.</p>
                    </div>

                    <div class="st-search-wrap">
                        <i data-lucide="search"></i>
                        <input
                            type="search"
                            class="st-search"
                            id="st-search"
                            placeholder="Search settings..."
                            autocomplete="off"
                            aria-label="Search settings">
                        <button
                            type="button"
                            class="st-search-clear"
                            id="st-search-clear"
                            aria-label="Clear search"
                            hidden>
                            ×
                        </button>
                    </div>
                </div>

                <div id="st-search-count" class="st-search-count" hidden></div>

                <div class="st-layout">

                    <aside class="st-sidebar" aria-label="Settings sections">
                        <div class="st-sidebar-label">Preferences</div>

                        ${TABS.map(tab => `
                            <button
                                type="button"
                                class="st-nav ${tab.id === "profile" ? "active" : ""}"
                                data-tab="${tab.id}">
                                <i data-lucide="${tab.icon}"></i>
                                <span>${tab.label}</span>
                            </button>
                        `).join("")}
                    </aside>

                    <div class="st-content">

                        <section class="st-section active" data-section="profile">
                            <div class="st-section-heading">
                                <h3>Personal Profile</h3>
                                <p class="st-description">Manage your profile information. Your details are saved on this device.</p>
                            </div>

                            <div class="st-profile-hero">
                                <div class="st-avatar" id="st-avatar">
                                    <span id="st-avatar-initials">S</span>
                                </div>

                                <div class="st-profile-info">
                                    <strong id="st-profile-display-name">Student</strong>
                                    <small>Profile photo and personal information</small>

                                    <div class="st-photo-actions">
                                        <button type="button" class="st-btn st-secondary" id="st-photo-upload">
                                            <i data-lucide="camera"></i>
                                            Change Photo
                                        </button>

                                        <button type="button" class="st-btn st-secondary" id="st-photo-remove">
                                            Remove
                                        </button>
                                    </div>
                                </div>

                                <input
                                    type="file"
                                    id="st-photo-file"
                                    class="st-hidden-file"
                                    accept="image/jpeg,image/png,image/webp">
                            </div>

                            <form id="st-profile-form">
                                <div class="st-field">
                                    <label for="st-name">Full Name</label>
                                    <input class="st-input" id="st-name" maxlength="80" required>
                                </div>

                                <div class="st-grid">
                                    <div class="st-field">
                                        <label for="st-email">Email Address</label>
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
                                    <button class="st-btn st-primary" type="submit">
                                        <i data-lucide="save"></i>
                                        Save Profile
                                    </button>
                                </div>
                            </form>
                        </section>

                        <section class="st-section" data-section="appearance">
                            <div class="st-section-heading">
                                <h3>Appearance</h3>
                                <p class="st-description">Choose a comfortable visual theme for your workspace.</p>
                            </div>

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
                            <div class="st-section-heading">
                                <h3>Daily Study Goal</h3>
                                <p class="st-description">Set a manageable daily target that fits your routine.</p>
                            </div>

                            <form id="st-goal-form">
                                <div class="st-field">
                                    <label for="st-daily-goal">Daily Goal (Minutes)</label>
                                    <input class="st-input" id="st-daily-goal" type="number" min="1" max="1440" required>
                                    <div class="st-goal-preview" id="st-goal-preview"></div>
                                </div>

                                <div class="st-info-card">
                                    <strong>Study Goal Tip</strong>
                                    <p>You can adjust your target whenever your schedule changes. Consistency matters more than choosing an unrealistic target.</p>
                                </div>

                                <div class="st-actions">
                                    <button class="st-btn st-primary" type="submit">
                                        <i data-lucide="save"></i>
                                        Save Study Goal
                                    </button>
                                </div>
                            </form>
                        </section>

                        <section class="st-section" data-section="timer">
                            <div class="st-section-heading">
                                <h3>Focus Timer</h3>
                                <p class="st-description">Customize focus sessions and break durations.</p>
                            </div>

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
                                    <button class="st-btn st-primary" type="submit">
                                        <i data-lucide="save"></i>
                                        Save Timer Settings
                                    </button>
                                </div>
                            </form>
                        </section>

                        <section class="st-section" data-section="preferences">
                            <div class="st-section-heading">
                                <h3>Application Preferences</h3>
                                <p class="st-description">Control supported Focusly interface preferences.</p>
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Sound Effects</strong>
                                    <small>Enable supported interface sounds.</small>
                                </div>
                                <input class="st-switch" type="checkbox" id="st-sound" aria-label="Sound effects">
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Animations</strong>
                                    <small>Enable interface animations.</small>
                                </div>
                                <input class="st-switch" type="checkbox" id="st-animations" aria-label="Animations">
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Auto Save</strong>
                                    <small>Enable automatic saving where supported.</small>
                                </div>
                                <input class="st-switch" type="checkbox" id="st-autosave" aria-label="Auto save">
                            </div>

                            <div class="st-setting-row">
                                <div>
                                    <strong>Motivational Messages</strong>
                                    <small>Show motivational messages in supported sections.</small>
                                </div>
                                <input class="st-switch" type="checkbox" id="st-motivation" aria-label="Motivational messages">
                            </div>

                            <div class="st-field" style="margin-top:22px">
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
                                <button type="button" class="st-btn st-primary" id="st-save-preferences">
                                    <i data-lucide="save"></i>
                                    Save Preferences
                                </button>
                            </div>
                        </section>

                        <section class="st-section" data-section="data">
                            <div class="st-section-heading">
                                <h3>Data & Backup</h3>
                                <p class="st-description">Your Focusly information is stored locally in this browser.</p>
                            </div>

                            <div class="st-info-card">
                                <strong>Browser Storage Usage</strong>
                                <p id="st-storage-text">Checking storage...</p>

                                <div class="st-progress">
                                    <div class="st-progress-fill" id="st-storage-fill"></div>
                                </div>

                                <p id="st-storage-detail">Storage information is approximate.</p>

                                <div class="st-actions">
                                    <button type="button" class="st-btn st-secondary" id="st-refresh-storage">
                                        <i data-lucide="refresh-cw"></i>
                                        Refresh Information
                                    </button>
                                </div>
                            </div>

                            <div class="st-info-card">
                                <strong>Export Backup</strong>
                                <p>Download a JSON backup of your Focusly database and keep it somewhere safe.</p>

                                <div class="st-actions">
                                    <button type="button" class="st-btn st-primary" id="st-export">
                                        <i data-lucide="download"></i>
                                        Download Backup
                                    </button>
                                </div>
                            </div>

                            <div class="st-info-card">
                                <strong>Restore Backup</strong>
                                <p>Restore a previously downloaded Focusly JSON backup. This replaces the current database.</p>

                                <div class="st-field" style="margin-top:15px">
                                    <label for="st-import-file">Select Backup File</label>
                                    <input type="file" id="st-import-file" accept=".json,application/json" class="st-input">
                                </div>

                                <div class="st-actions">
                                    <button type="button" class="st-btn st-secondary" id="st-import">
                                        <i data-lucide="upload"></i>
                                        Restore Backup
                                    </button>
                                </div>
                            </div>

                            <div class="st-danger-zone">
                                <h4>Reset Focusly Data</h4>
                                <p>This resets the locally stored Focusly database. Export a backup first. This action cannot be undone.</p>

                                <button type="button" class="st-btn st-danger" id="st-reset">
                                    <i data-lucide="trash-2"></i>
                                    Reset App Data
                                </button>
                            </div>
                        </section>

                        <section class="st-section" data-section="about">
                            <div class="st-section-heading">
                                <h3>About Focusly</h3>
                                <p class="st-description">A personal study and productivity workspace.</p>
                            </div>

                            <div class="st-info-card">
                                <div style="font-size:30px;font-weight:900;color:var(--st-primary)">F</div>
                                <h2 style="margin:8px 0">Focusly</h2>
                                <p>Your personal study and productivity workspace.</p>
                            </div>

                            <div class="st-setting-row">
                                <strong>Application</strong>
                                <span>Focusly</span>
                            </div>

                            <div class="st-setting-row">
                                <strong>Version</strong>
                                <span class="st-version">4.0.0</span>
                            </div>

                            <div class="st-setting-row">
                                <strong>Data Storage</strong>
                                <span>Browser LocalStorage</span>
                            </div>

                            <div class="st-info-card">
                                <strong>Privacy Information</strong>
                                <p>Focusly stores application data locally in your browser. Data is not automatically synchronized between devices. Clearing browser data may remove locally saved information. Export regular backups to protect your work.</p>
                            </div>
                        </section>

                        <div class="st-empty-search" id="st-search-empty" hidden>
                            <i data-lucide="search-x"></i>
                            No matching settings found.
                        </div>

                    </div>
                </div>
            </div>
        `;

        if (window.lucide && typeof window.lucide.createIcons === "function") {
            window.lucide.createIcons();
        }

        return true;
    }

    /* =====================================================
       PROFILE RENDERING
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
            if (element) element.value = safeValue(value);
        });

        const displayName = query("#st-profile-display-name");
        const initialsElement = query("#st-avatar-initials");
        const avatar = query("#st-avatar");

        if (displayName) {
            displayName.textContent = state.profile.name || "Student";
        }

        if (initialsElement) {
            initialsElement.textContent = initials(state.profile.name);
        }

        if (avatar) {
            const oldImage = $("img", avatar);
            if (oldImage) oldImage.remove();

            if (
                typeof state.profile.avatar === "string" &&
                state.profile.avatar.startsWith("data:image/")
            ) {
                const image = document.createElement("img");
                image.src = state.profile.avatar;
                image.alt = "Profile photo";
                avatar.prepend(image);

                if (initialsElement) {
                    initialsElement.hidden = true;
                }
            } else if (initialsElement) {
                initialsElement.hidden = false;
            }
        }

        const removeButton = query("#st-photo-remove");

        if (removeButton) {
            removeButton.disabled = !state.profile.avatar;
        }
    }

    /* =====================================================
       SETTINGS RENDERING
    ===================================================== */

    function renderSettings() {
        const values = {
            "#st-daily-goal": state.settings.dailyStudyGoal,
            "#st-focus": state.settings.focusDuration,
            "#st-short-break": state.settings.shortBreakDuration,
            "#st-long-break": state.settings.longBreakDuration,
            "#st-long-after": state.settings.sessionsBeforeLongBreak,
            "#st-week-start": state.settings.weekStartsOn,
            "#st-time-format": state.settings.timeFormat
        };

        Object.entries(values).forEach(([selector, value]) => {
            const element = query(selector);
            if (element) element.value = value;
        });

        const switches = {
            "#st-sound": state.settings.soundEnabled,
            "#st-animations": state.settings.animationsEnabled,
            "#st-autosave": state.settings.autoSaveEnabled,
            "#st-motivation": state.settings.showMotivation
        };

        Object.entries(switches).forEach(([selector, value]) => {
            const element = query(selector);
            if (element) element.checked = Boolean(value);
        });

        updateGoalPreview();
        updateTimerSummary();
        renderThemeControls();

        document.documentElement.classList.toggle(
            "reduce-animations",
            !state.settings.animationsEnabled
        );
    }

    /* =====================================================
       PROFILE PHOTO
    ===================================================== */

    function processProfilePhoto(file) {
        return new Promise((resolve, reject) => {
            if (!file || !file.type.startsWith("image/")) {
                reject(new Error("Please select a valid image."));
                return;
            }

            if (file.size > 8 * 1024 * 1024) {
                reject(new Error("Please choose an image smaller than 8 MB."));
                return;
            }

            const reader = new FileReader();

            reader.onload = () => {
                const image = new Image();

                image.onload = () => {
                    const maxSize = 320;
                    const scale = Math.min(
                        1,
                        maxSize / Math.max(image.width, image.height)
                    );

                    const canvas = document.createElement("canvas");

                    canvas.width = Math.max(1, Math.round(image.width * scale));
                    canvas.height = Math.max(1, Math.round(image.height * scale));

                    const context = canvas.getContext("2d");

                    if (!context) {
                        reject(new Error("Unable to process this image."));
                        return;
                    }

                    context.drawImage(
                        image,
                        0,
                        0,
                        canvas.width,
                        canvas.height
                    );

                    resolve(
                        canvas.toDataURL("image/jpeg", 0.78)
                    );
                };

                image.onerror = () => {
                    reject(new Error("This image could not be opened."));
                };

                image.src = reader.result;
            };

            reader.onerror = () => {
                reject(new Error("Unable to read the selected image."));
            };

            reader.readAsDataURL(file);
        });
    }

    async function uploadProfilePhoto(file) {
        try {
            const previous = state.profile.avatar;
            state.profile.avatar = await processProfilePhoto(file);

            if (writeProfile()) {
                renderProfile();
                notify("Profile photo updated.");
            } else {
                state.profile.avatar = previous;
                renderProfile();
            }

        } catch (error) {
            notify(error.message || "Unable to update profile photo.", "error");
        }
    }

    function removeProfilePhoto() {
        if (!state.profile.avatar) return;

        state.profile.avatar = "";

        if (writeProfile()) {
            renderProfile();
            notify("Profile photo removed.");
        }
    }

    /* =====================================================
       PROFILE SAVE
    ===================================================== */

    function saveProfile(event) {
        event.preventDefault();

        const name = query("#st-name")?.value.trim() || "";
        const email = query("#st-email")?.value.trim() || "";
        const emailInput = query("#st-email");

        if (!name) {
            notify("Please enter your name.", "error");
            return;
        }

        if (email && emailInput && !emailInput.checkValidity()) {
            notify("Please enter a valid email address.", "error");
            return;
        }

        const previous = { ...state.profile };

        state.profile = {
            ...state.profile,
            name,
            email,
            institution: query("#st-institution")?.value.trim() || "",
            studyLevel: query("#st-level")?.value || "",
            bio: query("#st-bio")?.value.trim() || ""
        };

        if (writeProfile()) {
            renderProfile();
            notify("Profile updated successfully.");
        } else {
            state.profile = previous;
        }
    }

    /* =====================================================
       STUDY GOAL
    ===================================================== */

    function updateGoalPreview() {
        const input = query("#st-daily-goal");
        const preview = query("#st-goal-preview");

        if (!input || !preview) return;

        const minutes = Number(input.value) || 0;

        preview.textContent = minutes > 0
            ? `${formatMinutes(minutes)} daily`
            : "Set a daily goal";
    }

    function saveStudyGoal(event) {
        event.preventDefault();

        const value = Number(query("#st-daily-goal")?.value);

        if (!validNumber(value, 1, 1440)) {
            notify("Enter a valid daily goal between 1 and 1440 minutes.", "error");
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
       TIMER SETTINGS
    ===================================================== */

    function updateTimerSummary() {
        const summary = query("#st-timer-summary");
        if (!summary) return;

        summary.textContent =
            `${state.settings.focusDuration} minutes focus · ` +
            `${state.settings.shortBreakDuration} minutes short break · ` +
            `${state.settings.longBreakDuration} minutes long break · ` +
            `${state.settings.sessionsBeforeLongBreak} sessions before long break`;
    }

    function saveTimerSettings(event) {
        event.preventDefault();

        const values = {
            focusDuration: Number(query("#st-focus")?.value),
            shortBreakDuration: Number(query("#st-short-break")?.value),
            longBreakDuration: Number(query("#st-long-break")?.value),
            sessionsBeforeLongBreak: Number(query("#st-long-after")?.value)
        };

        if (
            !validNumber(values.focusDuration, 1, 180) ||
            !validNumber(values.shortBreakDuration, 1, 60) ||
            !validNumber(values.longBreakDuration, 1, 90) ||
            !validNumber(values.sessionsBeforeLongBreak, 1, 12)
        ) {
            notify("Please enter valid timer durations.", "error");
            return;
        }

        const previous = { ...state.settings };

        Object.assign(state.settings, values);

        if (writeSettings()) {
            updateTimerSummary();
            notify("Timer settings saved.");
        } else {
            state.settings = previous;
        }
    }

    /* =====================================================
       APPLICATION PREFERENCES
    ===================================================== */

    function savePreferences() {
        const previous = { ...state.settings };

        state.settings.soundEnabled = query("#st-sound")?.checked ?? true;
        state.settings.animationsEnabled = query("#st-animations")?.checked ?? true;
        state.settings.autoSaveEnabled = query("#st-autosave")?.checked ?? true;
        state.settings.showMotivation = query("#st-motivation")?.checked ?? true;
        state.settings.weekStartsOn = query("#st-week-start")?.value || "monday";
        state.settings.timeFormat = query("#st-time-format")?.value || "12h";

        if (writeSettings()) {
            document.documentElement.classList.toggle(
                "reduce-animations",
                !state.settings.animationsEnabled
            );

            notify("Preferences saved.");
        } else {
            state.settings = previous;
            renderSettings();
        }
    }

    /* =====================================================
       TAB NAVIGATION
    ===================================================== */

    function switchTab(tab) {
        if (!TABS.some(item => item.id === tab)) return false;

        state.activeTab = tab;
        state.searchQuery = "";

        const search = query("#st-search");
        if (search) search.value = "";

        const clear = query("#st-search-clear");
        if (clear) clear.hidden = true;

        const count = query("#st-search-count");
        if (count) count.hidden = true;

        const empty = query("#st-search-empty");
        if (empty) empty.hidden = true;

        queryAll(".st-nav").forEach(button => {
            const active = button.dataset.tab === tab;
            button.classList.toggle("active", active);
            button.setAttribute("aria-current", active ? "page" : "false");
            button.hidden = false;
        });

        queryAll(".st-section").forEach(section => {
            const active = section.dataset.section === tab;
            section.classList.toggle("active", active);
            section.classList.remove("st-search-match");
            section.hidden = !active;
            section.setAttribute("aria-hidden", String(!active));
        });

        return true;
    }

    /* =====================================================
       SETTINGS SEARCH
    ===================================================== */

    function searchSettings(value) {
        const search = String(value || "").trim().toLowerCase();
        state.searchQuery = search;

        const clear = query("#st-search-clear");
        const count = query("#st-search-count");
        const empty = query("#st-search-empty");

        if (clear) clear.hidden = !search;

        const sections = queryAll(".st-section");
        const navItems = queryAll(".st-nav");

        if (!search) {
            if (count) count.hidden = true;
            if (empty) empty.hidden = true;

            sections.forEach(section => {
                const active = section.dataset.section === state.activeTab;
                section.hidden = !active;
                section.classList.toggle("active", active);
                section.classList.remove("st-search-match");
                section.setAttribute("aria-hidden", String(!active));
            });

            navItems.forEach(button => {
                button.hidden = false;
                button.classList.toggle(
                    "active",
                    button.dataset.tab === state.activeTab
                );
            });

            return;
        }

        let matches = 0;

        sections.forEach(section => {
            const tab = section.dataset.section;
            const nav = navItems.find(item => item.dataset.tab === tab);
            const text = (
                (nav?.textContent || "") + " " + section.textContent
            ).toLowerCase();

            const matched = text.includes(search);

            section.hidden = !matched;
            section.classList.toggle("active", matched);
            section.classList.toggle("st-search-match", matched);
            section.setAttribute("aria-hidden", String(!matched));

            if (nav) nav.hidden = !matched;

            if (matched) matches++;
        });

        if (count) {
            count.hidden = false;
            count.textContent = `${matches} matching section${matches === 1 ? "" : "s"}`;
        }

        if (empty) empty.hidden = matches !== 0;
    }

    /* =====================================================
       STORAGE INFORMATION
    ===================================================== */

    function updateStorageInfo() {
        const text = query("#st-storage-text");
        const fill = query("#st-storage-fill");
        const detail = query("#st-storage-detail");

        if (!text || !fill || !detail) return;

        try {
            const usage = getStorage().getStorageUsage();

            const usedBytes = Number(usage.usedBytes) || 0;
            const limitMB = Number(usage.estimatedLimitMB) || 5;
            const limitBytes = limitMB * 1024 * 1024;

            const percentage = Math.min(
                100,
                Math.round((usedBytes / limitBytes) * 100)
            );

            text.textContent = `${formatBytes(usedBytes)} used`;
            fill.style.width = `${percentage}%`;

            detail.textContent =
                `${percentage}% of the estimated ${limitMB} MB browser storage limit. ` +
                `${Number(usage.totalKeys) || 0} LocalStorage keys detected.`;

            if (usage.warning) {
                detail.textContent +=
                    " Storage usage is high. Consider exporting a backup.";
            }

        } catch (error) {
            text.textContent = "Storage information unavailable.";
            detail.textContent = error.message;
            fill.style.width = "0%";
        }
    }

    /* =====================================================
       BACKUP EXPORT
    ===================================================== */

    function exportBackup() {
        try {
            const result = getStorage().exportBackup();

            if (result === false) {
                throw new Error("Backup export failed.");
            }

            notify("Backup download started.");

        } catch (error) {
            console.error("[Focusly Settings] Export error:", error);
            notify(error.message || "Unable to export backup.", "error");
        }
    }

    /* =====================================================
       BACKUP RESTORE
    ===================================================== */

    async function importBackup() {
        const input = query("#st-import-file");
        const file = input?.files?.[0];

        if (!file) {
            notify("Please select a backup file first.", "error");
            return;
        }

        if (!file.name.toLowerCase().endsWith(".json")) {
            notify("Please select a JSON backup file.", "error");
            return;
        }

        const confirmed = await confirmAction({
            title: "Restore Backup",
            message: "Restoring this backup will replace your current Focusly database. Export your current data first. Continue?",
            confirmText: "Restore Backup",
            cancelText: "Cancel"
        });

        if (!confirmed) return;

        try {
            const storage = getStorage();
            const backup = await storage.importBackupFile(file);

            if (!backup) {
                throw new Error("The selected backup file is invalid.");
            }

            const result = storage.restoreBackup(backup);

            if (result === false) {
                throw new Error("Backup restoration failed.");
            }

            notify("Backup restored successfully. Reloading Focusly.");

            window.setTimeout(() => {
                window.location.reload();
            }, 1000);

        } catch (error) {
            console.error("[Focusly Settings] Restore error:", error);
            notify(error.message || "Unable to restore backup.", "error");
        }
    }

    /* =====================================================
       DATABASE RESET
    ===================================================== */

    async function resetDatabase() {
        const confirmed = await confirmAction({
            title: "Reset Focusly Data",
            message: "This will reset all Focusly data stored in this browser. Export a backup before proceeding. Continue?",
            confirmText: "Continue",
            cancelText: "Cancel"
        });

        if (!confirmed) return;

        const finalConfirmation = await confirmAction({
            title: "Final Confirmation",
            message: "Are you absolutely sure you want to reset your Focusly database?",
            confirmText: "Reset Everything",
            cancelText: "Keep My Data"
        });

        if (!finalConfirmation) return;

        try {
            const result = getStorage().resetDatabase({
                confirm: true
            });

            if (result === false) {
                throw new Error("Database reset failed.");
            }

            notify("Focusly data has been reset. Reloading.");

            window.setTimeout(() => {
                window.location.reload();
            }, 1000);

        } catch (error) {
            console.error("[Focusly Settings] Reset error:", error);
            notify(error.message || "Unable to reset database.", "error");
        }
    }

    /* =====================================================
       EVENT BINDING
    ===================================================== */

    function bindEvents() {
        const container = getContainer();

        if (!container || container.dataset.settingsBound === "true") {
            return;
        }

        container.dataset.settingsBound = "true";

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

            const themeButton = target.closest("[data-theme-choice]");

            if (themeButton && container.contains(themeButton)) {
                applyTheme(themeButton.dataset.themeChoice);
                return;
            }

            const button = target.closest("button[id]");

            if (!button || !container.contains(button)) return;

            switch (button.id) {
                case "st-photo-upload":
                    query("#st-photo-file")?.click();
                    break;

                case "st-photo-remove":
                    removeProfilePhoto();
                    break;

                case "st-search-clear":
                    if (query("#st-search")) {
                        query("#st-search").value = "";
                        searchSettings("");
                        query("#st-search").focus();
                    }
                    break;

                case "st-save-preferences":
                    savePreferences();
                    break;

                case "st-export":
                    exportBackup();
                    break;

                case "st-import":
                    importBackup();
                    break;

                case "st-reset":
                    resetDatabase();
                    break;

                case "st-refresh-storage":
                    updateStorageInfo();
                    notify("Storage information refreshed.");
                    break;
            }
        });

        container.addEventListener("submit", event => {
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

        container.addEventListener("input", event => {
            if (event.target.id === "st-daily-goal") {
                updateGoalPreview();
            }

            if (event.target.id === "st-search") {
                searchSettings(event.target.value);
            }

            if (event.target.id === "st-name") {
                const display = query("#st-profile-display-name");

                if (display) {
                    display.textContent = event.target.value.trim() || "Student";
                }

                const initialsElement = query("#st-avatar-initials");

                if (
                    initialsElement &&
                    !state.profile.avatar
                ) {
                    initialsElement.textContent = initials(event.target.value);
                }
            }
        });

        container.addEventListener("change", event => {
            if (event.target.id === "st-photo-file") {
                const file = event.target.files?.[0];

                if (file) {
                    uploadProfilePhoto(file);
                }

                event.target.value = "";
            }

            if (event.target.id === "st-import-file") {
                const file = event.target.files?.[0];

                if (file) {
                    notify(`Selected: ${file.name}`);
                }
            }
        });
    }

    /* =====================================================
       EXTERNAL EVENTS
    ===================================================== */

    function bindExternalEvents() {
        if (state.eventsBound) return;

        state.eventsBound = true;

        window.addEventListener(
            "focusly:theme-changed",
            handleExternalTheme
        );

        window.addEventListener("storage", event => {
            if (
                event.key === "focusly_database" ||
                event.key === "settings" ||
                event.key === "profile"
            ) {
                readSettings();
                readProfile();
                renderSettings();
                renderProfile();
                applyTheme(state.settings.theme, false);
            }
        });

        window.addEventListener("focusly:storage-updated", event => {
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
        });
    }

    /* =====================================================
       INITIALIZATION
    ===================================================== */

    function init() {
        if (state.initialized) return true;

        if (!window.FocuslyStorage) {
            console.warn("[Focusly Settings] FocuslyStorage is not ready.");
            return false;
        }

        if (!getPage()) {
            console.warn("[Focusly Settings] Settings page not found.");
            return false;
        }

        if (!createInterface()) return false;

        readSettings();
        readProfile();

        applyTheme(state.settings.theme, false);
        renderProfile();
        renderSettings();

        bindEvents();
        bindExternalEvents();

        switchTab(state.activeTab);

        state.initialized = true;

        return true;
    }

    /* =====================================================
       REFRESH
    ===================================================== */

    function refresh() {
        if (!state.initialized) return init();

        readSettings();
        readProfile();

        renderProfile();
        renderSettings();

        switchTab(state.activeTab);

        return true;
    }

    /* =====================================================
       PUBLIC API
    ===================================================== */

    window.FocuslySettings = {
        init,
        refresh,

        getSettings: () => ({ ...state.settings }),
        getProfile: () => ({ ...state.profile }),

        applyTheme,
        switchTab,
        searchSettings,
        updateStorageInfo
    };

    /* =====================================================
       STARTUP
    ===================================================== */

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init, { once: true });
    } else {
        init();
    }

})(window, document);
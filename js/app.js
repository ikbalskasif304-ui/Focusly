/* =========================================================
   FOCUSLY — MAIN APPLICATION CONTROLLER
   File: js/app.js
   Version: 1.2.0
   ========================================================= */

(function (window, document) {
    "use strict";

    const APP_CONFIG = {
        name: "Focusly",
        version: "1.2.0",
        defaultPage: "dashboard",
        defaultTheme: "light"
    };

    const SELECTORS = {
        sidebar: ".sidebar",
        navigation: "[data-page]",

        mobileMoreButton:
            "#mobile-more-button, .mobile-more-button",

        mobileMoreMenu:
            "#mobile-more-menu, .mobile-more-menu",

        mobileMoreClose:
            "#mobile-more-close, [data-mobile-menu-close]",

        searchOverlay:
            "#global-search-modal, #search-overlay, .search-overlay",

        searchInput:
            "#global-search-input, #search-input, .search-input",

        searchResults:
            "#global-search-results, #search-results, .search-results",

        modal:
            "#global-modal, .global-modal, .modal",

        toastContainer:
            "#toast-container, .toast-container"
    };

    const state = {
        initialized: false,
        currentPage: "dashboard",
        previousPage: null,
        currentTheme: "light",
        sidebarOpen: false,
        searchOpen: false,
        modalOpen: false,
        mobileMenuOpen: false
    };


    /* =====================================================
       1. DOM HELPERS
       ===================================================== */

    function $(selector, parent = document) {
        return parent.querySelector(selector);
    }

    function $$(selector, parent = document) {
        return Array.from(parent.querySelectorAll(selector));
    }

    function createElement(tag, className, text) {
        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;
    }

    function safeFocus(element) {
        if (element instanceof HTMLElement) {
            element.focus();
        }
    }

    function emitEvent(name, detail = {}) {
        document.dispatchEvent(
            new CustomEvent("focusly:" + name, {
                detail
            })
        );
    }


    /* =====================================================
       2. STORAGE
       ===================================================== */

    function getStorage() {
        return window.FocuslyStorage || null;
    }

    function getSavedSettings() {
        const storage = getStorage();

        if (!storage) {
            return {};
        }

        try {
            return storage.getSettings() || {};
        } catch (error) {
            console.warn(
                "[Focusly] Settings read error:",
                error
            );

            return {};
        }
    }

    function saveSetting(key, value) {
        const storage = getStorage();

        if (!storage) {
            return false;
        }

        try {
            storage.updateSettings({
                [key]: value
            });

            return true;
        } catch (error) {
            console.error(
                "[Focusly] Settings save error:",
                error
            );

            return false;
        }
    }

    function initializeStorage() {
        const storage = getStorage();

        if (!storage) {
            console.warn(
                "[Focusly] FocuslyStorage not found."
            );

            return;
        }

        try {
            storage.initialize();
        } catch (error) {
            console.error(
                "[Focusly] Storage initialization failed:",
                error
            );
        }
    }


    /* =====================================================
       3. APPLICATION INITIALIZATION
       ===================================================== */

    function initializeApplication() {
        if (state.initialized) {
            return;
        }

        const initializers = [
            initializeStorage,
            initializeTheme,
            initializeNavigation,
            initializeSidebar,
            initializeMobileNavigation,
            initializeSearch,
            initializeModal,
            initializeKeyboardShortcuts,
            initializeGlobalEvents,
            initializeCurrentPage
        ];

        initializers.forEach(function (initializer) {
            try {
                initializer();
            } catch (error) {
                console.error(
                    "[Focusly] Initialization error:",
                    error
                );
            }
        });

        state.initialized = true;

        document.documentElement.classList.add(
            "app-ready"
        );

        emitEvent("ready", {
            version: APP_CONFIG.version
        });

        window.setTimeout(
            hideApplicationLoader,
            180
        );
    }


    /* =====================================================
       4. PAGE NAVIGATION
       ===================================================== */

    function normalizePageName(pageName) {
        return String(pageName || "")
            .trim()
            .replace(/^#/, "")
            .replace(/^page-/, "")
            .replace(/-page$/, "")
            .toLowerCase();
    }

    function getPageElement(pageName) {
        const page = normalizePageName(pageName);

        if (!page) {
            return null;
        }

        return (
            document.getElementById("page-" + page) ||
            document.getElementById(page + "-page") ||
            $('[data-section="' + page + '"]') ||
            $('[data-page-content="' + page + '"]') ||
            $('.page[data-page="' + page + '"]') ||
            $('.app-page[data-page="' + page + '"]')
        );
    }

    function getAllPageElements() {
        const elements = new Set();

        [
            ".page-section",
            "[data-section]",
            "[data-page-content]",
            ".page[id^='page-']",
            ".app-page"
        ].forEach(function (selector) {
            $$(selector).forEach(function (element) {
                elements.add(element);
            });
        });

        return Array.from(elements);
    }

    function navigateTo(pageName, options = {}) {
        const targetPage = normalizePageName(pageName);

        if (!targetPage) {
            return false;
        }

        const targetElement = getPageElement(targetPage);

        if (!targetElement) {
            console.warn(
                "[Focusly] Page not found:",
                targetPage
            );

            showToast(
                "This page is not available yet.",
                "warning"
            );

            return false;
        }

        const previousPage = state.currentPage;

        if (previousPage !== targetPage) {
            state.previousPage = previousPage;
            state.currentPage = targetPage;
        }

        getAllPageElements().forEach(function (page) {
            const active = page === targetElement;

            page.classList.toggle("active", active);
            page.classList.toggle("is-active", active);
            page.classList.toggle("page-active", active);

            page.hidden = !active;

            page.setAttribute(
                "aria-hidden",
                String(!active)
            );
        });

        updateNavigationState(targetPage);

        setPageTitle(
            getPageTitle(targetPage)
        );

        if (options.updateHistory !== false) {
            const hash = "#" + targetPage;

            if (window.location.hash !== hash) {
                try {
                    if (options.replaceHistory) {
                        window.history.replaceState(
                            { page: targetPage },
                            "",
                            hash
                        );
                    } else {
                        window.history.pushState(
                            { page: targetPage },
                            "",
                            hash
                        );
                    }
                } catch (error) {
                    window.location.hash = targetPage;
                }
            }
        }

        closeSidebar();
        closeMobileMenu();
        closeSearch();

        window.scrollTo({
            top: 0,
            behavior: "auto"
        });

        if (previousPage !== targetPage) {
            emitEvent("page-changed", {
                page: targetPage,
                previousPage
            });
        }

        return true;
    }

    function updateNavigationState(pageName) {
        $$(SELECTORS.navigation).forEach(function (item) {
            const active =
                normalizePageName(item.dataset.page) === pageName;

            item.classList.toggle("active", active);
            item.classList.toggle("is-active", active);

            if (active) {
                item.setAttribute("aria-current", "page");
            } else {
                item.removeAttribute("aria-current");
            }
        });

        $$(".mobile-nav-item").forEach(function (item) {
            item.classList.toggle(
                "active",
                normalizePageName(item.dataset.page) === pageName
            );
        });
    }

    function initializeNavigation() {
        document.addEventListener("click", function (event) {
            const target = event.target;

            if (!(target instanceof Element)) {
                return;
            }

            const item = target.closest(SELECTORS.navigation);

            if (!item) {
                return;
            }

            if (item.matches(SELECTORS.mobileMoreButton)) {
                return;
            }

            const page = item.dataset.page;

            if (!page || !getPageElement(page)) {
                return;
            }

            event.preventDefault();
            navigateTo(page);
        });

        window.addEventListener("popstate", handleHistoryNavigation);
        window.addEventListener("hashchange", handleHistoryNavigation);
    }

    function handleHistoryNavigation() {
        const page = normalizePageName(
            window.location.hash
        );

        navigateTo(
            getPageElement(page)
                ? page
                : APP_CONFIG.defaultPage,
            {
                updateHistory: false
            }
        );
    }

    function initializeCurrentPage() {
        const requested = normalizePageName(
            window.location.hash
        );

        const initialPage = getPageElement(requested)
            ? requested
            : APP_CONFIG.defaultPage;

        state.currentPage = null;

        navigateTo(initialPage, {
            updateHistory: true,
            replaceHistory: true
        });
    }

    function hideApplicationLoader() {
        const loader = document.getElementById("app-loader");

        if (!loader) {
            return;
        }

        loader.classList.add("hidden");
        loader.setAttribute("aria-hidden", "true");

        window.setTimeout(function () {
            loader.remove();
        }, 500);
    }


    /* =====================================================
       5. SIDEBAR
       ===================================================== */

    function initializeSidebar() {
        const sidebar = $(SELECTORS.sidebar);

        if (!sidebar) {
            return;
        }

        let overlay = $(".sidebar-overlay");

        if (!overlay) {
            overlay = createElement(
                "div",
                "sidebar-overlay"
            );

            overlay.setAttribute("aria-hidden", "true");
            document.body.appendChild(overlay);
        }

        overlay.addEventListener("click", closeSidebar);

        $$(
            "[data-sidebar-toggle], #sidebar-toggle, " +
            "#menu-toggle, .sidebar-toggle, .menu-toggle"
        ).forEach(function (button) {
            button.addEventListener("click", toggleSidebar);
        });

        $$(
            "[data-sidebar-close], #sidebar-close, .sidebar-close"
        ).forEach(function (button) {
            button.addEventListener("click", closeSidebar);
        });
    }

    function openSidebar() {
        const sidebar = $(SELECTORS.sidebar);
        const overlay = $(".sidebar-overlay");

        if (!sidebar) {
            return;
        }

        sidebar.classList.add(
            "open",
            "active",
            "sidebar-open"
        );

        if (overlay) {
            overlay.classList.add("active");
        }

        document.body.classList.add("sidebar-is-open");

        state.sidebarOpen = true;

        emitEvent("sidebar-opened");
    }

    function closeSidebar() {
        const sidebar = $(SELECTORS.sidebar);
        const overlay = $(".sidebar-overlay");

        if (sidebar) {
            sidebar.classList.remove(
                "open",
                "active",
                "sidebar-open"
            );
        }

        if (overlay) {
            overlay.classList.remove("active");
        }

        document.body.classList.remove("sidebar-is-open");

        state.sidebarOpen = false;

        emitEvent("sidebar-closed");
    }

    function toggleSidebar() {
        state.sidebarOpen
            ? closeSidebar()
            : openSidebar();
    }


    /* =====================================================
       6. MOBILE MORE MENU
       ===================================================== */

    function createMobileMoreMenu() {
        let menu = $(SELECTORS.mobileMoreMenu);

        if (menu) {
            return menu;
        }

        menu = createElement(
            "div",
            "mobile-more-menu hidden"
        );

        menu.id = "mobile-more-menu";
        menu.setAttribute("aria-label", "More navigation");
        menu.setAttribute("aria-hidden", "true");

        $$(".sidebar [data-page]").forEach(function (item) {
            const page = item.dataset.page;

            if (!page) {
                return;
            }

            const button = createElement(
                "button",
                "mobile-more-menu-item",
                item.textContent.trim() || page
            );

            button.type = "button";
            button.dataset.page = page;

            menu.appendChild(button);
        });

        document.body.appendChild(menu);

        return menu;
    }

    function initializeMobileNavigation() {
        const button = $(SELECTORS.mobileMoreButton);

        if (button) {
            button.addEventListener("click", function (event) {
                event.preventDefault();
                event.stopPropagation();

                toggleMobileMenu();
            });

            button.setAttribute("aria-expanded", "false");
        }

        const menu = createMobileMoreMenu();

        const closeButton = $(
            SELECTORS.mobileMoreClose,
            menu
        );

        if (closeButton) {
            closeButton.addEventListener("click", function (event) {
                event.preventDefault();
                closeMobileMenu();
            });
        }

        document.addEventListener("click", function (event) {
            if (!state.mobileMenuOpen) {
                return;
            }

            if (!(event.target instanceof Element)) {
                return;
            }

            if (
                !event.target.closest(SELECTORS.mobileMoreMenu) &&
                !event.target.closest(SELECTORS.mobileMoreButton)
            ) {
                closeMobileMenu();
            }
        });
    }

    function openMobileMenu() {
        const menu = createMobileMoreMenu();

        closeSidebar();

        menu.classList.remove("hidden");
        menu.classList.add("active");
        menu.setAttribute("aria-hidden", "false");

        const button = $(SELECTORS.mobileMoreButton);

        if (button) {
            button.setAttribute("aria-expanded", "true");
        }

        document.body.classList.add("mobile-menu-open");

        state.mobileMenuOpen = true;

        emitEvent("mobile-menu-opened");
    }

    function closeMobileMenu() {
        const menu = $(SELECTORS.mobileMoreMenu);

        if (menu) {
            menu.classList.remove("active");
            menu.classList.add("hidden");
            menu.setAttribute("aria-hidden", "true");
        }

        const button = $(SELECTORS.mobileMoreButton);

        if (button) {
            button.setAttribute("aria-expanded", "false");
        }

        document.body.classList.remove("mobile-menu-open");

        state.mobileMenuOpen = false;

        emitEvent("mobile-menu-closed");
    }

    function toggleMobileMenu() {
        state.mobileMenuOpen
            ? closeMobileMenu()
            : openMobileMenu();
    }


    /* =====================================================
       7. THEME MANAGEMENT — SYNCHRONIZED
       ===================================================== */

    function getThemeControls() {
        return $$(
            "#theme-toggle, " +
            ".theme-toggle, " +
            "#settings-theme, " +
            "[data-theme-toggle], " +
            "[data-theme-option]"
        );
    }

    function updateThemeControls(theme) {
        const isDark = theme === "dark";

        getThemeControls().forEach(function (control) {
            if (control.dataset.themeOption) {
                const active =
                    control.dataset.themeOption === theme;

                control.classList.toggle("active", active);

                control.setAttribute(
                    "aria-pressed",
                    String(active)
                );
            }

            if (
                control instanceof HTMLInputElement &&
                control.type === "checkbox"
            ) {
                control.checked = isDark;
            }

            if (
                control instanceof HTMLButtonElement ||
                control.getAttribute("role") === "switch"
            ) {
                control.setAttribute(
                    "aria-checked",
                    String(isDark)
                );

                control.setAttribute(
                    "aria-pressed",
                    String(isDark)
                );

                control.classList.toggle("active", isDark);
            }

            control.dataset.currentTheme = theme;
        });
    }

    function initializeTheme() {
        const settings = getSavedSettings();

        const savedTheme =
            settings.theme ||
            document.documentElement.dataset.theme ||
            APP_CONFIG.defaultTheme;

        applyTheme(savedTheme, false);

        getThemeControls().forEach(function (control) {
            if (control.dataset.themeOption) {
                control.addEventListener("click", function () {
                    setTheme(control.dataset.themeOption);
                });

                return;
            }

            if (
                control instanceof HTMLInputElement &&
                control.type === "checkbox"
            ) {
                control.addEventListener("change", function () {
                    setTheme(
                        control.checked ? "dark" : "light"
                    );
                });

                return;
            }

            control.addEventListener("click", function (event) {
                event.preventDefault();
                toggleTheme();
            });
        });
    }

    function applyTheme(theme, shouldSave = true) {
        const selectedTheme =
            ["light", "dark"].includes(theme)
                ? theme
                : APP_CONFIG.defaultTheme;

        state.currentTheme = selectedTheme;

        document.documentElement.dataset.theme = selectedTheme;
        document.body.dataset.theme = selectedTheme;

        document.documentElement.classList.toggle(
            "dark-theme",
            selectedTheme === "dark"
        );

        document.body.classList.toggle(
            "dark-theme",
            selectedTheme === "dark"
        );

        const themeColor = $(
            'meta[name="theme-color"]'
        );

        if (themeColor) {
            themeColor.content =
                selectedTheme === "dark"
                    ? "#111827"
                    : "#ffffff";
        }

        updateThemeControls(selectedTheme);

        if (shouldSave) {
            saveSetting("theme", selectedTheme);
        }

        emitEvent("theme-changed", {
            theme: selectedTheme
        });
    }

    function setTheme(theme) {
        applyTheme(theme, true);
    }

    function toggleTheme() {
        setTheme(
            state.currentTheme === "dark"
                ? "light"
                : "dark"
        );
    }


    /* =====================================================
       8. GLOBAL SEARCH
       ===================================================== */

    function initializeSearch() {
        $$(
            "[data-search-open], #global-search-button, #search-button, .search-trigger"
        ).forEach(function (button) {
            button.addEventListener("click", openSearch);
        });

        $$(
            "[data-search-close], #close-search-modal, #search-modal-backdrop"
        ).forEach(function (button) {
            button.addEventListener("click", closeSearch);
        });

        const overlay = $(SELECTORS.searchOverlay);
        const input = $(SELECTORS.searchInput);

        if (overlay) {
            overlay.addEventListener("click", function (event) {
                if (
                    event.target === overlay ||
                    (
                        event.target instanceof Element &&
                        event.target.closest("#search-modal-backdrop")
                    )
                ) {
                    closeSearch();
                }
            });
        }

        if (input) {
            input.addEventListener("input", function () {
                performSearch(input.value);
            });

            input.addEventListener("keydown", function (event) {
                if (event.key === "Enter") {
                    handleSearchEnter(input.value);
                }
            });
        }
    }

    function openSearch() {
        const overlay = $(SELECTORS.searchOverlay);

        if (!overlay) {
            return;
        }

        overlay.classList.remove("hidden");
        overlay.classList.add("active", "open");
        overlay.setAttribute("aria-hidden", "false");

        document.body.classList.add("search-is-open");

        state.searchOpen = true;

        safeFocus($(SELECTORS.searchInput));

        emitEvent("search-opened");
    }

    function closeSearch() {
        const overlay = $(SELECTORS.searchOverlay);

        if (overlay) {
            overlay.classList.remove("active", "open");
            overlay.classList.add("hidden");
            overlay.setAttribute("aria-hidden", "true");
        }

        document.body.classList.remove("search-is-open");

        state.searchOpen = false;

        emitEvent("search-closed");
    }

    function getSearchRecords() {
        const storage = getStorage();

        if (!storage || typeof storage.getDatabase !== "function") {
            return [];
        }

        let database;

        try {
            database = storage.getDatabase() || {};
        } catch (error) {
            console.warn(
                "[Focusly] Search data could not be loaded:",
                error
            );

            return [];
        }

        const collections = [
            {
                key: "subjects",
                page: "subjects",
                title: ["name", "title"],
                detail: ["description"]
            },
            {
                key: "chapters",
                page: "subjects",
                title: ["title", "name"],
                detail: ["description"]
            },
            {
                key: "notes",
                page: "notes",
                title: ["title", "name"],
                detail: ["content", "subjectName"]
            },
            {
                key: "tasks",
                page: "tasks",
                title: ["title", "name"],
                detail: ["description", "subjectName"]
            },
            {
                key: "calendarEvents",
                page: "calendar",
                title: ["title", "name"],
                detail: ["description"]
            },
            {
                key: "exams",
                page: "exams",
                title: ["title", "name"],
                detail: ["description", "subjectName"]
            },
            {
                key: "revision",
                page: "revision",
                title: ["title", "name", "topic"],
                detail: ["description", "content"]
            },
            {
                key: "flashcards",
                page: "flashcards",
                title: ["front", "question", "title"],
                detail: ["back", "answer"]
            },
            {
                key: "habits",
                page: "habits",
                title: ["title", "name"],
                detail: ["description"]
            },
            {
                key: "journal",
                page: "journal",
                title: ["title", "name"],
                detail: ["content", "entry"]
            },
            {
                key: "achievements",
                page: "achievements",
                title: ["title", "name"],
                detail: ["description"]
            },
            {
                key: "library",
                page: "library",
                title: ["title", "name", "fileName"],
                detail: ["description"]
            },
            {
                key: "goals",
                page: "dashboard",
                title: ["title", "name"],
                detail: ["description"]
            },
            {
                key: "studySchedule",
                page: "study-schedule",
                title: ["title", "name", "subject"],
                detail: ["description"]
            },
            {
                key: "distractions",
                page: "distractions",
                title: ["title", "name"],
                detail: ["description"]
            }
        ];

        const results = [];

        collections.forEach(function (collection) {
            const records = database[collection.key];

            if (!Array.isArray(records)) {
                return;
            }

            records.forEach(function (record) {
                if (!record || typeof record !== "object") {
                    return;
                }

                const title = collection.title
                    .map(function (field) {
                        return record[field];
                    })
                    .find(function (value) {
                        return typeof value === "string" && value.trim();
                    });

                if (!title) {
                    return;
                }

                const details = collection.detail
                    .map(function (field) {
                        return record[field];
                    })
                    .filter(function (value) {
                        return typeof value === "string" && value.trim();
                    })
                    .join(" ");

                results.push({
                    title: title.trim(),

                    description: details
                        .replace(/<[^>]*>/g, " ")
                        .replace(/\s+/g, " ")
                        .trim(),

                    page: collection.page,

                    searchText: (
                        title + " " + details + " " + collection.page
                    ).toLowerCase()
                });
            });
        });

        return results;
    }

    function getSearchPageItems() {
        const pages = new Map();

        const navigationItems = $$(
            ".sidebar .nav-link[data-page], " +
            ".mobile-bottom-nav [data-page], " +
            "#mobile-more-menu [data-page], " +
            ".mobile-more-menu [data-page]"
        );

        navigationItems.forEach(function (item) {
            const page = normalizePageName(item.dataset.page);

            if (!page || pages.has(page) || !getPageElement(page)) {
                return;
            }

            const label = (
                item.querySelector("span")?.textContent ||
                item.textContent ||
                page
            ).replace(/\s+/g, " ").trim();

            if (label) {
                pages.set(page, {
                    title: label,
                    description: "Open page",
                    page,
                    searchText: (label + " " + page).toLowerCase()
                });
            }
        });

        return Array.from(pages.values());
    }

    function performSearch(query) {
        const normalized = String(query || "")
            .trim()
            .toLowerCase();

        const container = $(SELECTORS.searchResults);

        if (!container) {
            return [];
        }

        container.innerHTML = "";

        if (!normalized) {
            container.appendChild(
                createElement(
                    "p",
                    "search-hint",
                    "Search subjects, notes, tasks and more."
                )
            );

            return [];
        }

        const allItems = [
            ...getSearchPageItems(),
            ...getSearchRecords()
        ];

        const results = allItems
            .filter(function (item) {
                return item.searchText.includes(normalized);
            })
            .sort(function (first, second) {
                return (
                    Number(second.title.toLowerCase() === normalized) -
                    Number(first.title.toLowerCase() === normalized)
                );
            })
            .slice(0, 12);

        results.forEach(function (item) {
            const result = createElement(
                "button",
                "search-result-item"
            );

            result.type = "button";

            result.appendChild(
                createElement(
                    "span",
                    "search-result-title",
                    item.title
                )
            );

            result.appendChild(
                createElement(
                    "small",
                    "search-result-meta",
                    item.description || item.page
                )
            );

            result.addEventListener("click", function () {
                navigateTo(item.page);
                closeSearch();
            });

            container.appendChild(result);
        });

        if (!results.length) {
            container.appendChild(
                createElement(
                    "p",
                    "search-empty",
                    "No results found."
                )
            );
        }

        return results;
    }

    function handleSearchEnter(query) {
        const results = performSearch(query);

        if (!results.length) {
            return;
        }

        const firstResult = $(
            ".search-result-item",
            $(SELECTORS.searchResults)
        );

        if (firstResult instanceof HTMLButtonElement) {
            firstResult.click();
        }
    }


    /* =====================================================
       9. MODALS
       ===================================================== */

    function initializeModal() {
        $$("[data-modal-open]").forEach(function (button) {
            button.addEventListener("click", function () {
                openModal(button.dataset.modalOpen);
            });
        });

        $$("[data-modal-close]").forEach(function (button) {
            button.addEventListener("click", closeModal);
        });

        $$(SELECTORS.modal).forEach(function (modal) {
            modal.addEventListener("click", function (event) {
                if (event.target === modal) {
                    closeModal();
                }
            });
        });
    }

    function openModal(modalId) {
        const safeId = modalId
            ? String(modalId).replace(/[^a-zA-Z0-9_-]/g, "")
            : null;

        const modal = safeId
            ? document.getElementById(safeId)
            : $(SELECTORS.modal);

        if (!modal) {
            return false;
        }

        modal.classList.remove("hidden");
        modal.classList.add("active", "open");
        modal.setAttribute("aria-hidden", "false");

        document.body.classList.add("modal-is-open");

        state.modalOpen = true;

        emitEvent("modal-opened", {
            modalId: modal.id || null
        });

        return true;
    }

    function closeModal() {
        $$(
            ".modal.active, .modal.open, " +
            ".global-modal.active, .global-modal.open, " +
            "#global-modal.active, #global-modal.open"
        ).forEach(function (modal) {
            modal.classList.remove("active", "open");
            modal.classList.add("hidden");
            modal.setAttribute("aria-hidden", "true");
        });

        document.body.classList.remove("modal-is-open");

        state.modalOpen = false;

        emitEvent("modal-closed");
    }


    /* =====================================================
       10. TOAST NOTIFICATIONS
       ===================================================== */

    function getToastContainer() {
        let container = $(SELECTORS.toastContainer);

        if (!container) {
            container = createElement(
                "div",
                "toast-container"
            );

            container.id = "toast-container";
            container.setAttribute("aria-live", "polite");
            container.setAttribute("aria-atomic", "true");

            document.body.appendChild(container);
        }

        return container;
    }

    function showToast(
        message,
        type = "success",
        duration = 3000
    ) {
        const allowed = [
            "success",
            "error",
            "warning",
            "info"
        ];

        const toastType = allowed.includes(type)
            ? type
            : "info";

        const toast = createElement(
            "div",
            "toast toast-" + toastType
        );

        toast.setAttribute("role", "status");

        const content = createElement(
            "span",
            "toast-message",
            String(message)
        );

        const closeButton = createElement(
            "button",
            "toast-close",
            "×"
        );

        closeButton.type = "button";

        closeButton.setAttribute(
            "aria-label",
            "Dismiss notification"
        );

        closeButton.addEventListener("click", function () {
            removeToast(toast);
        });

        toast.appendChild(content);
        toast.appendChild(closeButton);

        getToastContainer().appendChild(toast);

        requestAnimationFrame(function () {
            toast.classList.add("show");
        });

        const timer = window.setTimeout(
            function () {
                removeToast(toast);
            },
            Math.max(1000, Number(duration) || 3000)
        );

        toast.dataset.timeout = String(timer);

        return toast;
    }

    function removeToast(toast) {
        if (!(toast instanceof HTMLElement)) {
            return;
        }

        const timer = Number(toast.dataset.timeout);

        if (timer) {
            clearTimeout(timer);
        }

        toast.classList.remove("show");

        window.setTimeout(function () {
            toast.remove();
        }, 250);
    }


    /* =====================================================
       11. CONFIRMATION DIALOG
       ===================================================== */

    function confirmAction(options = {}) {
        return new Promise(function (resolve) {
            const overlay = createElement(
                "div",
                "confirmation-overlay"
            );

            const dialog = createElement(
                "div",
                "confirmation-dialog"
            );

            const title = createElement(
                "h3",
                "confirmation-title",
                options.title || "Are you sure?"
            );

            const message = createElement(
                "p",
                "confirmation-message",
                options.message || "Do you want to continue?"
            );

            const actions = createElement(
                "div",
                "confirmation-actions"
            );

            const cancel = createElement(
                "button",
                "btn btn-secondary",
                options.cancelText || "Cancel"
            );

            const confirm = createElement(
                "button",
                "btn btn-primary",
                options.confirmText || "Confirm"
            );

            cancel.type = "button";
            confirm.type = "button";

            actions.appendChild(cancel);
            actions.appendChild(confirm);

            dialog.appendChild(title);
            dialog.appendChild(message);
            dialog.appendChild(actions);

            overlay.appendChild(dialog);

            document.body.appendChild(overlay);

            let finished = false;

            function finish(result) {
                if (finished) {
                    return;
                }

                finished = true;

                overlay.remove();

                document.removeEventListener(
                    "keydown",
                    onKeyDown
                );

                resolve(result);
            }

            function onKeyDown(event) {
                if (event.key === "Escape") {
                    finish(false);
                }
            }

            cancel.addEventListener("click", function () {
                finish(false);
            });

            confirm.addEventListener("click", function () {
                finish(true);
            });

            overlay.addEventListener("click", function (event) {
                if (event.target === overlay) {
                    finish(false);
                }
            });

            document.addEventListener("keydown", onKeyDown);

            safeFocus(confirm);
        });
    }


    /* =====================================================
       12. KEYBOARD SHORTCUTS
       ===================================================== */

    function initializeKeyboardShortcuts() {
        document.addEventListener("keydown", function (event) {
            const target = event.target;

            const isTyping =
                target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement ||
                target?.isContentEditable;

            if (event.key === "Escape") {
                closeSearch();
                closeModal();
                closeSidebar();
                closeMobileMenu();

                return;
            }

            if (
                (event.ctrlKey || event.metaKey) &&
                event.key.toLowerCase() === "k"
            ) {
                event.preventDefault();
                openSearch();

                return;
            }

            if (
                (event.ctrlKey || event.metaKey) &&
                event.shiftKey &&
                event.key.toLowerCase() === "d"
            ) {
                event.preventDefault();
                toggleTheme();

                return;
            }

            if (isTyping) {
                return;
            }

            const shortcuts = {
                "1": "dashboard",
                "2": "subjects",
                "3": "timer",
                "4": "tasks"
            };

            if (shortcuts[event.key]) {
                navigateTo(shortcuts[event.key]);
            }
        });
    }


    /* =====================================================
       13. GLOBAL EVENTS
       ===================================================== */

    function initializeGlobalEvents() {
        window.addEventListener("online", function () {
            showToast("You are back online.", "success");
        });

        window.addEventListener("offline", function () {
            showToast("You are currently offline.", "warning");
        });

        window.addEventListener("storage", function (event) {
            if (event.key === "focusly_database") {
                emitEvent("external-storage-change", {
                    key: event.key
                });

                const settings = getSavedSettings();

                if (
                    settings.theme &&
                    settings.theme !== state.currentTheme
                ) {
                    applyTheme(settings.theme, false);
                }
            }
        });

        document.addEventListener("click", function (event) {
            if (!(event.target instanceof Element)) {
                return;
            }

            const button = event.target.closest("[data-action]");

            if (!button) {
                return;
            }

            handleGlobalAction(
                button.dataset.action,
                button
            );
        });

        /*
         * FocuslyStorage dispatches storage-updated
         * on window, so this listener must also use window.
         */
        window.addEventListener(
            "focusly:storage-updated",
            function (event) {
                emitEvent("data-updated", {
                    ...(event.detail || {})
                });
            }
        );
    }

    function handleGlobalAction(action, element) {
        switch (action) {
            case "go-dashboard":
                navigateTo("dashboard");
                break;

            case "go-subjects":
                navigateTo("subjects");
                break;

            case "go-timer":
                navigateTo("timer");
                break;

            case "go-tasks":
                navigateTo("tasks");
                break;

            case "open-search":
                openSearch();
                break;

            case "toggle-theme":
                toggleTheme();
                break;

            case "toggle-sidebar":
                toggleSidebar();
                break;

            case "close-modal":
                closeModal();
                break;

            default:
                emitEvent("action-requested", {
                    action,
                    element
                });
        }
    }


    /* =====================================================
       14. PAGE TITLE
       ===================================================== */

    function getPageTitle(pageName) {
        const page = normalizePageName(pageName);

        const navigationItem = $$(
            ".sidebar .nav-link[data-page], " +
            ".mobile-bottom-nav [data-page], " +
            "#mobile-more-menu [data-page], " +
            ".mobile-more-menu [data-page]"
        ).find(function (item) {
            return normalizePageName(item.dataset.page) === page;
        });

        const label = (
            navigationItem?.querySelector("span")?.textContent ||
            navigationItem?.textContent ||
            ""
        ).replace(/\s+/g, " ").trim();

        if (label) {
            return label;
        }

        const heading = getPageElement(page)?.querySelector("h1, h2, h3");

        return (
            heading?.textContent.replace(/\s+/g, " ").trim() ||
            page.replace(/-/g, " ").replace(/\b\w/g, function (letter) {
                return letter.toUpperCase();
            })
        );
    }

    function setPageTitle(title) {
        if (!title) {
            return;
        }

        const cleanTitle = String(title).trim();

        document.title = cleanTitle + " | " + APP_CONFIG.name;

        const element = $(
            "#header-page-title, #current-page-title, .current-page-title"
        );

        if (element) {
            element.textContent = cleanTitle;
        }
    }


    /* =====================================================
       15. VISIBILITY EVENTS
       ===================================================== */

    document.addEventListener("visibilitychange", function () {
        emitEvent(
            document.hidden
                ? "app-hidden"
                : "app-visible"
        );
    });


    /* =====================================================
       16. PUBLIC API
       ===================================================== */

    const FocuslyApp = {
        version: APP_CONFIG.version,

        initialize: initializeApplication,

        navigateTo,

        getCurrentPage: function () {
            return state.currentPage;
        },

        getPreviousPage: function () {
            return state.previousPage;
        },

        openSidebar,
        closeSidebar,
        toggleSidebar,

        openMobileMenu,
        closeMobileMenu,

        setTheme,
        toggleTheme,

        openSearch,
        closeSearch,
        performSearch,

        openModal,
        closeModal,

        showToast,
        confirmAction,

        setPageTitle,

        getState: function () {
            return { ...state };
        },

        emitEvent
    };

    window.FocuslyApp = FocuslyApp;


    /* =====================================================
       17. START APPLICATION
       ===================================================== */

    const loaderFallbackTimer = window.setTimeout(
        hideApplicationLoader,
        7000
    );

    window.addEventListener(
        "load",
        function () {
            window.clearTimeout(loaderFallbackTimer);

            window.setTimeout(
                hideApplicationLoader,
                250
            );
        },
        {
            once: true
        }
    );

    if (document.readyState === "loading") {
        document.addEventListener(
            "DOMContentLoaded",
            initializeApplication,
            {
                once: true
            }
        );
    } else {
        initializeApplication();
    }

})(window, document);
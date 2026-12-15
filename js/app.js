/* =========================================================
   FOCUSLY — MAIN APPLICATION CONTROLLER
   File: js/app.js

   Responsibilities:
   - Application initialization
   - Page navigation
   - Sidebar controls
   - Mobile navigation
   - Theme management
   - Global search
   - Modal management
   - Toast notifications
   - Keyboard shortcuts
   - Application events

   Storage: LocalStorage through FocuslyStorage
   ========================================================= */

(function (window, document) {
    "use strict";

    /* =====================================================
       1. APPLICATION CONFIGURATION
       ===================================================== */

    const APP_CONFIG = {
        name: "Focusly",
        version: "1.0.0",
        defaultPage: "dashboard",
        defaultTheme: "light",
        transitionDuration: 180
    };

    const SELECTORS = {
        sidebar: ".sidebar",
        mainContent: ".main-content",
        pageContainer: ".page-container",
        pageHeader: ".page-header",
        navigation: "[data-page]",

        mobileMoreButton:
            "#mobile-more-button, .mobile-more-button",

        mobileMoreMenu:
            "#mobile-more-menu, .mobile-more-menu",

        mobileMoreClose:
            "#mobile-more-close, [data-mobile-menu-close]",

        bottomNavigation: ".mobile-bottom-nav",

        searchOverlay:
            "#global-search-modal, #search-overlay, .search-overlay",

        searchInput:
            "#global-search-input, #search-input, .search-input",

        modal:
            "#global-modal, .global-modal, .modal",

        toastContainer:
            "#toast-container, .toast-container"
    };

    const state = {
        initialized: false,
        currentPage: APP_CONFIG.defaultPage,
        previousPage: null,
        currentTheme: APP_CONFIG.defaultTheme,
        sidebarOpen: false,
        searchOpen: false,
        modalOpen: false,
        mobileMenuOpen: false
    };


    /* =====================================================
       2. DOM HELPERS
       ===================================================== */

    function $(selector, parent = document) {
        return parent.querySelector(selector);
    }

    function $$(selector, parent = document) {
        return Array.from(
            parent.querySelectorAll(selector)
        );
    }

    function elementExists(element) {
        return element instanceof HTMLElement;
    }

    function safeFocus(element) {
        if (elementExists(element)) {
            element.focus();
        }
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

    function emitEvent(name, detail = {}) {
        document.dispatchEvent(
            new CustomEvent("focusly:" + name, {
                detail
            })
        );
    }


    /* =====================================================
       3. STORAGE CONNECTION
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
                "[Focusly] Could not read settings:",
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
                "[Focusly] Settings save failed:",
                error
            );

            return false;
        }
    }


    /* =====================================================
       4. APPLICATION INITIALIZATION
       ===================================================== */

    function initializeApplication() {
        if (state.initialized) {
            return;
        }

        console.info(
            "[Focusly] Initializing application..."
        );

        const initializers = [
            ["storage", initializeStorage],
            ["theme", initializeTheme],
            ["navigation", initializeNavigation],
            ["sidebar", initializeSidebar],
            ["mobile navigation", initializeMobileNavigation],
            ["search", initializeSearch],
            ["modal", initializeModal],
            ["keyboard shortcuts", initializeKeyboardShortcuts],
            ["global events", initializeGlobalEvents],
            ["current page", initializeCurrentPage]
        ];

        initializers.forEach(function ([label, initializer]) {
            try {
                initializer();
            } catch (error) {
                console.error(
                    "[Focusly] Could not initialize " + label + ":",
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

        console.info(
            "[Focusly] Application initialized."
        );
    }

    function initializeStorage() {
        const storage = getStorage();

        if (!storage) {
            console.warn(
                "[Focusly] FocuslyStorage was not found. " +
                "Check the script loading order."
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

            showToast(
                "Storage could not be initialized.",
                "error"
            );
        }
    }


    /* =====================================================
       5. PAGE NAVIGATION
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
        const normalized = normalizePageName(pageName);

        if (!normalized) {
            return null;
        }

        return (
            document.getElementById("page-" + normalized) ||
            document.getElementById(normalized + "-page") ||
            $('[data-section="' + normalized + '"]') ||
            $('[data-page-content="' + normalized + '"]') ||
            $('.page[data-page="' + normalized + '"]') ||
            $('.app-page[data-page="' + normalized + '"]')
        );
    }

    function getAllPageElements() {
        const elements = new Set();

        $$(".page-section").forEach(function (element) {
            elements.add(element);
        });

        $$("[data-section]").forEach(function (element) {
            elements.add(element);
        });

        $$("[data-page-content]").forEach(function (element) {
            elements.add(element);
        });

        $$(".page[id^='page-'], .app-page").forEach(function (element) {
            elements.add(element);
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
        const pageChanged = previousPage !== targetPage;

        if (pageChanged) {
            state.previousPage = previousPage;
            state.currentPage = targetPage;
        }

        getAllPageElements().forEach(function (page) {
            const isTarget = page === targetElement;

            page.classList.toggle("active", isTarget);
            page.classList.toggle("is-active", isTarget);
            page.classList.toggle("page-active", isTarget);

            page.hidden = !isTarget;

            page.setAttribute(
                "aria-hidden",
                String(!isTarget)
            );
        });

        updateNavigationState(targetPage);

        if (options.updateHistory !== false) {
            const nextHash = "#" + targetPage;

            if (window.location.hash !== nextHash) {
                try {
                    if (options.replaceHistory) {
                        window.history.replaceState(
                            { page: targetPage },
                            "",
                            nextHash
                        );
                    } else {
                        window.history.pushState(
                            { page: targetPage },
                            "",
                            nextHash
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

        if (pageChanged) {
            emitEvent("page-changed", {
                page: targetPage,
                previousPage
            });
        }

        return true;
    }

    function updateNavigationState(pageName) {
        $$(SELECTORS.navigation).forEach(function (item) {
            const itemPage = normalizePageName(
                item.dataset.page
            );

            const isActive = itemPage === pageName;

            item.classList.toggle("active", isActive);
            item.classList.toggle("is-active", isActive);

            if (isActive) {
                item.setAttribute(
                    "aria-current",
                    "page"
                );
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
        document.addEventListener(
            "click",
            function (event) {
                const target = event.target;

                if (!(target instanceof Element)) {
                    return;
                }

                const navigationItem = target.closest(
                    SELECTORS.navigation
                );

                if (!navigationItem) {
                    return;
                }

                // Ignore the More Menu toggle button.
                if (
                    navigationItem.matches(
                        SELECTORS.mobileMoreButton
                    )
                ) {
                    return;
                }

                const pageName = navigationItem.dataset.page;

                if (!pageName || !getPageElement(pageName)) {
                    return;
                }

                event.preventDefault();

                navigateTo(pageName);
            }
        );

        window.addEventListener(
            "popstate",
            function () {
                const pageFromUrl = normalizePageName(
                    window.location.hash
                );

                navigateTo(
                    getPageElement(pageFromUrl)
                        ? pageFromUrl
                        : APP_CONFIG.defaultPage,
                    {
                        updateHistory: false
                    }
                );
            }
        );

        window.addEventListener(
            "hashchange",
            function () {
                const pageFromUrl = normalizePageName(
                    window.location.hash
                );

                if (
                    pageFromUrl &&
                    getPageElement(pageFromUrl)
                ) {
                    navigateTo(pageFromUrl, {
                        updateHistory: false
                    });
                }
            }
        );
    }

    function initializeCurrentPage() {
        const requestedPage = normalizePageName(
            window.location.hash
        );

        const initialPage = getPageElement(requestedPage)
            ? requestedPage
            : APP_CONFIG.defaultPage;

        state.currentPage = null;

        navigateTo(initialPage, {
            updateHistory: true,
            replaceHistory: true
        });
    }

    function hideApplicationLoader() {
        const loader = document.getElementById(
            "app-loader"
        );

        if (!loader) {
            return;
        }

        loader.classList.add("hidden");

        loader.setAttribute(
            "aria-hidden",
            "true"
        );

        window.setTimeout(function () {
            if (loader.parentNode) {
                loader.remove();
            }
        }, 500);
    }


    /* =====================================================
       6. SIDEBAR MANAGEMENT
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

            overlay.setAttribute(
                "aria-hidden",
                "true"
            );

            document.body.appendChild(overlay);
        }

        overlay.addEventListener(
            "click",
            closeSidebar
        );

        // Supports the actual HTML menu toggle ID.
        $$(
            "[data-sidebar-toggle], " +
            "#sidebar-toggle, " +
            "#menu-toggle, " +
            ".sidebar-toggle, " +
            ".menu-toggle"
        ).forEach(function (button) {
            button.addEventListener(
                "click",
                toggleSidebar
            );
        });

        // Supports the actual HTML close button ID.
        $$(
            "[data-sidebar-close], " +
            "#sidebar-close, " +
            ".sidebar-close"
        ).forEach(function (button) {
            button.addEventListener(
                "click",
                closeSidebar
            );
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

        document.body.classList.add(
            "sidebar-is-open"
        );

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

        document.body.classList.remove(
            "sidebar-is-open"
        );

        state.sidebarOpen = false;

        emitEvent("sidebar-closed");
    }

    function toggleSidebar() {
        if (state.sidebarOpen) {
            closeSidebar();
        } else {
            openSidebar();
        }
    }


    /* =====================================================
       7. MOBILE NAVIGATION
       ===================================================== */

    function initializeMobileNavigation() {
        const moreButton = $(
            SELECTORS.mobileMoreButton
        );

        if (moreButton) {
            moreButton.addEventListener(
                "click",
                function (event) {
                    event.preventDefault();
                    event.stopPropagation();

                    toggleMobileMenu();
                }
            );

            moreButton.setAttribute(
                "aria-expanded",
                "false"
            );
        }

        const menu = createMobileMoreMenu();

        const closeButton = $(
            SELECTORS.mobileMoreClose,
            menu
        );

        if (closeButton) {
            closeButton.addEventListener(
                "click",
                function (event) {
                    event.preventDefault();
                    closeMobileMenu();
                }
            );
        }

        // Close when clicking outside the menu.
        document.addEventListener(
            "click",
            function (event) {
                if (!state.mobileMenuOpen) {
                    return;
                }

                const target = event.target;

                if (!(target instanceof Element)) {
                    return;
                }

                const clickedMenu = target.closest(
                    SELECTORS.mobileMoreMenu
                );

                const clickedButton = target.closest(
                    SELECTORS.mobileMoreButton
                );

                if (!clickedMenu && !clickedButton) {
                    closeMobileMenu();
                }
            }
        );

        // The document-level navigation handler handles
        // all bottom navigation data-page buttons.
    }

    function createMobileMoreMenu() {
        let menu = $(
            SELECTORS.mobileMoreMenu
        );

        if (menu) {
            return menu;
        }

        menu = createElement(
            "div",
            "mobile-more-menu hidden"
        );

        menu.id = "mobile-more-menu";

        menu.setAttribute(
            "aria-label",
            "More navigation"
        );

        menu.setAttribute(
            "aria-hidden",
            "true"
        );

        const navigationItems = $$(
            ".sidebar [data-page]"
        );

        navigationItems.forEach(function (item) {
            const page = item.dataset.page;

            if (!page) {
                return;
            }

            const link = createElement(
                "button",
                "mobile-more-menu-item"
            );

            link.type = "button";
            link.dataset.page = page;

            const label =
                item.textContent.trim() || page;

            link.textContent = label;

            menu.appendChild(link);
        });

        document.body.appendChild(menu);

        return menu;
    }

    function openMobileMenu() {
        const menu = createMobileMoreMenu();

        closeSidebar();

        // Remove hidden so the menu can actually appear.
        menu.classList.remove("hidden");

        menu.classList.add("active");

        menu.setAttribute(
            "aria-hidden",
            "false"
        );

        const moreButton = $(
            SELECTORS.mobileMoreButton
        );

        if (moreButton) {
            moreButton.setAttribute(
                "aria-expanded",
                "true"
            );
        }

        document.body.classList.add(
            "mobile-menu-open"
        );

        state.mobileMenuOpen = true;

        emitEvent("mobile-menu-opened");
    }

    function closeMobileMenu() {
        const menu = $(
            SELECTORS.mobileMoreMenu
        );

        if (menu) {
            menu.classList.remove("active");

            menu.classList.add("hidden");

            menu.setAttribute(
                "aria-hidden",
                "true"
            );
        }

        const moreButton = $(
            SELECTORS.mobileMoreButton
        );

        if (moreButton) {
            moreButton.setAttribute(
                "aria-expanded",
                "false"
            );
        }

        document.body.classList.remove(
            "mobile-menu-open"
        );

        state.mobileMenuOpen = false;

        emitEvent("mobile-menu-closed");
    }

    function toggleMobileMenu() {
        if (state.mobileMenuOpen) {
            closeMobileMenu();
        } else {
            openMobileMenu();
        }
    }


    /* =====================================================
       8. THEME MANAGEMENT
       ===================================================== */

    function initializeTheme() {
        const settings = getSavedSettings();

        const savedTheme =
            settings.theme ||
            document.documentElement.dataset.theme ||
            APP_CONFIG.defaultTheme;

        applyTheme(savedTheme, false);

        $$("[data-theme-option]").forEach(
            function (button) {
                button.addEventListener(
                    "click",
                    function () {
                        setTheme(
                            button.dataset.themeOption
                        );
                    }
                );
            }
        );

        const themeToggle = $(
            "#theme-toggle, .theme-toggle"
        );

        if (themeToggle) {
            themeToggle.addEventListener(
                "click",
                toggleTheme
            );
        }
    }

    function applyTheme(theme, shouldSave = true) {
        const allowedThemes = [
            "light",
            "dark"
        ];

        const selectedTheme =
            allowedThemes.includes(theme)
                ? theme
                : APP_CONFIG.defaultTheme;

        state.currentTheme = selectedTheme;

        document.documentElement.dataset.theme =
            selectedTheme;

        document.body.dataset.theme =
            selectedTheme;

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

        $$("[data-theme-option]").forEach(
            function (button) {
                const active =
                    button.dataset.themeOption === selectedTheme;

                button.classList.toggle(
                    "active",
                    active
                );

                button.setAttribute(
                    "aria-pressed",
                    String(active)
                );
            }
        );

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
        const nextTheme =
            state.currentTheme === "dark"
                ? "light"
                : "dark";

        setTheme(nextTheme);
    }


    /* =====================================================
       9. GLOBAL SEARCH
       ===================================================== */

    function initializeSearch() {
        const searchOverlay = $(
            SELECTORS.searchOverlay
        );

        const searchInput = $(
            SELECTORS.searchInput
        );

        $$(
            "[data-search-open], " +
            "#search-button, " +
            ".search-trigger"
        ).forEach(function (button) {
            button.addEventListener(
                "click",
                openSearch
            );
        });

        $$(
            "[data-search-close], " +
            "#close-search-modal"
        ).forEach(function (button) {
            button.addEventListener(
                "click",
                closeSearch
            );
        });

        if (searchOverlay) {
            searchOverlay.addEventListener(
                "click",
                function (event) {
                    if (event.target === searchOverlay) {
                        closeSearch();
                    }
                }
            );
        }

        if (searchInput) {
            searchInput.addEventListener(
                "input",
                function () {
                    performSearch(
                        searchInput.value
                    );
                }
            );

            searchInput.addEventListener(
                "keydown",
                function (event) {
                    if (event.key === "Enter") {
                        handleSearchEnter(
                            searchInput.value
                        );
                    }
                }
            );
        }
    }

    function openSearch() {
        const overlay = $(
            SELECTORS.searchOverlay
        );

        if (!overlay) {
            console.warn(
                "[Focusly] Search modal was not found."
            );

            return;
        }

        overlay.classList.remove("hidden");

        overlay.classList.add(
            "active",
            "open"
        );

        overlay.setAttribute(
            "aria-hidden",
            "false"
        );

        document.body.classList.add(
            "search-is-open"
        );

        state.searchOpen = true;

        safeFocus($(SELECTORS.searchInput));

        emitEvent("search-opened");
    }

    function closeSearch() {
        const overlay = $(
            SELECTORS.searchOverlay
        );

        if (overlay) {
            overlay.classList.remove(
                "active",
                "open"
            );

            overlay.classList.add("hidden");

            overlay.setAttribute(
                "aria-hidden",
                "true"
            );
        }

        document.body.classList.remove(
            "search-is-open"
        );

        state.searchOpen = false;

        emitEvent("search-closed");
    }

    function performSearch(query) {
        const normalizedQuery = String(
            query || ""
        )
            .trim()
            .toLowerCase();

        const resultsContainer = $(
            "#search-results, .search-results"
        );

        if (!resultsContainer) {
            return [];
        }

        resultsContainer.innerHTML = "";

        if (!normalizedQuery) {
            return [];
        }

        const searchableElements = $$(
            "[data-searchable]"
        );

        const results = searchableElements.filter(
            function (element) {
                const text = (
                    element.dataset.searchable +
                    " " +
                    element.textContent
                ).toLowerCase();

                return text.includes(normalizedQuery);
            }
        );

        results.slice(0, 10).forEach(
            function (element) {
                const result = createElement(
                    "button",
                    "search-result-item"
                );

                result.type = "button";

                result.textContent =
                    element.dataset.searchable ||
                    element.textContent.trim();

                result.addEventListener(
                    "click",
                    function () {
                        const pageElement = element.closest(
                            ".page-section, [data-section], [id^='page-']"
                        );

                        if (pageElement) {
                            const pageName =
                                pageElement.dataset.section ||
                                pageElement.id.replace(
                                    /^page-/,
                                    ""
                                );

                            navigateTo(pageName);
                        }

                        closeSearch();

                        element.scrollIntoView({
                            behavior: "smooth",
                            block: "center"
                        });
                    }
                );

                resultsContainer.appendChild(result);
            }
        );

        if (results.length === 0) {
            const empty = createElement(
                "div",
                "search-empty",
                "No results found."
            );

            resultsContainer.appendChild(empty);
        }

        return results;
    }

    function handleSearchEnter(query) {
        const results = performSearch(query);

        if (results.length > 0) {
            results[0].click();
        }
    }


    /* =====================================================
       10. MODAL MANAGEMENT
       ===================================================== */

    function initializeModal() {
        $$("[data-modal-open]").forEach(
            function (button) {
                button.addEventListener(
                    "click",
                    function () {
                        openModal(
                            button.dataset.modalOpen
                        );
                    }
                );
            }
        );

        $$("[data-modal-close]").forEach(
            function (button) {
                button.addEventListener(
                    "click",
                    closeModal
                );
            }
        );

        $$(SELECTORS.modal).forEach(
            function (modal) {
                modal.addEventListener(
                    "click",
                    function (event) {
                        if (event.target === modal) {
                            closeModal();
                        }
                    }
                );
            }
        );
    }

    function openModal(modalId) {
        let modal = null;

        if (modalId) {
            const safeId = String(modalId).replace(
                /[^a-zA-Z0-9_-]/g,
                ""
            );

            modal = document.getElementById(safeId);
        } else {
            modal = $(SELECTORS.modal);
        }

        if (!modal) {
            return false;
        }

        modal.classList.remove("hidden");

        modal.classList.add(
            "active",
            "open"
        );

        modal.setAttribute(
            "aria-hidden",
            "false"
        );

        document.body.classList.add(
            "modal-is-open"
        );

        state.modalOpen = true;

        emitEvent("modal-opened", {
            modalId: modal.id || null
        });

        return true;
    }

    function closeModal() {
        $$(".modal.active, .modal.open, .global-modal.active, .global-modal.open, #global-modal.active, #global-modal.open")
            .forEach(function (element) {
                element.classList.remove(
                    "active",
                    "open"
                );

                element.setAttribute(
                    "aria-hidden",
                    "true"
                );
            });

        document.body.classList.remove(
            "modal-is-open"
        );

        state.modalOpen = false;

        emitEvent("modal-closed");
    }


    /* =====================================================
       11. TOAST NOTIFICATIONS
       ===================================================== */

    function getToastContainer() {
        let container = $(
            SELECTORS.toastContainer
        );

        if (!container) {
            container = createElement(
                "div",
                "toast-container"
            );

            container.id = "toast-container";

            container.setAttribute(
                "aria-live",
                "polite"
            );

            container.setAttribute(
                "aria-atomic",
                "true"
            );

            document.body.appendChild(container);
        }

        return container;
    }

    function showToast(
        message,
        type = "success",
        duration = 3000
    ) {
        const container = getToastContainer();

        const allowedTypes = [
            "success",
            "error",
            "warning",
            "info"
        ];

        const toastType = allowedTypes.includes(type)
            ? type
            : "info";

        const toast = createElement(
            "div",
            "toast toast-" + toastType
        );

        toast.setAttribute(
            "role",
            "status"
        );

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

        closeButton.addEventListener(
            "click",
            function () {
                removeToast(toast);
            }
        );

        toast.appendChild(content);
        toast.appendChild(closeButton);

        container.appendChild(toast);

        requestAnimationFrame(function () {
            toast.classList.add("show");
        });

        const timeout = Math.max(
            1000,
            Number(duration) || 3000
        );

        const timer = window.setTimeout(
            function () {
                removeToast(toast);
            },
            timeout
        );

        toast.dataset.timeout = String(timer);

        return toast;
    }

    function removeToast(toast) {
        if (!elementExists(toast)) {
            return;
        }

        const timer = Number(
            toast.dataset.timeout
        );

        if (timer) {
            clearTimeout(timer);
        }

        toast.classList.remove("show");

        window.setTimeout(
            function () {
                toast.remove();
            },
            250
        );
    }


    /* =====================================================
       12. CONFIRMATION DIALOG
       ===================================================== */

    function confirmAction(options = {}) {
        return new Promise(function (resolve) {
            const title =
                options.title || "Are you sure?";

            const message =
                options.message ||
                "Do you want to continue?";

            const confirmText =
                options.confirmText || "Confirm";

            const cancelText =
                options.cancelText || "Cancel";

            const overlay = createElement(
                "div",
                "confirmation-overlay"
            );

            const dialog = createElement(
                "div",
                "confirmation-dialog"
            );

            const heading = createElement(
                "h3",
                "confirmation-title",
                title
            );

            const description = createElement(
                "p",
                "confirmation-message",
                message
            );

            const actions = createElement(
                "div",
                "confirmation-actions"
            );

            const cancelButton = createElement(
                "button",
                "btn btn-secondary",
                cancelText
            );

            const confirmButton = createElement(
                "button",
                "btn btn-primary",
                confirmText
            );

            cancelButton.type = "button";
            confirmButton.type = "button";

            actions.appendChild(cancelButton);
            actions.appendChild(confirmButton);

            dialog.appendChild(heading);
            dialog.appendChild(description);
            dialog.appendChild(actions);

            overlay.appendChild(dialog);

            document.body.appendChild(overlay);

            function finish(result) {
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

            cancelButton.addEventListener(
                "click",
                function () {
                    finish(false);
                }
            );

            confirmButton.addEventListener(
                "click",
                function () {
                    finish(true);
                }
            );

            overlay.addEventListener(
                "click",
                function (event) {
                    if (event.target === overlay) {
                        finish(false);
                    }
                }
            );

            document.addEventListener(
                "keydown",
                onKeyDown
            );

            safeFocus(confirmButton);
        });
    }


    /* =====================================================
       13. KEYBOARD SHORTCUTS
       ===================================================== */

    function initializeKeyboardShortcuts() {
        document.addEventListener(
            "keydown",
            function (event) {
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

                // Ctrl / Cmd + K = Search
                if (
                    (event.ctrlKey || event.metaKey) &&
                    event.key.toLowerCase() === "k"
                ) {
                    event.preventDefault();
                    openSearch();

                    return;
                }

                // Ctrl / Cmd + Shift + D = Theme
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
            }
        );
    }


    /* =====================================================
       14. GLOBAL EVENTS
       ===================================================== */

    function initializeGlobalEvents() {
        window.addEventListener(
            "online",
            function () {
                showToast(
                    "You are back online.",
                    "success"
                );
            }
        );

        window.addEventListener(
            "offline",
            function () {
                showToast(
                    "You are currently offline.",
                    "warning"
                );
            }
        );

        window.addEventListener(
            "storage",
            function (event) {
                if (
                    event.key === "focusly_database"
                ) {
                    emitEvent(
                        "external-storage-change",
                        {
                            key: event.key
                        }
                    );
                }
            }
        );

        document.addEventListener(
            "click",
            function (event) {
                const target = event.target;

                if (!(target instanceof Element)) {
                    return;
                }

                const actionButton = target.closest(
                    "[data-action]"
                );

                if (!actionButton) {
                    return;
                }

                const action =
                    actionButton.dataset.action;

                handleGlobalAction(
                    action,
                    actionButton
                );
            }
        );

        document.addEventListener(
            "focusly:storage-updated",
            function (event) {
                emitEvent("data-updated", {
                    ...event.detail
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
       15. PAGE TITLE MANAGEMENT
       ===================================================== */

    function setPageTitle(title) {
        if (!title) {
            return;
        }

        document.title =
            title + " | " + APP_CONFIG.name;

        const titleElement = $(
            "#current-page-title, .current-page-title"
        );

        if (titleElement) {
            titleElement.textContent = title;
        }
    }


    /* =====================================================
       16. APP VISIBILITY EVENTS
       ===================================================== */

    document.addEventListener(
        "visibilitychange",
        function () {
            emitEvent(
                document.hidden
                    ? "app-hidden"
                    : "app-visible"
            );
        }
    );


    /* =====================================================
       17. PUBLIC APPLICATION API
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
            return {
                ...state
            };
        },

        emitEvent
    };

    window.FocuslyApp = FocuslyApp;


    /* =====================================================
       18. START APPLICATION
       ===================================================== */

    const loaderFallbackTimer = window.setTimeout(
        function () {
            hideApplicationLoader();
        },
        7000
    );

    window.addEventListener(
        "load",
        function () {
            window.clearTimeout(
                loaderFallbackTimer
            );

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
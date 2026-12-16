/* =========================================================
   FOCUSLY — MAIN APPLICATION CONTROLLER
   File: js/app.js
   Version: 3.0.0
   ========================================================= */

(function (window, document) {
    "use strict";


    /* =====================================================
       1. APP CONFIGURATION
       ===================================================== */

    const APP_CONFIG = {
        name: "Focusly",
        version: "3.0.0",
        defaultPage: "dashboard",
        defaultTheme: "light"
    };


    const SELECTORS = {
        sidebar: ".sidebar",

        navigation: "[data-page]",

        sidebarToggle:
            "[data-sidebar-toggle], " +
            "#sidebar-toggle, " +
            "#menu-toggle, " +
            "#mobile-menu-toggle, " +
            ".sidebar-toggle, " +
            ".menu-toggle, " +
            ".mobile-menu-toggle",

        sidebarClose:
            "[data-sidebar-close], " +
            "#sidebar-close, " +
            ".sidebar-close",

        mobileMoreButton:
            "#mobile-more-toggle, " +
            "#mobile-more-button, " +
            ".mobile-more-button",

        mobileMoreMenu:
            "#mobile-more-menu, " +
            ".mobile-more-menu",

        mobileMoreBackdrop:
            "#mobile-more-backdrop, " +
            ".mobile-more-backdrop",

        mobileMoreClose:
            "#mobile-more-close, " +
            "[data-mobile-menu-close]",

        modal:
            "#global-modal, " +
            ".global-modal, " +
            ".modal",

        toastContainer:
            "#toast-container, " +
            ".toast-container"
    };


    const state = {
        initialized: false,

        currentPage: "dashboard",
        previousPage: null,

        currentTheme: "light",

        sidebarOpen: false,
        mobileMenuOpen: false,
        modalOpen: false
    };


    let historyNavigationQueued = false;

    let lastFocusedElement = null;

    let bodyScrollLocked = false;
    let previousBodyOverflow = "";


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
        if (
            element &&
            typeof element.focus === "function" &&
            element.isConnected
        ) {
            try {
                element.focus({
                    preventScroll: true
                });
            } catch (error) {
                element.focus();
            }
        }
    }


    function isElement(value) {
        return value instanceof Element;
    }


    function emitEvent(name, detail = {}) {
        document.dispatchEvent(
            new CustomEvent("focusly:" + name, {
                detail: detail
            })
        );
    }


    function isMobileLayout() {
        return (
            window.matchMedia &&
            (
                window.matchMedia("(max-width: 900px)").matches ||
                window.matchMedia(
                    "(hover: none) and (pointer: coarse)"
                ).matches
            )
        );
    }


    /* =====================================================
       3. BODY SCROLL MANAGEMENT
       ===================================================== */

    function shouldLockBodyScroll() {
        return (
            state.mobileMenuOpen ||
            (
                state.sidebarOpen &&
                isMobileLayout()
            ) ||
            state.modalOpen
        );
    }


    function updateBodyScrollLock() {
        const shouldLock = shouldLockBodyScroll();

        if (shouldLock && !bodyScrollLocked) {
            previousBodyOverflow =
                document.body.style.overflow;

            document.body.style.overflow = "hidden";

            bodyScrollLocked = true;

            return;
        }

        if (!shouldLock && bodyScrollLocked) {
            document.body.style.overflow =
                previousBodyOverflow;

            bodyScrollLocked = false;
        }
    }


    /* =====================================================
       4. STORAGE MANAGEMENT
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
       5. APPLICATION INITIALIZATION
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

        updateBodyScrollLock();

        emitEvent("ready", {
            version: APP_CONFIG.version
        });

        window.setTimeout(
            hideApplicationLoader,
            180
        );
    }


    /* =====================================================
       6. PAGE NAVIGATION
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
            $('[data-page-section="' + page + '"]') ||
            $('[data-page-content="' + page + '"]') ||
            $('.page[data-page="' + page + '"]') ||
            $('.app-page[data-page="' + page + '"]')
        );
    }


    function getAllPageElements() {
        const primaryPages = $$(".page-section");

        if (primaryPages.length) {
            return primaryPages;
        }

        const elements = new Set();

        const selectors = [
            "[data-section]",
            "[data-page-section]",
            "[data-page-content]",
            ".page[id^='page-']",
            ".app-page"
        ];

        selectors.forEach(function (selector) {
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

        const pageChanged =
            previousPage !== targetPage;

        if (pageChanged) {
            state.previousPage = previousPage;
            state.currentPage = targetPage;
        }

        getAllPageElements().forEach(function (page) {
            const active = page === targetElement;

            page.classList.toggle(
                "active",
                active
            );

            page.classList.toggle(
                "is-active",
                active
            );

            page.classList.toggle(
                "page-active",
                active
            );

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
                            {
                                page: targetPage
                            },
                            "",
                            hash
                        );
                    } else {
                        window.history.pushState(
                            {
                                page: targetPage
                            },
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

        try {
            window.scrollTo({
                top: 0,
                behavior: "auto"
            });
        } catch (error) {
            window.scrollTo(0, 0);
        }

        if (pageChanged) {
            emitEvent("page-changed", {
                page: targetPage,
                previousPage: previousPage
            });
        }

        return true;
    }


    function updateNavigationState(pageName) {
        $$(SELECTORS.navigation).forEach(function (item) {
            const active =
                normalizePageName(item.dataset.page) === pageName;

            item.classList.toggle(
                "active",
                active
            );

            item.classList.toggle(
                "is-active",
                active
            );

            if (active) {
                item.setAttribute(
                    "aria-current",
                    "page"
                );
            } else {
                item.removeAttribute("aria-current");
            }
        });

        $$(".mobile-nav-item").forEach(function (item) {
            const active =
                normalizePageName(item.dataset.page) === pageName;

            item.classList.toggle(
                "active",
                active
            );

            if (active) {
                item.setAttribute(
                    "aria-current",
                    "page"
                );
            } else {
                item.removeAttribute("aria-current");
            }
        });
    }


    function initializeNavigation() {
        document.addEventListener(
            "click",
            function (event) {
                const target = event.target;

                if (!isElement(target)) {
                    return;
                }

                const item = target.closest(
                    SELECTORS.navigation
                );

                if (!item) {
                    return;
                }

                if (
                    item.matches(SELECTORS.mobileMoreButton) ||
                    item.matches(SELECTORS.sidebarToggle)
                ) {
                    return;
                }

                const page = item.dataset.page;

                if (!page || !getPageElement(page)) {
                    return;
                }

                event.preventDefault();

                navigateTo(page);
            }
        );

        window.addEventListener(
            "popstate",
            queueHistoryNavigation
        );

        window.addEventListener(
            "hashchange",
            queueHistoryNavigation
        );
    }


    function queueHistoryNavigation() {
        if (historyNavigationQueued) {
            return;
        }

        historyNavigationQueued = true;

        window.setTimeout(function () {
            historyNavigationQueued = false;

            handleHistoryNavigation();
        }, 0);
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
            if (loader.isConnected) {
                loader.remove();
            }
        }, 500);
    }


    /* =====================================================
       7. SIDEBAR MANAGEMENT
       ===================================================== */

    function getSidebar() {
        return $(SELECTORS.sidebar);
    }


    function getSidebarOverlay() {
        return $(".sidebar-overlay");
    }


    function updateSidebarControls(isOpen) {
        $$(SELECTORS.sidebarToggle).forEach(function (button) {
            button.setAttribute(
                "aria-expanded",
                String(isOpen)
            );

            button.setAttribute(
                "aria-label",
                isOpen
                    ? "Close navigation"
                    : "Open navigation"
            );
        });
    }


    function initializeSidebar() {
        const sidebar = getSidebar();

        if (!sidebar) {
            return;
        }

        let overlay = getSidebarOverlay();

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

        $$(SELECTORS.sidebarToggle).forEach(
            function (button) {
                button.addEventListener(
                    "click",
                    function (event) {
                        event.preventDefault();
                        event.stopPropagation();

                        toggleSidebar();
                    }
                );
            }
        );

        $$(SELECTORS.sidebarClose).forEach(
            function (button) {
                button.addEventListener(
                    "click",
                    function (event) {
                        event.preventDefault();
                        closeSidebar();
                    }
                );
            }
        );

        updateSidebarControls(false);
    }


    function openSidebar() {
        const sidebar = getSidebar();
        const overlay = getSidebarOverlay();

        if (!sidebar || state.sidebarOpen) {
            return;
        }

        closeMobileMenu();

        sidebar.classList.add(
            "open",
            "active",
            "sidebar-open"
        );

        if (overlay) {
            overlay.classList.add("active");

            overlay.setAttribute(
                "aria-hidden",
                "false"
            );
        }

        document.body.classList.add(
            "sidebar-is-open"
        );

        state.sidebarOpen = true;

        updateSidebarControls(true);
        updateBodyScrollLock();

        emitEvent("sidebar-opened");
    }


    function closeSidebar() {
        const sidebar = getSidebar();
        const overlay = getSidebarOverlay();

        const wasOpen = state.sidebarOpen;

        if (sidebar) {
            sidebar.classList.remove(
                "open",
                "active",
                "sidebar-open"
            );
        }

        if (overlay) {
            overlay.classList.remove("active");

            overlay.setAttribute(
                "aria-hidden",
                "true"
            );
        }

        document.body.classList.remove(
            "sidebar-is-open"
        );

        state.sidebarOpen = false;

        updateSidebarControls(false);
        updateBodyScrollLock();

        if (wasOpen) {
            emitEvent("sidebar-closed");
        }
    }


    function toggleSidebar() {
        if (state.sidebarOpen) {
            closeSidebar();
        } else {
            openSidebar();
        }
    }


    /* =====================================================
       8. MOBILE MORE MENU
       ===================================================== */

    function createMobileMoreMenu() {
        let menu = $(SELECTORS.mobileMoreMenu);

        if (menu) {
            return menu;
        }

        /*
         * Compatibility fallback:
         * The current index.html already provides
         * #mobile-more-menu, so this is only used
         * when the menu wrapper is missing.
         */

        menu = createElement(
            "div",
            "mobile-more-menu hidden"
        );

        menu.id = "mobile-more-menu";

        menu.setAttribute(
            "aria-hidden",
            "true"
        );

        menu.setAttribute(
            "aria-label",
            "More navigation"
        );

        const backdrop = createElement(
            "div",
            "mobile-more-backdrop"
        );

        backdrop.id = "mobile-more-backdrop";

        const sheet = createElement(
            "section",
            "mobile-more-sheet"
        );

        sheet.setAttribute(
            "role",
            "dialog"
        );

        sheet.setAttribute(
            "aria-modal",
            "true"
        );

        sheet.setAttribute(
            "aria-label",
            "More navigation"
        );

        const closeButton = createElement(
            "button",
            "icon-button",
            "×"
        );

        closeButton.type = "button";
        closeButton.id = "mobile-more-close";

        closeButton.setAttribute(
            "aria-label",
            "Close menu"
        );

        sheet.appendChild(closeButton);

        const grid = createElement(
            "div",
            "mobile-more-grid"
        );

        const seenPages = new Set();

        $$(".sidebar [data-page]").forEach(function (item) {
            const page = normalizePageName(
                item.dataset.page
            );

            if (!page || seenPages.has(page)) {
                return;
            }

            seenPages.add(page);

            const label = (
                item.querySelector("span")?.textContent ||
                item.textContent ||
                page
            ).replace(/\s+/g, " ").trim();

            const button = createElement(
                "button",
                "more-feature-card"
            );

            button.type = "button";
            button.dataset.page = page;

            const copy = createElement(
                "span",
                "more-feature-copy"
            );

            const title = createElement(
                "strong",
                "",
                label
            );

            copy.appendChild(title);
            button.appendChild(copy);

            grid.appendChild(button);
        });

        sheet.appendChild(grid);

        menu.appendChild(backdrop);
        menu.appendChild(sheet);

        document.body.appendChild(menu);

        return menu;
    }


    function initializeMobileNavigation() {
        const button = $(SELECTORS.mobileMoreButton);

        if (button) {
            button.setAttribute(
                "aria-expanded",
                "false"
            );

            button.addEventListener(
                "click",
                function (event) {
                    event.preventDefault();
                    event.stopPropagation();

                    toggleMobileMenu();
                }
            );
        }

        const menu = createMobileMoreMenu();

        const closeButton = $(
            SELECTORS.mobileMoreClose,
            menu
        );

        const backdrop = $(
            SELECTORS.mobileMoreBackdrop,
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

        /*
         * Backdrop is inside the menu wrapper.
         * A direct listener is necessary because the
         * outside-click handler cannot detect it as outside.
         */

        if (backdrop) {
            backdrop.addEventListener(
                "click",
                function (event) {
                    event.preventDefault();

                    closeMobileMenu();
                }
            );
        }

        /*
         * Navigation clicks are handled only once by
         * initializeNavigation().
         * No second menu-level navigation listener
         * is attached here.
         */

        document.addEventListener(
            "click",
            function (event) {
                if (!state.mobileMenuOpen) {
                    return;
                }

                if (!isElement(event.target)) {
                    return;
                }

                const clickedInsideMenu =
                    event.target.closest(
                        SELECTORS.mobileMoreMenu
                    );

                const clickedMenuButton =
                    event.target.closest(
                        SELECTORS.mobileMoreButton
                    );

                if (
                    !clickedInsideMenu &&
                    !clickedMenuButton
                ) {
                    closeMobileMenu();
                }
            }
        );
    }


    function openMobileMenu() {
        const menu = createMobileMoreMenu();

        if (state.mobileMenuOpen) {
            return;
        }

        lastFocusedElement =
            document.activeElement;

        closeSidebar();

        menu.classList.remove("hidden");
        menu.classList.add("active");

        menu.setAttribute(
            "aria-hidden",
            "false"
        );

        const button = $(SELECTORS.mobileMoreButton);

        if (button) {
            button.setAttribute(
                "aria-expanded",
                "true"
            );
        }

        document.body.classList.add(
            "mobile-menu-open"
        );

        state.mobileMenuOpen = true;

        updateBodyScrollLock();

        safeFocus(
            $(
                SELECTORS.mobileMoreClose,
                menu
            )
        );

        emitEvent("mobile-menu-opened");
    }


    function closeMobileMenu() {
        const menu = $(SELECTORS.mobileMoreMenu);

        const wasOpen = state.mobileMenuOpen;

        if (menu) {
            menu.classList.remove("active");
            menu.classList.add("hidden");

            menu.setAttribute(
                "aria-hidden",
                "true"
            );
        }

        const button = $(SELECTORS.mobileMoreButton);

        if (button) {
            button.setAttribute(
                "aria-expanded",
                "false"
            );
        }

        document.body.classList.remove(
            "mobile-menu-open"
        );

        state.mobileMenuOpen = false;

        updateBodyScrollLock();

        if (wasOpen) {
            if (
                lastFocusedElement &&
                lastFocusedElement.isConnected
            ) {
                safeFocus(lastFocusedElement);
            }

            lastFocusedElement = null;

            emitEvent("mobile-menu-closed");
        }
    }


    function toggleMobileMenu() {
        if (state.mobileMenuOpen) {
            closeMobileMenu();
        } else {
            openMobileMenu();
        }
    }


    /* =====================================================
       9. THEME MANAGEMENT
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

                control.classList.toggle(
                    "active",
                    active
                );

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

                control.classList.toggle(
                    "active",
                    isDark
                );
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
                control.addEventListener(
                    "click",
                    function () {
                        setTheme(
                            control.dataset.themeOption
                        );
                    }
                );

                return;
            }

            if (
                control instanceof HTMLInputElement &&
                control.type === "checkbox"
            ) {
                control.addEventListener(
                    "change",
                    function () {
                        setTheme(
                            control.checked
                                ? "dark"
                                : "light"
                        );
                    }
                );

                return;
            }

            control.addEventListener(
                "click",
                function (event) {
                    event.preventDefault();

                    toggleTheme();
                }
            );
        });
    }


    function applyTheme(theme, shouldSave = true) {
        const selectedTheme =
            ["light", "dark"].includes(theme)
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

        updateThemeControls(selectedTheme);

        if (shouldSave) {
            saveSetting(
                "theme",
                selectedTheme
            );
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
        const safeId = modalId
            ? String(modalId).replace(
                /[^a-zA-Z0-9_-]/g,
                ""
            )
            : null;

        const modal = safeId
            ? document.getElementById(safeId)
            : $(SELECTORS.modal);

        if (!modal) {
            return false;
        }

        lastFocusedElement =
            document.activeElement;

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

        updateBodyScrollLock();

        const focusable = $(
            'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
            modal
        );

        safeFocus(focusable);

        emitEvent("modal-opened", {
            modalId: modal.id || null
        });

        return true;
    }


    function closeModal() {
        const activeModals = $$(
            ".modal.active, " +
            ".modal.open, " +
            ".global-modal.active, " +
            ".global-modal.open, " +
            "#global-modal.active, " +
            "#global-modal.open"
        );

        if (!activeModals.length && !state.modalOpen) {
            return;
        }

        activeModals.forEach(function (modal) {
            modal.classList.remove(
                "active",
                "open"
            );

            modal.classList.add("hidden");

            modal.setAttribute(
                "aria-hidden",
                "true"
            );
        });

        document.body.classList.remove(
            "modal-is-open"
        );

        state.modalOpen = false;

        updateBodyScrollLock();

        if (
            lastFocusedElement &&
            lastFocusedElement.isConnected
        ) {
            safeFocus(lastFocusedElement);
        }

        lastFocusedElement = null;

        emitEvent("modal-closed");
    }


    /* =====================================================
       11. TOAST NOTIFICATIONS
       ===================================================== */

    function getToastContainer() {
        let container = $(SELECTORS.toastContainer);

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

        toast.setAttribute(
            "role",
            toastType === "error"
                ? "alert"
                : "status"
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

        getToastContainer().appendChild(toast);

        const show = function () {
            if (toast.isConnected) {
                toast.classList.add("show");
            }
        };

        if (window.requestAnimationFrame) {
            window.requestAnimationFrame(show);
        } else {
            window.setTimeout(show, 20);
        }

        const timer = window.setTimeout(
            function () {
                removeToast(toast);
            },
            Math.max(
                1000,
                Number(duration) || 3000
            )
        );

        toast.dataset.timeout = String(timer);

        return toast;
    }


    function removeToast(toast) {
        if (!(toast instanceof HTMLElement)) {
            return;
        }

        if (toast.dataset.removing === "true") {
            return;
        }

        toast.dataset.removing = "true";

        const timer = Number(
            toast.dataset.timeout
        );

        if (timer) {
            window.clearTimeout(timer);
        }

        toast.classList.remove("show");

        window.setTimeout(function () {
            if (toast.isConnected) {
                toast.remove();
            }
        }, 250);
    }


    /* =====================================================
       12. CONFIRMATION DIALOG
       ===================================================== */

    function confirmAction(options = {}) {
        return new Promise(function (resolve) {
            const previousFocus =
                document.activeElement;

            const overlay = createElement(
                "div",
                "confirmation-overlay"
            );

            const dialog = createElement(
                "div",
                "confirmation-dialog"
            );

            dialog.setAttribute(
                "role",
                "alertdialog"
            );

            dialog.setAttribute(
                "aria-modal",
                "true"
            );

            const title = createElement(
                "h3",
                "confirmation-title",
                options.title || "Are you sure?"
            );

            const message = createElement(
                "p",
                "confirmation-message",
                options.message ||
                "Do you want to continue?"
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

            dialog.setAttribute(
                "aria-labelledby",
                "focusly-confirm-title"
            );

            dialog.setAttribute(
                "aria-describedby",
                "focusly-confirm-message"
            );

            title.id = "focusly-confirm-title";
            message.id = "focusly-confirm-message";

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

                if (
                    previousFocus &&
                    previousFocus.isConnected
                ) {
                    safeFocus(previousFocus);
                }

                resolve(result);
            }


            function onKeyDown(event) {
                if (event.key === "Escape") {
                    event.preventDefault();
                    finish(false);
                }

                if (event.key === "Tab") {
                    event.preventDefault();

                    safeFocus(
                        event.shiftKey
                            ? cancel
                            : confirm
                    );
                }
            }


            cancel.addEventListener(
                "click",
                function () {
                    finish(false);
                }
            );


            confirm.addEventListener(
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

            safeFocus(confirm);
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
                    target instanceof HTMLSelectElement ||
                    target?.isContentEditable;

                if (event.key === "Escape") {
                    if (state.modalOpen) {
                        closeModal();
                    }

                    if (state.mobileMenuOpen) {
                        closeMobileMenu();
                    }

                    if (state.sidebarOpen) {
                        closeSidebar();
                    }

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

                if (
                    isTyping ||
                    event.altKey ||
                    event.ctrlKey ||
                    event.metaKey
                ) {
                    return;
                }

                const shortcuts = {
                    "1": "dashboard",
                    "2": "subjects",
                    "3": "timer",
                    "4": "tasks"
                };

                if (shortcuts[event.key]) {
                    event.preventDefault();

                    navigateTo(
                        shortcuts[event.key]
                    );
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

                    const settings = getSavedSettings();

                    if (
                        settings.theme &&
                        settings.theme !== state.currentTheme
                    ) {
                        applyTheme(
                            settings.theme,
                            false
                        );
                    }
                }
            }
        );


        document.addEventListener(
            "click",
            function (event) {
                if (!isElement(event.target)) {
                    return;
                }

                const button = event.target.closest(
                    "[data-action]"
                );

                if (!button) {
                    return;
                }

                handleGlobalAction(
                    button.dataset.action,
                    button
                );
            }
        );


        window.addEventListener(
            "focusly:storage-updated",
            function (event) {
                emitEvent("data-updated", {
                    ...(event.detail || {})
                });
            }
        );


        /*
         * Support dynamically created modal controls.
         */

        document.addEventListener(
            "click",
            function (event) {
                if (!isElement(event.target)) {
                    return;
                }

                const openButton = event.target.closest(
                    "[data-modal-open]"
                );

                if (openButton) {
                    event.preventDefault();

                    openModal(
                        openButton.dataset.modalOpen
                    );

                    return;
                }

                const closeButton = event.target.closest(
                    "[data-modal-close]"
                );

                if (closeButton) {
                    event.preventDefault();

                    closeModal();
                }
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

            case "toggle-theme":
                toggleTheme();
                break;

            case "toggle-sidebar":
                toggleSidebar();
                break;

            case "close-modal":
                closeModal();
                break;

            case "open-modal":
                openModal(
                    element.dataset.modalId
                );
                break;

            case "open-mobile-menu":
                openMobileMenu();
                break;

            case "close-mobile-menu":
                closeMobileMenu();
                break;

            default:
                emitEvent("action-requested", {
                    action: action,
                    element: element
                });
        }
    }


    /* =====================================================
       15. PAGE TITLE MANAGEMENT
       ===================================================== */

    function getPageTitle(pageName) {
        const page = normalizePageName(pageName);

        const navigationItem = $$(
            ".sidebar .nav-link[data-page], " +
            ".mobile-bottom-nav [data-page], " +
            "#mobile-more-menu [data-page], " +
            ".mobile-more-menu [data-page]"
        ).find(function (item) {
            return (
                normalizePageName(item.dataset.page) === page
            );
        });

        const label = (
            navigationItem?.querySelector("span")?.textContent ||
            navigationItem?.textContent ||
            ""
        ).replace(/\s+/g, " ").trim();

        if (label) {
            return label;
        }

        const heading = getPageElement(page)?.querySelector(
            "h1, h2, h3"
        );

        return (
            heading?.textContent.replace(/\s+/g, " ").trim() ||
            page.replace(/-/g, " ").replace(
                /\b\w/g,
                function (letter) {
                    return letter.toUpperCase();
                }
            )
        );
    }


    function setPageTitle(title) {
        if (!title) {
            return;
        }

        const cleanTitle = String(title).trim();

        document.title =
            cleanTitle + " | " + APP_CONFIG.name;

        const element = $(
            "#header-page-title, " +
            "#current-page-title, " +
            ".current-page-title"
        );

        if (element) {
            element.textContent = cleanTitle;
        }
    }


    /* =====================================================
       16. VISIBILITY EVENTS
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
       17. PUBLIC API
       ===================================================== */

    const FocuslyApp = {
        version: APP_CONFIG.version,

        initialize: initializeApplication,

        navigateTo: navigateTo,

        getCurrentPage: function () {
            return state.currentPage;
        },

        getPreviousPage: function () {
            return state.previousPage;
        },

        openSidebar: openSidebar,
        closeSidebar: closeSidebar,
        toggleSidebar: toggleSidebar,

        openMobileMenu: openMobileMenu,
        closeMobileMenu: closeMobileMenu,

        setTheme: setTheme,
        toggleTheme: toggleTheme,

        openModal: openModal,
        closeModal: closeModal,

        showToast: showToast,
        removeToast: removeToast,

        confirmAction: confirmAction,

        setPageTitle: setPageTitle,

        getState: function () {
            return {
                ...state
            };
        },

        emitEvent: emitEvent
    };


    window.FocuslyApp = FocuslyApp;


    /* =====================================================
       18. APPLICATION STARTUP
       ===================================================== */

    const loaderFallbackTimer = window.setTimeout(
        hideApplicationLoader,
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
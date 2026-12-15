/* =========================================================
   FOCUSLY — NAVIGATION + CUSTOM TIMER VISUAL REFINEMENTS
   Add after premium-ui.css.
========================================================= */

.sidebar-navigation .nav-link[data-page="analytics"] {
    margin-top: 5px;
    position: relative;
}

.sidebar-navigation .nav-link[data-page="analytics"]::before {
    content: "";
    position: absolute;
    left: -1px;
    top: 8px;
    bottom: 8px;
    width: 3px;
    border-radius: 0 4px 4px 0;
    background: var(--primary);
    opacity: 0;
    transition: opacity .2s ease;
}

.sidebar-navigation .nav-link[data-page="analytics"]:hover::before,
.sidebar-navigation .nav-link[data-page="analytics"].active::before {
    opacity: 1;
}

.mobile-bottom-nav {
    padding: 8px 10px max(8px, env(safe-area-inset-bottom));
    border-top: 1px solid var(--border);
    background: color-mix(in srgb, var(--surface) 94%, transparent);
    backdrop-filter: blur(18px);
    -webkit-backdrop-filter: blur(18px);
}

.mobile-nav-item {
    min-height: 54px;
    border-radius: 15px;
    transition: background .2s ease, color .2s ease, transform .2s ease;
}

.mobile-nav-item:active {
    transform: scale(.96);
}

.mobile-nav-item.active:not(.mobile-nav-main) {
    color: var(--primary);
    background: var(--primary-light);
}

.mobile-nav-main .mobile-nav-main-icon {
    box-shadow: 0 7px 18px color-mix(in srgb, var(--primary) 28%, transparent);
}

.mobile-more-menu {
    border: 1px solid var(--border);
    border-radius: 22px 22px 0 0;
    background: var(--surface);
    box-shadow: 0 -14px 45px rgba(20, 25, 60, .16);
    padding: 18px 16px max(18px, env(safe-area-inset-bottom));
}

.mobile-more-header {
    padding-bottom: 14px;
    border-bottom: 1px solid var(--border);
    margin-bottom: 14px;
}

.mobile-more-header h3 {
    font-size: 17px;
    font-weight: 800;
    letter-spacing: -.3px;
}

.mobile-more-grid {
    gap: 10px;
}

.mobile-more-grid button {
    min-height: 86px;
    padding: 13px 8px;
    border: 1px solid var(--border);
    border-radius: 17px;
    background: var(--surface-soft);
    color: var(--text-primary);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 9px;
    font: inherit;
    font-size: 11px;
    font-weight: 700;
    transition: transform .2s ease, border-color .2s ease,
        background .2s ease, box-shadow .2s ease;
}

.mobile-more-grid button i {
    width: 21px;
    height: 21px;
    color: var(--primary);
}

.mobile-more-grid button:hover,
.mobile-more-grid button:focus-visible {
    border-color: color-mix(in srgb, var(--primary) 45%, var(--border));
    background: var(--primary-light);
    box-shadow: var(--shadow-sm);
    transform: translateY(-2px);
}

.focusly-custom-duration {
    margin-top: 17px;
    padding: 18px;
    border: 1px solid var(--border);
    border-radius: 18px;
    background: linear-gradient(145deg, var(--surface), var(--surface-soft));
}

.focusly-custom-heading {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 16px;
}

.focusly-custom-heading h4 {
    margin: 4px 0 0;
    color: var(--text-primary);
    font-size: 15px;
    font-weight: 800;
}

.focusly-custom-eyebrow {
    color: var(--primary);
    font-size: 9px;
    font-weight: 800;
    letter-spacing: .9px;
}

.focusly-custom-badge {
    padding: 6px 9px;
    border-radius: 30px;
    color: var(--primary);
    background: var(--primary-light);
    font-size: 9px;
    font-weight: 800;
    white-space: nowrap;
}

.focusly-custom-label,
.focusly-duration-fields label span {
    display: block;
    margin-bottom: 7px;
    color: var(--text-secondary);
    font-size: 11px;
    font-weight: 700;
}

.focusly-custom-input {
    width: 100%;
    min-height: 43px;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 11px;
    outline: none;
    color: var(--text-primary);
    background: var(--surface);
    font: inherit;
    font-size: 13px;
}

.focusly-custom-input:focus {
    border-color: var(--primary);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 13%, transparent);
}

.focusly-duration-fields {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-top: 13px;
}

.focusly-duration-fields label {
    min-width: 0;
}

.focusly-custom-hint {
    margin: 10px 0 13px;
    color: var(--text-muted);
    font-size: 10px;
    line-height: 1.5;
}

.focusly-apply-button {
    width: 100%;
    min-height: 44px;
    padding: 11px 14px;
    border: 0;
    border-radius: 12px;
    color: #fff;
    background: var(--primary);
    font: inherit;
    font-size: 12px;
    font-weight: 800;
    cursor: pointer;
    box-shadow: 0 7px 17px color-mix(in srgb, var(--primary) 22%, transparent);
    transition: transform .2s ease, filter .2s ease;
}

.focusly-apply-button:hover {
    filter: brightness(1.06);
    transform: translateY(-1px);
}

.focusly-duration-feedback {
    min-height: 16px;
    margin: 9px 0 0;
    font-size: 10px;
    font-weight: 700;
}

.focusly-duration-feedback[data-state="success"] {
    color: var(--success);
}

.focusly-duration-feedback[data-state="error"] {
    color: var(--danger);
}

@media (max-width: 480px) {
    .focusly-custom-duration {
        padding: 15px;
    }

    .mobile-more-grid button {
        min-height: 78px;
        border-radius: 14px;
    }
}
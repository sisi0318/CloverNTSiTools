const COPY_ICON_SVG = `<svg class="sitools-copy-icon sitools-copy-icon--copy" viewBox="0 0 16 16" width="14" height="14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="5.25" y="5.25" width="8.5" height="8.5" rx="1.6" stroke="currentColor" stroke-width="1.25"/><path d="M10.75 5.25V3.85C10.75 2.97 10.03 2.25 9.15 2.25H3.85C2.97 2.25 2.25 2.97 2.25 3.85V9.15C2.25 10.03 2.97 10.75 3.85 10.75H5.25" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>`;

const CHECK_ICON_SVG = `<svg class="sitools-copy-icon sitools-copy-icon--check" viewBox="0 0 16 16" width="14" height="14" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3.2 8.4L6.4 11.6L12.8 4.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

export const COPY_CONTROL_CSS = `
.sitools-copy {
    position: relative;
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
}

.sitools-copy-btn {
    min-inline-size: 24px;
    min-block-size: 24px;
    padding: 3px 6px;
    border: 1px solid var(--border_dark, rgba(0, 0, 0, 0.1));
    border-radius: 6px;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.04));
    color: var(--text_secondary, rgba(0, 0, 0, 0.68));
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    font-size: 11px;
    line-height: 16px;
    cursor: pointer;
    box-sizing: border-box;
    transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.sitools-copy-btn:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.08));
    color: var(--text_primary, #000000);
}

body[q-theme="dark"] .sitools-copy-btn,
body.q-theme-tokens-dark .sitools-copy-btn {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.12);
    color: rgba(255, 255, 255, 0.72);
}

body[q-theme="dark"] .sitools-copy-btn:hover,
body.q-theme-tokens-dark .sitools-copy-btn:hover {
    background: rgba(255, 255, 255, 0.13);
    color: rgba(255, 255, 255, 0.94);
}

.sitools-copy-btn .sitools-copy-icon--check {
    display: none;
}

.sitools-copy-btn[data-copied] {
    color: #16a34a;
    border-color: rgba(22, 163, 74, 0.35);
}

.sitools-copy-btn[data-copied] .sitools-copy-icon--copy {
    display: none;
}

.sitools-copy-btn[data-copied] .sitools-copy-icon--check {
    display: block;
}

.sitools-copy-btn[data-failed] {
    color: var(--feedback_error, #e5483b);
    border-color: rgba(229, 72, 59, 0.35);
}

.sitools-copy-tip {
    position: absolute;
    inset-block-end: calc(100% + 4px);
    inset-inline-end: 0;
    padding: 2px 7px;
    border-radius: 5px;
    background: rgba(0, 0, 0, 0.82);
    color: #ffffff;
    font-size: 11px;
    line-height: 16px;
    white-space: nowrap;
    pointer-events: none;
    opacity: 0;
    transform: translateY(2px);
    transition: opacity 0.14s ease, transform 0.14s ease;
    z-index: 20;
}

.sitools-copy-btn[data-copied] + .sitools-copy-tip,
.sitools-copy-btn[data-failed] + .sitools-copy-tip {
    opacity: 1;
    transform: translateY(0);
}

@media (prefers-reduced-motion: reduce) {
    .sitools-copy-tip {
        transform: none;
        transition: opacity 0.14s ease;
    }
}
`;

const copyTimers = new WeakMap<HTMLButtonElement, number>();
let lastLiveMessage = "";
let commandListenerBound = false;
let commandListenerRefs = 0;
let boundCleanup: (() => void) | null = null;

function legacyCopy(text: string): boolean {
    const previousFocus = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.cssText = "position:fixed;inset-block-start:0;opacity:0";
    document.body.append(field);
    field.select();
    try {
        return document.execCommand("copy");
    }
    finally {
        field.remove();
        previousFocus?.focus({ preventScroll: true });
    }
}

function reportCopyResult(button: HTMLButtonElement, ok: boolean): void {
    const tip = button.nextElementSibling;
    const prevTimer = copyTimers.get(button);
    if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
    }
    button.removeAttribute("data-copied");
    button.removeAttribute("data-failed");

    let message = ok ? "已复制" : "复制失败";
    if (message === lastLiveMessage) {
        message += "\u00A0";
    }
    lastLiveMessage = message;

    if (tip instanceof HTMLElement) {
        tip.textContent = "";
    }
    void button.offsetWidth;
    button.setAttribute(ok ? "data-copied" : "data-failed", "");

    window.requestAnimationFrame(() => {
        if (tip instanceof HTMLElement) {
            tip.textContent = message;
        }
    });

    const timer = window.setTimeout(() => {
        button.removeAttribute("data-copied");
        button.removeAttribute("data-failed");
        if (tip instanceof HTMLElement) {
            tip.textContent = "";
        }
    }, 1800);
    copyTimers.set(button, timer);
}

async function copyTargetElement(
    button: HTMLButtonElement,
    target: HTMLElement,
): Promise<void> {
    const text = target.matches("input, textarea")
        ? (target as HTMLInputElement | HTMLTextAreaElement).value
        : (target.dataset.copyValue ?? target.innerText ?? target.textContent ?? "").trim();

    if (!text) {
        reportCopyResult(button, false);
        return;
    }

    try {
        await navigator.clipboard.writeText(text);
        reportCopyResult(button, true);
    }
    catch {
        reportCopyResult(button, legacyCopy(text));
    }
}

/**
 * 安装全局声明式 `command="--copy"` 复制监听器（单路径：原生 CommandEvent 或点击回退，不重复触发）。
 */
export function acquireCopyCommandHandler(): () => void {
    commandListenerRefs += 1;
    if (!commandListenerBound) {
        commandListenerBound = true;
        if ("CommandEvent" in window) {
            const onCommand = (ev: Event): void => {
                const ce = ev as Event & { command?: string; source?: Element | null };
                if (
                    ce.command === "--copy"
                    && ce.source instanceof HTMLButtonElement
                    && ev.target instanceof HTMLElement
                ) {
                    void copyTargetElement(ce.source, ev.target);
                }
            };
            document.addEventListener("command", onCommand, true);
            boundCleanup = () => {
                document.removeEventListener("command", onCommand, true);
            };
        }
        else {
            const onClick = (ev: MouseEvent): void => {
                if (ev.defaultPrevented || !(ev.target instanceof Element)) {
                    return;
                }
                const button = ev.target.closest<HTMLButtonElement>(
                    "button[command=\"--copy\"]",
                );
                if (!button) {
                    return;
                }
                const targetId = button.getAttribute("commandfor");
                if (!targetId) {
                    return;
                }
                const target = document.getElementById(targetId);
                if (target) {
                    void copyTargetElement(button, target);
                }
            };
            document.addEventListener("click", onClick);
            boundCleanup = () => {
                document.removeEventListener("click", onClick);
            };
        }
    }

    let released = false;
    return () => {
        if (released) {
            return;
        }
        released = true;
        commandListenerRefs = Math.max(0, commandListenerRefs - 1);
        if (commandListenerRefs === 0 && commandListenerBound) {
            boundCleanup?.();
            boundCleanup = null;
            commandListenerBound = false;
        }
    };
}

export function createCopyControl(
    targetId: string,
    options: { ariaLabel: string; visibleText?: string },
): HTMLSpanElement {
    const wrap = document.createElement("span");
    wrap.className = "sitools-copy";

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sitools-copy-btn";
    btn.setAttribute("command", "--copy");
    btn.setAttribute("commandfor", targetId);

    if (options.visibleText) {
        btn.innerHTML = `${COPY_ICON_SVG}${CHECK_ICON_SVG}`;
        const label = document.createElement("span");
        label.textContent = options.visibleText;
        btn.append(label);
    }
    else {
        btn.setAttribute("aria-label", options.ariaLabel);
        btn.title = options.ariaLabel;
        btn.innerHTML = `${COPY_ICON_SVG}${CHECK_ICON_SVG}`;
    }

    const tip = document.createElement("span");
    tip.className = "sitools-copy-tip";
    tip.setAttribute("role", "status");

    wrap.append(btn, tip);
    return wrap;
}

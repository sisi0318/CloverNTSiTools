import type { RichUiColorTokenObject } from "./types";

/**
 * 手机 QQ QUI Design Token 到 CSS 变量映射。
 * 统一使用 CSS 自定义属性，使 NTQQ 切换浅色/深色主题时已渲染的 RichUI 卡片自动同步变色。
 */
export const RICHUI_TOKEN_CSS = `
.sitools-rui-root {
    --rui-bubble-guest: var(--bg_top_light, #ffffff);
    --rui-bubble-guest-text-primary: var(--text_primary, #1a1c20);
    --rui-bubble-guest-text-secondary: var(--text_secondary, #8c8c8c);
    --rui-text-primary: var(--text_primary, #1a1c20);
    --rui-text-secondary: var(--text_secondary, #8c8c8c);
    --rui-text-allwhite-primary: #ffffff;
    --rui-fill-standard-primary: #f5f6f8;
    --rui-fill-standard-secondary: #eaecf0;
    --rui-border-light: rgba(0, 0, 0, 0.06);
    --rui-border-standard: rgba(0, 0, 0, 0.12);
    --rui-brand-standard: #0099ff;
    --rui-bg-mask-safearea-35: rgba(0, 0, 0, 0.35);
    --rui-button-bg-primary-default: #0099ff;
    --rui-button-bg-primary-pressed: #0085e0;
    --rui-button-text-primary-default: #ffffff;
    --rui-button-bg-secondary-default: #f2f3f5;
    --rui-button-bg-secondary-pressed: #e5e7eb;
    --rui-button-border-secondary-default: rgba(0, 0, 0, 0.12);
    --rui-button-border-secondary-pressed: rgba(0, 0, 0, 0.18);
    --rui-button-text-secondary-default: #1a1c20;
    --rui-button-bg-secondary-disable: #f5f6f8;
    --rui-button-border-secondary-disable: rgba(0, 0, 0, 0.08);
    --rui-button-text-secondary-disable: #b0b5bd;
    --rui-card-shadow: 0 2px 10px rgba(0, 0, 0, 0.055), 0 1px 2px rgba(0, 0, 0, 0.04);
    --rui-card-ring: rgba(0, 0, 0, 0.06);
    --rui-chip-subtle-bg: rgba(0, 0, 0, 0.04);
}

body[q-theme="dark"] .sitools-rui-root,
body.q-theme-tokens-dark .sitools-rui-root,
html[theme="dark"] .sitools-rui-root {
    --rui-bubble-guest: var(--bg_top_light, #26262a);
    --rui-bubble-guest-text-primary: var(--text_primary, rgba(255, 255, 255, 0.92));
    --rui-bubble-guest-text-secondary: var(--text_secondary, rgba(255, 255, 255, 0.56));
    --rui-text-primary: var(--text_primary, rgba(255, 255, 255, 0.92));
    --rui-text-secondary: var(--text_secondary, rgba(255, 255, 255, 0.56));
    --rui-text-allwhite-primary: #ffffff;
    --rui-fill-standard-primary: rgba(255, 255, 255, 0.08);
    --rui-fill-standard-secondary: rgba(255, 255, 255, 0.14);
    --rui-border-light: rgba(255, 255, 255, 0.08);
    --rui-border-standard: rgba(255, 255, 255, 0.16);
    --rui-brand-standard: #29a8ff;
    --rui-bg-mask-safearea-35: rgba(0, 0, 0, 0.48);
    --rui-button-bg-primary-default: #0099ff;
    --rui-button-bg-primary-pressed: #0085e0;
    --rui-button-text-primary-default: #ffffff;
    --rui-button-bg-secondary-default: rgba(255, 255, 255, 0.1);
    --rui-button-bg-secondary-pressed: rgba(255, 255, 255, 0.16);
    --rui-button-border-secondary-default: rgba(255, 255, 255, 0.14);
    --rui-button-border-secondary-pressed: rgba(255, 255, 255, 0.22);
    --rui-button-text-secondary-default: rgba(255, 255, 255, 0.9);
    --rui-button-bg-secondary-disable: rgba(255, 255, 255, 0.06);
    --rui-button-border-secondary-disable: rgba(255, 255, 255, 0.09);
    --rui-button-text-secondary-disable: rgba(255, 255, 255, 0.36);
    --rui-card-shadow: 0 4px 16px rgba(0, 0, 0, 0.34);
    --rui-card-ring: rgba(255, 255, 255, 0.08);
    --rui-chip-subtle-bg: rgba(255, 255, 255, 0.08);
}
`;

const TOKEN_CSS_VAR_MAP: Record<string, string> = {
    bubble_guest: "var(--rui-bubble-guest)",
    bubble_guest_text_primary: "var(--rui-bubble-guest-text-primary)",
    bubble_guest_text_secondary: "var(--rui-bubble-guest-text-secondary)",
    text_primary: "var(--rui-text-primary)",
    text_secondary: "var(--rui-text-secondary)",
    icon_primary: "var(--rui-text-primary)",
    icon_secondary: "var(--rui-text-secondary)",
    text_allwhite_primary: "var(--rui-text-allwhite-primary)",
    fill_standard_primary: "var(--rui-fill-standard-primary)",
    fill_standard_secondary: "var(--rui-fill-standard-secondary)",
    border_light: "var(--rui-border-light)",
    border_standard: "var(--rui-border-standard)",
    brand_standard: "var(--rui-brand-standard)",
    bg_mask_safearea_35: "var(--rui-bg-mask-safearea-35)",
    button_bg_primary_default: "var(--rui-button-bg-primary-default)",
    button_bg_primary_pressed: "var(--rui-button-bg-primary-pressed)",
    button_text_primary_default: "var(--rui-button-text-primary-default)",
    button_bg_secondary_default: "var(--rui-button-bg-secondary-default)",
    button_bg_secondary_pressed: "var(--rui-button-bg-secondary-pressed)",
    button_border_secondary_default: "var(--rui-button-border-secondary-default)",
    button_border_secondary_pressed: "var(--rui-button-border-secondary-pressed)",
    button_text_secondary_default: "var(--rui-button-text-secondary-default)",
    button_bg_secondary_disable: "var(--rui-button-bg-secondary-disable)",
    button_border_secondary_disable: "var(--rui-button-border-secondary-disable)",
    button_text_secondary_disable: "var(--rui-button-text-secondary-disable)",
    transparent: "transparent",
};

/**
 * 将 Android Color.parseColor 格式（#AARRGGBB / #RRGGBB / #RGB）转换为标准 CSS 颜色。
 * 注意：Android 8 位十六进制为 #AARRGGBB（Alpha 在前），与 CSS #RRGGBBAA 顺序相反！
 */
export function parseAndroidHexColor(hex: string): string | null {
    const raw = hex.trim();
    if (!raw.startsWith("#")) {
        return null;
    }
    const body = raw.slice(1);
    if (/^[0-9a-f]{3}$/i.test(body) || /^[0-9a-f]{6}$/i.test(body)) {
        return `#${body}`;
    }
    if (/^[0-9a-f]{8}$/i.test(body)) {
        const a = Number.parseInt(body.slice(0, 2), 16) / 255;
        const r = Number.parseInt(body.slice(2, 4), 16);
        const g = Number.parseInt(body.slice(4, 6), 16);
        const b = Number.parseInt(body.slice(6, 8), 16);
        const alphaStr = Number(a.toFixed(4)).toString();
        return `rgba(${r}, ${g}, ${b}, ${alphaStr})`;
    }
    return null;
}

export function isNtqqDarkTheme(): boolean {
    if (typeof document === "undefined") {
        return false;
    }
    const body = document.body;
    const html = document.documentElement;
    if (body) {
        if (
            body.getAttribute("q-theme") === "dark"
            || body.classList.contains("q-theme-tokens-dark")
            || body.classList.contains("dark")
        ) {
            return true;
        }
    }
    if (html && html.getAttribute("theme") === "dark") {
        return true;
    }
    return false;
}

/**
 * 将 RichUI 颜色值（Android 十六进制 / QUI Token 字符串 / `{ type, token }` 对象 / JSON 字符串）
 * 解析为可直接赋给 CSS 属性的颜色值。
 */
export function resolveRichUiColor(
    raw: string | RichUiColorTokenObject | null | undefined,
): string {
    if (!raw) {
        return "";
    }

    if (typeof raw === "object") {
        const type = typeof raw.type === "string" ? raw.type.trim() : "";
        const token = typeof raw.token === "string" ? raw.token.trim() : "";
        if (type && token) {
            const combined = `${type}_${token}`;
            if (Object.hasOwn(TOKEN_CSS_VAR_MAP, combined)) {
                return TOKEN_CSS_VAR_MAP[combined]!;
            }
        }
        if (token && Object.hasOwn(TOKEN_CSS_VAR_MAP, token)) {
            return TOKEN_CSS_VAR_MAP[token]!;
        }
        return "";
    }

    const trimmed = raw.trim();
    if (!trimmed) {
        return "";
    }

    if (trimmed.startsWith("#")) {
        if (trimmed.toUpperCase() === "#0A000000") {
            return "var(--rui-chip-subtle-bg)";
        }
        return parseAndroidHexColor(trimmed) ?? trimmed;
    }

    if (trimmed.startsWith("rgb(") || trimmed.startsWith("rgba(") || trimmed.startsWith("var(")) {
        return trimmed;
    }

    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
        try {
            const parsed = JSON.parse(trimmed) as RichUiColorTokenObject;
            return resolveRichUiColor(parsed);
        }
        catch {
            return "";
        }
    }

    if (Object.hasOwn(TOKEN_CSS_VAR_MAP, trimmed)) {
        return TOKEN_CSS_VAR_MAP[trimmed]!;
    }

    // 兼容 qui_common_xxx / qui_xxx 前缀
    const stripped = trimmed.replace(/^qui_(?:common_)?/, "");
    if (Object.hasOwn(TOKEN_CSS_VAR_MAP, stripped)) {
        return TOKEN_CSS_VAR_MAP[stripped]!;
    }

    return "";
}

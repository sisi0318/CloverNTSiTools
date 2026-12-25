export const ICON_MEMORY_CLOCK = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6.8"/><polyline points="10 6.2 10 10 12.8 11.8"/></svg>`;
export const ICON_GUESTBOOK = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 4.5h11.6a1.4 1.4 0 0 1 1.4 1.4v8.2a1.4 1.4 0 0 1-1.4 1.4H8l-3.6 2.3v-2.3H4.2a1.4 1.4 0 0 1-1.4-1.4V5.9a1.4 1.4 0 0 1 1.4-1.4z"/><line x1="6.4" y1="8.4" x2="13.6" y2="8.4"/><line x1="6.4" y1="11.4" x2="11.2" y2="11.4"/></svg>`;
export const ICON_TAPTAP = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 16.4s-5.8-3.4-5.8-7.5a3.4 3.4 0 0 1 5.8-2.4 3.4 3.4 0 0 1 5.8 2.4c0 4.1-5.8 7.5-5.8 7.5z"/></svg>`;
export const ICON_HASH_TAG = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><line x1="7.8" y1="3.8" x2="6" y2="16.2"/><line x1="14" y1="3.8" x2="12.2" y2="16.2"/><line x1="3.8" y1="7.6" x2="16.4" y2="7.6"/><line x1="3.4" y1="12.6" x2="16" y2="12.6"/></svg>`;
export const ICON_INTIMATE_HEART = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="M10 16.5c-4.4-2.8-6.8-5.3-6.8-8.3A3.8 3.8 0 0 1 10 5.7a3.8 3.8 0 0 1 6.8 2.5c0 3-2.4 5.5-6.8 8.3z"/></svg>`;
export const ICON_ALBUM = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="14" height="12" rx="2.2"/><circle cx="7.6" cy="8.2" r="1.3"/><path d="M3.4 13.8l3.7-3.4 2.7 2.5 2.4-2.2 4.4 4.1"/></svg>`;
export const ICON_AI_ENHANCE = `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.6l1.5 4.4 4.4 1.5-4.4 1.5-1.5 4.4L8 10 3.6 8.5 8 7l1.5-4.4z"/><path d="M15.4 12.8l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6.6-1.7z"/></svg>`;
export const ICON_COMPARE = `<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><line x1="10" y1="3" x2="10" y2="17"/><polyline points="6.5 7 3.5 10 6.5 13"/><polyline points="13.5 7 16.5 10 13.5 13"/></svg>`;
export const ICON_LOCK = `<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7.2" width="9" height="6.4" rx="1.6"/><path d="M5.4 7.2V5.3a2.6 2.6 0 0 1 5.2 0v1.9"/></svg>`;
export const ICON_SEARCH = `<svg viewBox="0 0 20 20" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="9.2" cy="9.2" r="5.5"/><line x1="13.3" y1="13.3" x2="16.8" y2="16.8"/></svg>`;

export interface IntimateSpaceTheme {
    color: string;
    softBg: string;
    labelFallback: string;
}

export function getIntimateSpaceTheme(spaceType: number): IntimateSpaceTheme {
    switch (spaceType) {
        case 0:
        case 5:
            return { color: "#F26596", softBg: "rgba(242, 101, 150, 0.14)", labelFallback: "情侣空间" };
        case 1:
        case 6:
            return { color: "#00A8F3", softBg: "rgba(0, 168, 243, 0.14)", labelFallback: "基友空间" };
        case 2:
        case 7:
            return { color: "#F59E0B", softBg: "rgba(245, 158, 11, 0.15)", labelFallback: "闺蜜空间" };
        case 3:
        case 8:
            return { color: "#8B7CFF", softBg: "rgba(139, 124, 255, 0.15)", labelFallback: "死党空间" };
        case 4:
            return { color: "#10B981", softBg: "rgba(16, 185, 129, 0.14)", labelFallback: "搭子空间" };
        default:
            return { color: "#6366F1", softBg: "rgba(99, 102, 241, 0.14)", labelFallback: "亲密空间" };
    }
}

export const TAPTAP_PRESETS: Array<{ tapType: number; tapName: string; desc: string }> = [
    { tapType: 1, tapName: "贴贴", desc: "给 Ta 发送一个贴贴" },
    { tapType: 2, tapName: "抱抱", desc: "隔空抱抱一下" },
    { tapType: 3, tapName: "摸摸头", desc: "温柔摸摸头" },
    { tapType: 4, tapName: "赞一个", desc: "给 Ta 点个大大的赞" },
];

export const QUICK_DISCOVER_TAGS = [
    "日常",
    "摄影",
    "美食",
    "二次元",
    "游戏",
    "旅行",
    "校园",
    "萌宠",
];

export const QZONE_EXT_CSS = `
/* ── 窗口壳体 / 顶栏 / 卡片 / 子栏 QQNT 毛玻璃质感升级 ── */
dialog.sitools-qzone-dialog {
    width: min(624px, calc(100vw - 36px));
    max-width: min(624px, calc(100vw - 36px));
}

.sitools-qz-shell {
    border-radius: 18px;
    -electron-corner-smoothing: 100%;
    box-shadow:
        0 24px 58px rgba(0, 0, 0, 0.22),
        0 4px 14px rgba(0, 0, 0, 0.08),
        inset 0 0.5px 0 var(--nt_border_white_2_80_2_alpha, rgba(255, 255, 255, 0.85));
}

body[q-theme="dark"] .sitools-qz-shell,
body.q-theme-tokens-dark .sitools-qz-shell {
    box-shadow:
        0 26px 62px rgba(0, 0, 0, 0.58),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.12);
}

.sitools-qz-topbar {
    padding: 12px 14px 11px 16px;
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 94%, transparent));
    backdrop-filter: blur(22px) saturate(165%);
    -webkit-backdrop-filter: blur(22px) saturate(165%);
}

body[q-theme="dark"] .sitools-qz-topbar,
body.q-theme-tokens-dark .sitools-qz-topbar {
    background: color-mix(in srgb, var(--bg_top_light, #1b222c) 94%, transparent);
}

.sitools-qz-tabs {
    border-radius: 11px;
    -electron-corner-smoothing: 100%;
    max-width: 100%;
    overflow-x: auto;
    scrollbar-width: none;
}

.sitools-qz-tabs::-webkit-scrollbar {
    display: none;
}

.sitools-qz-tab {
    height: 28px;
    padding: 0 10px;
    border-radius: 8px;
    -electron-corner-smoothing: 100%;
    font-size: 12.5px;
    flex-shrink: 0;
}

.sitools-qz-card,
.sitools-qz-contrib-row,
.sitools-qz-follow-row,
.sitools-qz-contrib-banner {
    border-radius: 14px;
    -electron-corner-smoothing: 100%;
    transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.14s ease, background-color 0.14s ease;
}

.sitools-qz-subtab {
    height: 30px;
    padding: 0 13px;
    border-radius: 999px;
    -electron-corner-smoothing: 100%;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.sitools-qz-subtab:active {
    transform: scale(0.96);
}

.sitools-qz-composer {
    background: var(--nt_bg_white_2_95_2_alpha, color-mix(in srgb, var(--bg_top_light, #ffffff) 94%, transparent));
    backdrop-filter: blur(22px) saturate(165%);
    -webkit-backdrop-filter: blur(22px) saturate(165%);
}

body[q-theme="dark"] .sitools-qz-composer,
body.q-theme-tokens-dark .sitools-qz-composer {
    background: color-mix(in srgb, var(--bg_top_light, #1b222c) 94%, transparent);
}

/* ── 话题标签胶囊（正文下方 & 正文内联） ── */
.sitools-qz-tag-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: -2px 0 10px;
}

.sitools-qz-tag-pill {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 24px;
    padding: 0 9px;
    border: 1px solid color-mix(in srgb, var(--brand_standard, #0099ff) 24%, transparent);
    border-radius: 999px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 10%, transparent);
    color: var(--brand_standard, #0088e6);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.1s ease;
}

.sitools-qz-tag-pill:hover {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 18%, transparent);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 45%, transparent);
}

.sitools-qz-tag-pill:active {
    transform: scale(0.96);
}

.sitools-qz-inline-tag {
    display: inline;
    padding: 0 2px;
    border: none;
    background: transparent;
    color: var(--brand_standard, #0088e6);
    font: inherit;
    font-weight: 500;
    cursor: pointer;
}

.sitools-qz-inline-tag:hover {
    text-decoration: underline;
}

/* ── 空间回忆 / 那年今日 ── */
.sitools-qz-filter-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 10px 14px 2px;
}

.sitools-qz-filter-pills {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
}

.sitools-qz-memory-group {
    display: flex;
    flex-direction: column;
    gap: 6px;
}

.sitools-qz-memory-stamp {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    align-self: flex-start;
    padding: 4px 11px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 11%, var(--bg_top_light, #ffffff));
    border: 1px solid color-mix(in srgb, var(--brand_standard, #0099ff) 22%, transparent);
    color: var(--brand_standard, #0088e6);
    font-size: 12px;
    font-weight: 600;
}

body[q-theme="dark"] .sitools-qz-memory-stamp,
body.q-theme-tokens-dark .sitools-qz-memory-stamp {
    background: color-mix(in srgb, var(--brand_standard, #38bdf8) 16%, #1b222c);
    border-color: color-mix(in srgb, var(--brand_standard, #38bdf8) 30%, transparent);
}

.sitools-qz-memory-album {
    background: var(--bg_top_light, #ffffff);
    border-radius: 14px;
    -electron-corner-smoothing: 100%;
    padding: 14px 16px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.06));
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
    display: flex;
    flex-direction: column;
    gap: 10px;
}

body[q-theme="dark"] .sitools-qz-memory-album,
body.q-theme-tokens-dark .sitools-qz-memory-album {
    background: var(--bg_top_light, #1b222c);
    border-color: rgba(255, 255, 255, 0.07);
}

.sitools-qz-memory-album__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
}

.sitools-qz-memory-album__title {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14.5px;
    font-weight: 600;
    color: var(--text_primary, #111827);
}

.sitools-qz-memory-album__desc {
    font-size: 12.5px;
    color: var(--text_secondary, #6b7280);
    line-height: 1.5;
}

/* ── 亲密空间（列表 / 空间主页 / 亲密相册） ── */
.sitools-qz-intimate-card {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    padding: 13px 15px;
    border-radius: 15px;
    -electron-corner-smoothing: 100%;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.06));
    background: var(--bg_top_light, #ffffff);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04);
    text-align: left;
    cursor: pointer;
    box-sizing: border-box;
    transition: transform 0.14s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.sitools-qz-intimate-card:hover {
    transform: translateY(-1px);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.08);
    border-color: color-mix(in srgb, var(--sitools-space-accent, #6366f1) 42%, transparent);
}

.sitools-qz-intimate-card:active {
    transform: scale(0.99);
}

body[q-theme="dark"] .sitools-qz-intimate-card,
body.q-theme-tokens-dark .sitools-qz-intimate-card {
    background: var(--bg_top_light, #1b222c);
    border-color: rgba(255, 255, 255, 0.08);
    box-shadow: none;
}

.sitools-qz-avatar-stack {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
}

.sitools-qz-avatar-stack .sitools-qz-avatar {
    width: 40px;
    height: 40px;
    border: 2px solid var(--bg_top_light, #ffffff);
    box-sizing: border-box;
}

.sitools-qz-avatar-stack .sitools-qz-avatar + .sitools-qz-avatar {
    margin-left: -13px;
}

body[q-theme="dark"] .sitools-qz-avatar-stack .sitools-qz-avatar,
body.q-theme-tokens-dark .sitools-qz-avatar-stack .sitools-qz-avatar {
    border-color: var(--bg_top_light, #1b222c);
}

.sitools-qz-intimate-card__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.sitools-qz-intimate-card__top {
    display: flex;
    align-items: center;
    gap: 7px;
    min-width: 0;
}

.sitools-qz-intimate-card__name {
    font-size: 14.5px;
    font-weight: 700;
    color: var(--text_primary, #111827);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

body[q-theme="dark"] .sitools-qz-intimate-card__name,
body.q-theme-tokens-dark .sitools-qz-intimate-card__name {
    color: #eef2f7;
}

.sitools-qz-space-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    height: 20px;
    padding: 0 7px;
    border-radius: 999px;
    font-size: 11px;
    font-weight: 600;
    flex-shrink: 0;
}

.sitools-qz-intimate-card__sub {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--text_secondary, #6b7280);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-qz-intimate-hero {
    position: relative;
    margin: 12px 14px 4px;
    padding: 18px 18px 16px;
    border-radius: 18px;
    -electron-corner-smoothing: 100%;
    overflow: hidden;
    border: 1px solid rgba(255, 255, 255, 0.25);
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.12);
    background-size: cover;
    background-position: center;
    color: #ffffff;
}

.sitools-qz-intimate-hero__scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(
        135deg,
        color-mix(in srgb, var(--sitools-space-accent, #6366f1) 76%, #111827 24%),
        rgba(15, 23, 42, 0.62)
    );
    backdrop-filter: blur(4px);
    -webkit-backdrop-filter: blur(4px);
}

.sitools-qz-intimate-hero__inner {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 14px;
}

.sitools-qz-intimate-hero__info {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 5px;
}

.sitools-qz-intimate-hero__title {
    font-size: 17px;
    font-weight: 700;
    line-height: 22px;
    color: #ffffff;
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.25);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-qz-intimate-hero__meta {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.9);
}

.sitools-qz-hero-glass-pill {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 22px;
    padding: 0 9px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.2);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: 1px solid rgba(255, 255, 255, 0.26);
    font-size: 11.5px;
    font-weight: 600;
    color: #ffffff;
}

.sitools-qz-album-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    padding: 10px 14px 20px;
}

.sitools-qz-album-card {
    display: flex;
    flex-direction: column;
    border-radius: 14px;
    -electron-corner-smoothing: 100%;
    overflow: hidden;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.06));
    background: var(--bg_top_light, #ffffff);
    cursor: pointer;
    text-align: left;
    padding: 0;
    transition: transform 0.14s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.sitools-qz-album-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 10px 22px rgba(0, 0, 0, 0.09);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 36%, transparent);
}

body[q-theme="dark"] .sitools-qz-album-card,
body.q-theme-tokens-dark .sitools-qz-album-card {
    background: var(--bg_top_light, #1b222c);
    border-color: rgba(255, 255, 255, 0.08);
}

.sitools-qz-album-card__cover {
    position: relative;
    width: 100%;
    aspect-ratio: 4 / 3;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.06));
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--text_secondary, #9ca3af);
}

.sitools-qz-album-card__cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
}

.sitools-qz-album-card__count {
    position: absolute;
    right: 8px;
    bottom: 8px;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(15, 23, 42, 0.62);
    backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px);
    color: #ffffff;
    font-size: 11px;
    font-weight: 600;
}

.sitools-qz-album-card__meta {
    padding: 10px 12px 11px;
    display: flex;
    flex-direction: column;
    gap: 2px;
}

.sitools-qz-album-card__name {
    font-size: 13.5px;
    font-weight: 600;
    color: var(--text_primary, #111827);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

body[q-theme="dark"] .sitools-qz-album-card__name,
body.q-theme-tokens-dark .sitools-qz-album-card__name {
    color: #eef2f7;
}

.sitools-qz-album-card__sub {
    font-size: 11.5px;
    color: var(--text_secondary, #8c95a3);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-qz-photo-wall {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
    padding: 12px 14px 20px;
}

.sitools-qz-photo-wall .sitools-qz-media-item {
    position: relative;
    aspect-ratio: 1 / 1;
    border-radius: 10px;
    -electron-corner-smoothing: 100%;
    overflow: hidden;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.05));
    cursor: zoom-in;
}

.sitools-qz-photo-wall .sitools-qz-media-item img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    transition: transform 0.18s ease;
}

/* ── 留言板 & 贴贴 ── */
.sitools-qz-hero__actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
    flex-wrap: wrap;
}

.sitools-qz-pill-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 28px;
    padding: 0 11px;
    border-radius: 999px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.09));
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.04));
    color: var(--text_primary, #1f2937);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.sitools-qz-pill-btn:hover {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 12%, transparent);
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 38%, transparent);
    color: var(--brand_standard, #0099ff);
}

.sitools-qz-pill-btn:active {
    transform: scale(0.96);
}

.sitools-qz-pill-btn.is-accent {
    border-color: color-mix(in srgb, #f26596 38%, transparent);
    background: rgba(242, 101, 150, 0.12);
    color: #e14b80;
}

body[q-theme="dark"] .sitools-qz-pill-btn,
body.q-theme-tokens-dark .sitools-qz-pill-btn {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.12);
    color: #dbe4ef;
}

.sitools-qz-secret-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 36px;
    padding: 0 11px;
    border-radius: 18px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.1));
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.04));
    color: var(--text_secondary, #6b7280);
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
    transition: all 0.14s ease;
}

.sitools-qz-secret-btn.is-active {
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 45%, transparent);
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 14%, transparent);
    color: var(--brand_standard, #0099ff);
    font-weight: 600;
}

body[q-theme="dark"] .sitools-qz-secret-btn,
body.q-theme-tokens-dark .sitools-qz-secret-btn {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.12);
    color: #9ba8b8;
}

.sitools-qz-rank-badge {
    width: 24px;
    height: 24px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
    background: var(--fill_light_primary, rgba(0, 0, 0, 0.05));
    color: var(--text_secondary, #6b7280);
}

.sitools-qz-rank-badge--1 {
    background: linear-gradient(135deg, #fbbf24, #f59e0b);
    color: #ffffff;
}

.sitools-qz-rank-badge--2 {
    background: linear-gradient(135deg, #cbd5e1, #94a3b8);
    color: #ffffff;
}

.sitools-qz-rank-badge--3 {
    background: linear-gradient(135deg, #f59e6b, #d97706);
    color: #ffffff;
}

.sitools-qz-tap-count {
    font-size: 12px;
    font-weight: 600;
    color: #e14b80;
    font-variant-numeric: tabular-nums;
    flex-shrink: 0;
}

/* ── 话题广场搜索条 & 头部横幅 ── */
.sitools-qz-tag-search {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 14px 6px;
}

.sitools-qz-tag-search__box {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    padding: 0 12px;
    border-radius: 18px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.09));
    background: var(--bg_top_light, #ffffff);
    color: var(--text_secondary, #8c95a3);
    box-sizing: border-box;
    transition: border-color 0.14s ease, box-shadow 0.14s ease;
}

.sitools-qz-tag-search__box:focus-within {
    border-color: var(--brand_standard, #0099ff);
    box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand_standard, #0099ff) 14%, transparent);
}

body[q-theme="dark"] .sitools-qz-tag-search__box,
body.q-theme-tokens-dark .sitools-qz-tag-search__box {
    background: rgba(255, 255, 255, 0.07);
    border-color: rgba(255, 255, 255, 0.12);
}

.sitools-qz-tag-search__input {
    flex: 1;
    border: none;
    background: transparent;
    color: var(--text_primary, #111827);
    font-size: 13px;
    outline: none;
    min-width: 0;
}

body[q-theme="dark"] .sitools-qz-tag-search__input,
body.q-theme-tokens-dark .sitools-qz-tag-search__input {
    color: #eef2f7;
}

.sitools-qz-tag-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 4px 14px 8px;
}

/* ── 媒体灯箱毛玻璃胶囊 & AI 超分增强按钮 ── */
.sitools-qz-lightbox {
    background: rgba(9, 13, 22, 0.86);
    backdrop-filter: blur(18px) saturate(140%);
    -webkit-backdrop-filter: blur(18px) saturate(140%);
    animation: sitools-qz-fade-in 0.15s ease;
}

.sitools-qz-lightbox__top-left {
    display: inline-flex;
    align-items: center;
    gap: 8px;
}

.sitools-qz-lightbox__counter {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 30px;
    padding: 0 12px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.14);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border: 1px solid rgba(255, 255, 255, 0.18);
    color: rgba(255, 255, 255, 0.94);
    font-size: 12.5px;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
}

.sitools-qz-lightbox__sr-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    height: 28px;
    padding: 0 11px;
    border-radius: 999px;
    background: linear-gradient(135deg, rgba(16, 185, 129, 0.86), rgba(6, 182, 212, 0.86));
    border: 1px solid rgba(255, 255, 255, 0.3);
    color: #ffffff;
    font-size: 11.5px;
    font-weight: 600;
    box-shadow: 0 4px 14px rgba(16, 185, 129, 0.35);
}

.sitools-qz-lightbox__btn,
.sitools-qz-lightbox__nav {
    background: rgba(255, 255, 255, 0.14);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border: 1px solid rgba(255, 255, 255, 0.18);
    transition: background-color 0.14s ease, transform 0.12s ease;
}

.sitools-qz-lightbox__btn:active,
.sitools-qz-lightbox__nav:active {
    transform: scale(0.92);
}

.sitools-qz-lightbox__nav:active {
    transform: translateY(-50%) scale(0.92);
}

.sitools-qz-lightbox__bottom {
    padding: 5px 6px;
    border-radius: 999px;
    max-width: calc(100% - 24px);
    flex-wrap: wrap;
    justify-content: center;
    background: rgba(20, 24, 34, 0.72);
    backdrop-filter: blur(22px) saturate(160%);
    -webkit-backdrop-filter: blur(22px) saturate(160%);
    border: 1px solid rgba(255, 255, 255, 0.16);
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.42);
    gap: 5px;
}

.sitools-qz-lightbox__pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    height: 31px;
    padding: 0 12px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.12);
    color: #ffffff;
    font-size: 12.5px;
    font-weight: 500;
    white-space: nowrap;
    transition: background-color 0.14s ease, transform 0.1s ease, opacity 0.14s ease;
}

.sitools-qz-lightbox__pill:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.24);
}

.sitools-qz-lightbox__pill:disabled {
    opacity: 0.65;
    cursor: wait;
}

.sitools-qz-lightbox__pill--ai {
    background: linear-gradient(135deg, #3b82f6, #8b5cf6);
    box-shadow: 0 4px 14px rgba(99, 102, 241, 0.4);
}

.sitools-qz-lightbox__pill--ai:hover:not(:disabled) {
    background: linear-gradient(135deg, #2563eb, #7c3aed);
}

.sitools-qz-lightbox__pill--active {
    background: rgba(16, 185, 129, 0.85);
}

.sitools-qz-lightbox__pill--active:hover:not(:disabled) {
    background: rgba(16, 185, 129, 0.96);
}

/* ── 侧边栏「空间」入口 3 态指示 & 右键快捷菜单 & 窄窗顶栏自适应 ── */
.nav-item[data-sitools-qzone-native="1"] {
    position: relative;
}

.nav-item[data-sitools-qzone-native="1"][data-sitools-qzone-state="minimized"]::after,
.sitools-qzone-nav-btn[data-sitools-qzone-state="minimized"]::after {
    content: "";
    position: absolute;
    right: 5px;
    bottom: 5px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--brand_standard, #0099ff);
    box-shadow: 0 0 0 2px var(--bg_nav_light, var(--bg_top_light, #ffffff));
    pointer-events: none;
    z-index: 3;
}

body[q-theme="dark"] .nav-item[data-sitools-qzone-native="1"][data-sitools-qzone-state="minimized"]::after,
body.q-theme-tokens-dark .nav-item[data-sitools-qzone-native="1"][data-sitools-qzone-state="minimized"]::after,
body[q-theme="dark"] .sitools-qzone-nav-btn[data-sitools-qzone-state="minimized"]::after,
body.q-theme-tokens-dark .sitools-qzone-nav-btn[data-sitools-qzone-state="minimized"]::after {
    box-shadow: 0 0 0 2px var(--bg_nav_light, #1b222c);
}

.sitools-qz-entry-menu {
    position: fixed;
    z-index: 2147483645;
    width: 246px;
    padding: 8px;
    border-radius: 14px;
    -electron-corner-smoothing: 100%;
    background: var(--nt_bg_white_2_95_2_alpha, rgba(255, 255, 255, 0.94));
    backdrop-filter: blur(26px) saturate(180%);
    -webkit-backdrop-filter: blur(26px) saturate(180%);
    border: 1px solid var(--border_primary, rgba(0, 0, 0, 0.08));
    box-shadow:
        0 18px 42px rgba(0, 0, 0, 0.18),
        0 3px 10px rgba(0, 0, 0, 0.07),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.78);
    display: flex;
    flex-direction: column;
    gap: 4px;
    color: var(--text_primary, #111827);
    font-family: inherit;
    user-select: none;
    transform-origin: left top;
    animation: sitools-qz-entry-menu-in 0.14s cubic-bezier(0.2, 0.85, 0.3, 1);
}

body[q-theme="dark"] .sitools-qz-entry-menu,
body.q-theme-tokens-dark .sitools-qz-entry-menu {
    background: rgba(27, 34, 44, 0.94);
    border-color: rgba(255, 255, 255, 0.12);
    color: var(--text_primary, #eef2f7);
    box-shadow:
        0 20px 46px rgba(0, 0, 0, 0.56),
        inset 0 0.5px 0 rgba(255, 255, 255, 0.1);
}

@keyframes sitools-qz-entry-menu-in {
    from {
        opacity: 0;
        transform: translateX(-4px) scale(0.96);
    }
    to {
        opacity: 1;
        transform: translateX(0) scale(1);
    }
}

.sitools-qz-entry-menu__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 2px 6px 5px;
    font-size: 11.5px;
    font-weight: 600;
    color: var(--text_secondary, #6b7280);
}

.sitools-qz-entry-kbd {
    display: inline-flex;
    align-items: center;
    height: 18px;
    padding: 0 5px;
    border-radius: 5px;
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
    color: var(--text_secondary, #6b7280);
    font-size: 10.5px;
    font-weight: 500;
    line-height: 1;
    letter-spacing: 0.01em;
}

body[q-theme="dark"] .sitools-qz-entry-kbd,
body.q-theme-tokens-dark .sitools-qz-entry-kbd {
    background: rgba(255, 255, 255, 0.09);
    color: #9ca3af;
}

.sitools-qz-entry-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px;
    padding-bottom: 2px;
}

.sitools-qz-entry-tile {
    display: flex;
    align-items: center;
    gap: 7px;
    height: 36px;
    padding: 0 10px;
    border: 1px solid var(--border_light, rgba(0, 0, 0, 0.06));
    border-radius: 10px;
    -electron-corner-smoothing: 100%;
    background: color-mix(in srgb, var(--bg_bottom_standard, #f4f5f7) 82%, transparent);
    color: var(--text_primary, #1f2937);
    font-size: 12.5px;
    font-weight: 500;
    cursor: pointer;
    transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease, transform 0.1s ease;
}

.sitools-qz-entry-tile:hover {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 11%, var(--bg_top_light, #ffffff));
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 32%, transparent);
    color: var(--brand_standard, #0088e6);
}

.sitools-qz-entry-tile:active {
    transform: scale(0.97);
}

.sitools-qz-entry-tile.is-active {
    background: color-mix(in srgb, var(--brand_standard, #0099ff) 14%, var(--bg_top_light, #ffffff));
    border-color: color-mix(in srgb, var(--brand_standard, #0099ff) 44%, transparent);
    color: var(--brand_standard, #0088e6);
    font-weight: 600;
}

body[q-theme="dark"] .sitools-qz-entry-tile,
body.q-theme-tokens-dark .sitools-qz-entry-tile {
    background: rgba(255, 255, 255, 0.055);
    border-color: rgba(255, 255, 255, 0.07);
    color: #e5e7eb;
}

body[q-theme="dark"] .sitools-qz-entry-tile:hover,
body.q-theme-tokens-dark .sitools-qz-entry-tile:hover,
body[q-theme="dark"] .sitools-qz-entry-tile.is-active,
body.q-theme-tokens-dark .sitools-qz-entry-tile.is-active {
    background: color-mix(in srgb, var(--brand_standard, #38bdf8) 18%, rgba(255, 255, 255, 0.04));
    border-color: color-mix(in srgb, var(--brand_standard, #38bdf8) 42%, transparent);
    color: #7dd3fc;
}

.sitools-qz-entry-tile__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    opacity: 0.9;
}

.sitools-qz-entry-tile__label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-qz-entry-menu__sep {
    height: 1px;
    margin: 3px 4px;
    background: var(--border_light, rgba(0, 0, 0, 0.07));
}

body[q-theme="dark"] .sitools-qz-entry-menu__sep,
body.q-theme-tokens-dark .sitools-qz-entry-menu__sep {
    background: rgba(255, 255, 255, 0.09);
}

.sitools-qz-entry-item {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 32px;
    padding: 0 8px;
    border: none;
    border-radius: 8px;
    -electron-corner-smoothing: 100%;
    background: transparent;
    color: inherit;
    font-size: 12.5px;
    font-weight: 500;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.12s ease, color 0.12s ease;
}

.sitools-qz-entry-item:hover {
    background: var(--overlay_hover, rgba(0, 0, 0, 0.06));
}

body[q-theme="dark"] .sitools-qz-entry-item:hover,
body.q-theme-tokens-dark .sitools-qz-entry-item:hover {
    background: rgba(255, 255, 255, 0.09);
}

.sitools-qz-entry-item--danger {
    color: #ef4444;
}

.sitools-qz-entry-item--danger:hover {
    background: rgba(239, 68, 68, 0.1);
}

.sitools-qz-entry-item__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    flex-shrink: 0;
    color: var(--icon_primary, #4b5563);
}

body[q-theme="dark"] .sitools-qz-entry-item__icon,
body.q-theme-tokens-dark .sitools-qz-entry-item__icon {
    color: #9ca3af;
}

.sitools-qz-entry-item--danger .sitools-qz-entry-item__icon {
    color: #ef4444;
}

.sitools-qz-entry-item__label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-qz-entry-item__tail {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    flex-shrink: 0;
    color: var(--text_secondary, #9ca3af);
}

dialog.sitools-qzone-dialog:focus {
    outline: none;
}

dialog.sitools-qzone-dialog[data-sitools-placement="bottom-right"] .sitools-qz-topbar {
    padding: 10px 10px 9px 12px;
    gap: 6px;
}

dialog.sitools-qzone-dialog[data-sitools-placement="bottom-right"] .sitools-qz-tab {
    padding: 0 7px;
    font-size: 12px;
}

dialog.sitools-qzone-dialog[data-sitools-placement="bottom-right"] .sitools-qz-topbar__actions {
    gap: 2px;
}

dialog.sitools-qzone-dialog[data-sitools-placement="bottom-right"] .sitools-qz-icon-btn {
    min-width: 28px;
    height: 28px;
    padding: 0 5px;
}
`;

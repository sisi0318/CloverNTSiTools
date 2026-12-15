import type {
    GitHubLinkTarget,
    GitHubPreviewData,
} from "../../shared";

import { siToolsApi } from "../bridge-client";
import { appendSafeMarkdown } from "./markdown-renderer";

export interface ExtractedGitHubLink {
    key: string;
    url: string;
    target: GitHubLinkTarget;
}

export interface LinkPreviewScanInput {
    text: string;
    hrefs: string[];
    enhanced: boolean;
}

export interface LinkPreviewCardDescriptor {
    key: string;
    render: (isLive: () => boolean) => HTMLElement;
}

export interface LinkPreviewProvider {
    id: string;
    scan: (input: LinkPreviewScanInput) => LinkPreviewCardDescriptor[];
}

export interface LinkPreviewCarousel {
    add: (card: HTMLElement) => void;
    dispose: () => void;
}

export const LINK_CARD_HEIGHT = 128;
const CARD_BOTTOM_GAP = 6;
const WHEEL_LOCK_MS = 420;
const INTERNAL_SCROLL_SELECTOR = ".sitools-github-card__description, [data-sitools-link-scroll]";

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const SHA_RE = /^[a-f\d]{7,40}$/i;
const TRAILING_PUNCT_RE = /[.,!?;:，。！？；：]+$/;

const STOP_WORDS = new Set([
    "new",
    "issues",
    "pulls",
    "projects",
    "settings",
    "actions",
    "discussions",
    "wiki",
    "security",
]);

const PULL_TABS = new Set([
    "checks",
    "commits",
    "conversation",
    "files",
    "reviews",
]);

const LANGUAGE_COLORS: Record<string, string> = {
    "C": "#555555",
    "C#": "#7355dd",
    "C++": "#f34b7d",
    "CSS": "#663399",
    "Dart": "#00B4AB",
    "Go": "#00ADD8",
    "GraphQL": "#e10098",
    "HTML": "#e34c26",
    "Java": "#b07219",
    "JavaScript": "#f1e05a",
    "JSON": "#292929",
    "Kotlin": "#A97BFF",
    "Lua": "#000080",
    "Makefile": "#427819",
    "Markdown": "#083fa1",
    "Objective-C": "#438eff",
    "PHP": "#4F5D95",
    "Python": "#3572A5",
    "Ruby": "#701516",
    "Rust": "#dea584",
    "Shell": "#89e051",
    "Swift": "#F05138",
    "TypeScript": "#3178c6",
    "Vue": "#41b883",
    "Jupyter Notebook": "#DA5B0B",
    "CMake": "#DA3434",
    "PowerShell": "#012456",
    "SCSS": "#c6538c",
    "SQL": "#e38c00",
    "YAML": "#cb171e",
    "Assembly": "#6E4C13",
    "Dockerfile": "#384d54",
    "Elixir": "#8847B9",
    "Erlang": "#B83998",
    "F#": "#b845fc",
    "Haskell": "#5e5086",
    "Julia": "#a270ba",
    "MATLAB": "#e16737",
    "OCaml": "#ef7a08",
    "Perl": "#0298c3",
    "R": "#198CE7",
    "Scala": "#c22d40",
    "Svelte": "#ff3e00",
    "Terraform": "#844FBA",
    "TeX": "#3D6117",
    "Vim Script": "#199f4b",
};

function languageColor(name: string): string {
    return LANGUAGE_COLORS[name] ?? "#8b949e";
}

type CardIconName =
    | "repo"
    | "issue"
    | "pull"
    | "release"
    | "commit"
    | "profile"
    | "star"
    | "fork"
    | "comments"
    | "external"
    | "refresh";

const ICON_PATHS: Record<CardIconName, string> = {
    repo: `<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z"/>`,
    issue: `<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="3"/>`,
    pull: `<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 9v12"/><path d="M18 9a9 9 0 0 0-9-9"/>`,
    release: `<path d="M11 5H6a2 2 0 0 0-2 2v5l9 9 7-7-9-9Z"/><circle cx="8" cy="8" r=".5" fill="currentColor"/>`,
    commit: `<circle cx="12" cy="12" r="3"/><path d="M3 12h6m6 0h6"/>`,
    profile: `<path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="10" cy="7" r="4"/><path d="M20 8v6m3-3h-6"/>`,
    star: `<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>`,
    fork: `<circle cx="6" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M6 9v6"/><path d="M18 3v8a4 4 0 0 1-4 4H9"/><path d="m12 12-3 3 3 3"/>`,
    comments: `<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>`,
    external: `<path d="M15 3h6v6"/><path d="m10 14 11-11"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>`,
    refresh: `<path d="M20 7v5h-5"/><path d="M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2"/>`,
};

export const LINK_PREVIEW_CARD_STYLES = `
[data-sitools-link-cards].sitools-link-card-carousel {
    position: relative;
    box-sizing: border-box;
    display: flex;
    width: 360px;
    max-width: calc(100vw - 32px);
    flex: 0 0 auto;
    height: var(--sitools-link-card-height, 128px);
    max-height: var(--sitools-link-card-height, 128px);
    min-width: 0;
    margin: 0;
    overflow: hidden;
    align-items: stretch;
}

[data-sitools-link-cards].sitools-link-card-carousel[data-multiple="true"] {
    width: 379px;
    padding-right: 19px;
}

.sitools-link-card-carousel__viewport {
    height: 100%;
    width: min(360px, 100%);
    max-width: 100%;
    flex: 0 0 min(360px, 100%);
    min-width: 0;
    overflow: hidden;
}

.sitools-link-card-carousel__page:not([hidden]) {
    height: 100%;
    width: min(360px, 100%);
    max-width: 100%;
    flex: 0 0 min(360px, 100%);
    min-width: 0;
}

.sitools-github-card {
    --sitools-card-radius: var(--tg-bubble-radius, 12px);
    box-sizing: border-box;
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    max-width: 100%;
    min-width: 0;
    height: 100%;
    max-height: var(--sitools-link-card-height, 128px);
    margin: 0;
    overflow: hidden;
    border: 1px solid var(--tg-bubble-other-border, var(--border_dark, rgba(128, 128, 128, 0.16))) !important;
    border-radius: var(--sitools-card-radius) !important;
    background: var(--tg-bubble-other-bg, var(--bg_top_light, var(--bubble_guest, #ffffff))) !important;
    box-shadow: var(--tg-bubble-shadow, 0 1px 3px rgba(0, 0, 0, 0.08));
    color: var(--tg-bubble-other-text, var(--text_primary, #222)) !important;
    font-family: "Cascadia Mono", Consolas, "Liberation Mono", monospace !important;
    font-size: 12px;
    line-height: 1.4;
    text-align: left;
    white-space: normal;
}

.sitools-github-card,
.sitools-github-card * {
    box-sizing: border-box;
    font-family: "Cascadia Mono", Consolas, "Liberation Mono", monospace !important;
}

[data-sitools-link-cards][data-owner="self"] .sitools-github-card {
    border-color: var(--tg-bubble-self-border, var(--border_dark, rgba(128, 128, 128, 0.16))) !important;
    background: var(--tg-bubble-self-bg, var(--bg_top_light, var(--bubble_guest, #ffffff))) !important;
    color: var(--tg-bubble-self-text, var(--text_primary, #222)) !important;
}

[data-sitools-link-cards][data-owner="self"] .sitools-github-card__footer {
    border-top-color: var(--tg-bubble-self-border, var(--border_dark, rgba(128, 128, 128, 0.14)));
    color: var(--tg-bubble-self-meta, var(--text_secondary, #777)) !important;
}

[data-sitools-link-cards][data-owner="self"] .sitools-github-card__source,
[data-sitools-link-cards][data-owner="self"] .sitools-github-card__refresh {
    color: var(--tg-bubble-self-meta, var(--text_secondary, #777)) !important;
}

.sitools-github-card__body {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 5px;
    min-width: 0;
    min-height: 0;
    padding: 9px 14px 6px;
    overflow: hidden;
}

.sitools-github-card__identity {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 9px;
    min-width: 0;
}

.sitools-github-card__avatar,
.sitools-github-card__avatar-fallback {
    display: inline-flex;
    flex: 0 0 21px;
    align-items: center;
    justify-content: center;
    width: 21px;
    height: 21px;
    overflow: hidden;
    border-radius: 6px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.1));
    color: var(--text_secondary, #777) !important;
    object-fit: cover;
    font-size: 10px;
}

.sitools-github-card__avatar--profile {
    flex-basis: 42px;
    width: 42px;
    height: 42px;
    border-radius: 10px;
}

.sitools-github-card__identity-text {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding-right: 27px;
}

.sitools-github-card__title {
    display: block;
    min-width: 0;
    overflow: hidden;
    color: inherit !important;
    font-size: 13px;
    font-weight: 700;
    line-height: 18px;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-github-card__title:hover {
    color: var(--text_link, var(--brand_standard, #0969da)) !important;
}

.sitools-github-card__repo-owner {
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    font-size: 12px;
    font-weight: 400;
}

.sitools-github-card__subtitle {
    overflow: hidden;
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    font-size: 11px;
    font-weight: 400;
    line-height: 15px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

[data-sitools-link-cards][data-owner="self"] .sitools-github-card__repo-owner,
[data-sitools-link-cards][data-owner="self"] .sitools-github-card__subtitle {
    color: var(--tg-bubble-self-meta, var(--text_secondary, #777)) !important;
}

.sitools-github-card__repo-name {
    color: inherit !important;
    font-weight: 700;
}

.sitools-github-card__heading,
.sitools-github-card__profile-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
}

.sitools-github-card__source {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    font-size: 11px;
    line-height: 15px;
}

.sitools-github-card__source-icon,
.sitools-github-card__metric-icon {
    display: block;
    flex: 0 0 14px;
    width: 14px;
    height: 14px;
}

.sitools-github-card__source-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-github-card__badge {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    max-width: 52%;
    min-height: 19px;
    padding: 1px 7px;
    overflow: hidden;
    border-radius: 5px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.1));
    color: var(--text_secondary, #777) !important;
    font-size: 10px;
    line-height: 15px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.sitools-github-card__badge--open {
    background: color-mix(in srgb, var(--tg-success, #4fae4e) 14%, transparent);
    color: var(--tg-success, #287d35) !important;
}

.sitools-github-card__badge--merged {
    background: color-mix(in srgb, var(--brand_standard, #8250df) 14%, transparent);
    color: var(--brand_standard, #8250df) !important;
}

.sitools-github-card__badge--closed {
    background: color-mix(in srgb, var(--tg-danger, #e55353) 13%, transparent);
    color: var(--tg-danger, #cf222e) !important;
}

.sitools-github-card__title--repo {
    display: block;
    font-size: 13.5px;
    line-height: 19px;
}

.sitools-github-card__description {
    flex: 0 1 auto;
    max-height: 34px;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior-y: contain;
    padding-right: 4px;
    color: var(--tg-bubble-other-meta, var(--text_primary_light, var(--text_secondary, #666))) !important;
    font-size: 11.5px;
    line-height: 17px;
    overflow-wrap: anywhere;
}

.sitools-github-card[data-kind="repo"] .sitools-github-card__description {
    max-height: 51px;
}

.sitools-github-card__description::-webkit-scrollbar {
    width: 4px;
    height: 4px;
}

.sitools-github-card__description::-webkit-scrollbar-button {
    display: none;
    width: 0;
    height: 0;
}

.sitools-github-card__description::-webkit-scrollbar-track {
    background: transparent;
}

.sitools-github-card__description::-webkit-scrollbar-thumb {
    border-radius: 999px;
    background: transparent;
}

.sitools-github-card__description:hover::-webkit-scrollbar-thumb {
    background: rgba(128, 128, 128, 0.36);
}

[data-sitools-link-cards][data-owner="self"] .sitools-github-card__description {
    color: var(--tg-bubble-self-meta, var(--text_primary_light, var(--text_secondary, #666))) !important;
}

.sitools-github-card__description > :first-child { margin-top: 0; }
.sitools-github-card__description > :last-child { margin-bottom: 0; }
.sitools-github-card__description p { margin: 0; }
.sitools-github-card__description p + p { margin-top: 3px; }
.sitools-github-card__description h1,
.sitools-github-card__description h2,
.sitools-github-card__description h3,
.sitools-github-card__description h4,
.sitools-github-card__description h5,
.sitools-github-card__description h6 {
    margin: 3px 0 2px;
    font-size: 11px;
    font-weight: 700;
    line-height: 1.4;
}
.sitools-github-card__description ul,
.sitools-github-card__description ol { margin: 2px 0; padding-left: 1.4em; }
.sitools-github-card__description li { margin: 0; }
.sitools-github-card__description blockquote {
    margin: 3px 0;
    padding-left: 7px;
    border-left: 2px solid var(--brand_standard, #3390ec);
    color: var(--text_secondary, #777) !important;
}
.sitools-github-card__description pre {
    margin: 3px 0;
    padding: 4px 6px;
    overflow: auto;
    border-radius: 5px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.08));
    white-space: pre-wrap;
    overflow-wrap: anywhere;
}
.sitools-github-card__description code {
    padding: 0 3px;
    border-radius: 3px;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.12));
    font-size: 0.94em;
}
.sitools-github-card__description pre code { padding: 0; background: transparent; }
.sitools-github-card__description table { display: block; max-width: 100%; overflow: auto; border-collapse: collapse; }
.sitools-github-card__description th,
.sitools-github-card__description td {
    padding: 2px 5px;
    border: 1px solid var(--border_dark, rgba(128, 128, 128, 0.18));
    text-align: left;
}
.sitools-github-card__description a {
    color: var(--text_link, var(--brand_standard, #0969da)) !important;
    text-decoration: none;
}
.sitools-github-card__description a:hover { text-decoration: underline; }

.sitools-github-card__footer {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
    min-height: 26px;
    margin: 0 13px;
    padding: 5px 0 6px;
    border-top: 1px solid var(--tg-bubble-other-border, var(--border_dark, rgba(128, 128, 128, 0.14)));
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    font-size: 10px;
    line-height: 14px;
}

.sitools-github-card__language-bar {
    display: flex;
    flex: 0 0 4px;
    width: 100%;
    min-height: 4px;
    overflow: hidden;
    background: var(--fill_standard_secondary, rgba(128, 128, 128, 0.12));
}

.sitools-github-card__language-segment {
    display: block;
    flex: 0 0 auto;
    height: 100%;
    min-width: 1px;
}

.sitools-github-card__footer-details,
.sitools-github-card__metrics {
    display: flex;
    flex: 0 1 auto;
    align-items: center;
    gap: 9px;
    min-width: 0;
    overflow: hidden;
}

.sitools-github-card__footer-details { flex: 1 1 auto; }
.sitools-github-card__metrics { flex: 0 0 auto; gap: 8px; }
.sitools-github-card__language,
.sitools-github-card__byline,
.sitools-github-card__date,
.sitools-github-card__footer-labels {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}
.sitools-github-card__byline { max-width: 92px; }
.sitools-github-card__date { flex: 0 0 auto; }
.sitools-github-card__metric {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 4px;
    white-space: nowrap;
}
.sitools-github-card__metric-icon { width: 13px; height: 13px; flex-basis: 13px; }
.sitools-github-card__metric--add .sitools-github-card__metric-icon,
.sitools-github-card__metric--delete .sitools-github-card__metric-icon { display: none; }
.sitools-github-card__metric--add { color: var(--tg-success, #4fae4e) !important; }
.sitools-github-card__metric--delete { color: var(--tg-danger, #e55353) !important; }
.sitools-github-card__footer-labels { max-width: 72px; }

.sitools-github-card__refresh {
    position: absolute;
    z-index: 2;
    top: 8px;
    right: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 23px;
    height: 23px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--tg-bubble-other-meta, var(--text_secondary, #777)) !important;
    cursor: pointer;
    transition: background-color 0.14s ease, color 0.14s ease;
}

.sitools-github-card__refresh:hover:not(:disabled) {
    background: var(--overlay_hover, rgba(128, 128, 128, 0.12));
    color: inherit !important;
}

.sitools-github-card__refresh:disabled { cursor: default; opacity: 0.55; }
.sitools-github-card[data-state="loading"] .sitools-github-card__refresh {
    animation: sitools-github-card-spin 1s linear infinite;
}
.sitools-github-card__refresh:focus-visible,
.sitools-link-card-carousel__dot:focus-visible {
    outline: 2px solid var(--brand_standard, #3390ec);
    outline-offset: 1px;
}

.sitools-github-card__message {
    padding: 14px 38px 14px 14px;
    color: var(--text_secondary, #777) !important;
    font-size: 11px;
    line-height: 1.5;
}

.sitools-link-card-carousel__pagination {
    position: absolute;
    z-index: 2;
    top: 0;
    right: 0;
    bottom: 0;
    display: flex;
    width: 16px;
    max-height: 100%;
    flex-direction: column;
    align-items: center;
    justify-content: safe center;
    gap: 1px;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-width: none;
}

.sitools-link-card-carousel__pagination[hidden] { display: none !important; }
.sitools-link-card-carousel__dot {
    display: inline-flex;
    flex: 0 0 14px;
    align-items: center;
    justify-content: center;
    width: 14px !important;
    height: 14px !important;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent !important;
    opacity: 1 !important;
    cursor: pointer;
}
.sitools-link-card-carousel__dot::before {
    display: block;
    width: 4px;
    height: 4px;
    border-radius: 50%;
    background: var(--text_secondary, #888);
    content: "";
    transition: width 0.14s ease, height 0.14s ease, background-color 0.14s ease;
}
.sitools-link-card-carousel__dot[data-active="true"]::before {
    width: 6px;
    height: 6px;
    background: var(--brand_standard, #3390ec);
}

@keyframes sitools-github-card-spin { to { transform: rotate(360deg); } }

[data-sitools-hide-native-preview="1"] .link-info,
[data-sitools-hide-native-preview="1"] .link-info__area,
[data-sitools-hide-native-preview="1"] .link-info__placeholder,
[data-sitools-hide-native-preview="1"] .link-info__content,
[data-sitools-hide-native-preview="1"] .link-info__loading {
    display: none !important;
    height: 0 !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
}
`;

function trimUrl(value: string): string {
    let result = value.replace(TRAILING_PUNCT_RE, "");
    while (
        result.endsWith(")")
        && (result.match(/\(/g)?.length ?? 0) < (result.match(/\)/g)?.length ?? 0)
    ) {
        result = result.slice(0, -1);
    }
    return result;
}

export function parseGitHubUrl(raw: string, enhanced = false): ExtractedGitHubLink | null {
    if (/(?:^|\/)\.{1,2}(?:\/|$)|%2e(?:%2e)?(?:\/|%2f|$)/i.test(raw)) {
        return null;
    }
    let candidate = raw;
    if (/^(?:www\.)?github\.com\//i.test(raw)) {
        if (!enhanced) {
            return null;
        }
        candidate = `https://${raw}`;
    }
    else if (
        enhanced
        && /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}(?:#\d{1,8}|@[a-f\d]{7,40})?$/.test(raw)
    ) {
        const issue = raw.match(/^([^#@]+)#(\d{1,8})$/);
        const commit = raw.match(/^([^#@]+)@([a-f\d]{7,40})$/i);
        const issuePath = issue ? `${issue[1]}/issues/${issue[2]}` : "";
        const commitPath = commit ? `${commit[1]}/commit/${commit[2]}` : "";
        candidate = `https://github.com/${issuePath || commitPath || raw}`;
    }
    else if (
        enhanced
        && /^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}\/(?:issues|pull|commit)\/[A-Za-z0-9._-]+$/i.test(raw)
    ) {
        candidate = `https://github.com/${raw}`;
    }

    let url: URL;
    try {
        url = new URL(candidate);
    }
    catch {
        return null;
    }
    if (!["http:", "https:"].includes(url.protocol)) {
        return null;
    }
    if (!["github.com", "www.github.com"].includes(url.hostname.toLowerCase())) {
        return null;
    }

    const parts = url.pathname
        .split("/")
        .filter(Boolean)
        .map(part => {
            try {
                return decodeURIComponent(part);
            }
            catch {
                return "";
            }
        });
    const owner = parts[0];
    if (!owner || !OWNER_RE.test(owner)) {
        return null;
    }
    if (parts.length === 1 && STOP_WORDS.has(owner.toLowerCase())) {
        return null;
    }
    if (parts.length === 2 && owner.toLowerCase() === "orgs" && OWNER_RE.test(parts[1] ?? "")) {
        const login = parts[1]!;
        return {
            key: `profile:${login.toLowerCase()}`,
            url: `https://github.com/orgs/${login}`,
            target: { kind: "profile", login },
        };
    }

    let target: GitHubLinkTarget;
    let publicPath = owner;
    if (parts.length === 1) {
        target = { kind: "profile", login: owner };
    }
    else {
        const repo = parts[1]?.replace(/\.git$/i, "");
        if (!repo || !REPO_RE.test(repo) || repo === "." || repo === "..") {
            return null;
        }
        publicPath = `${owner}/${repo}`;
        const section = parts[2]?.toLowerCase();
        if (parts.length === 2) {
            target = { kind: "repo", owner, repo };
        }
        else if (
            section === "issues"
            && parts.length === 4
            && /^\d{1,8}$/.test(parts[3] ?? "")
            && Number(parts[3]) > 0
        ) {
            target = { kind: "issue", owner, repo, number: Number(parts[3]) };
            publicPath += `/issues/${parts[3]}`;
        }
        else if (
            section === "pull"
            && /^\d{1,8}$/.test(parts[3] ?? "")
            && Number(parts[3]) > 0
            && (parts.length === 4 || (parts.length === 5 && PULL_TABS.has(parts[4]?.toLowerCase() ?? "")))
        ) {
            target = { kind: "pull", owner, repo, number: Number(parts[3]) };
            publicPath += `/pull/${parts[3]}`;
        }
        else if (section === "releases" && parts.length === 4 && parts[3] === "latest") {
            target = { kind: "release", owner, repo };
            publicPath += "/releases/latest";
        }
        else if (section === "releases" && parts[3] === "tag" && parts.length >= 5) {
            const tag = parts.slice(4).join("/");
            if (!tag || tag.length > 200 || /[\r\n\0]/.test(tag)) {
                return null;
            }
            target = { kind: "release", owner, repo, tag };
            publicPath += `/releases/tag/${parts.slice(4).map(p => encodeURIComponent(p)).join("/")}`;
        }
        else if (section === "commit" && SHA_RE.test(parts[3] ?? "")) {
            target = { kind: "commit", owner, repo, sha: parts[3]! };
            publicPath += `/commit/${parts[3]}`;
        }
        else {
            return null;
        }
    }

    return {
        key: `${target.kind}:${publicPath.toLowerCase()}`,
        url: `https://github.com/${publicPath}`,
        target,
    };
}

function findEnhancedCandidates(text: string): string[] {
    const candidates: string[] = [];
    for (const match of text.matchAll(/(?:^|[\s([<{])((?:www\.)?github\.com\/[^\s<>{}\[\]"']+)/gi)) {
        candidates.push(trimUrl(match[1]!));
    }
    for (const match of text.matchAll(
        /(?:^|[\s([<{])([A-Za-z0-9-]{1,39}\/[A-Za-z0-9_.-]{1,100}(?:#\d{1,8}|@[a-f\d]{7,40})?)(?=$|[\s),;!?，。！？；])/gi,
    )) {
        const value = match[1]!;
        const [repoPath, suffix] = value.split(/(?=[#@])/);
        const [ownerRaw, repoRaw] = (repoPath ?? "").split("/");
        const owner = (ownerRaw ?? "").toLowerCase();
        if (!owner || STOP_WORDS.has(owner)) {
            continue;
        }
        if (/\.[a-z\d]{1,8}$/i.test(repoRaw ?? "")) {
            continue;
        }
        if (!suffix) {
            candidates.push(value);
        }
        else if (suffix.startsWith("#")) {
            candidates.push(`${repoPath}/issues/${suffix.slice(1)}`);
        }
        else if (suffix.startsWith("@")) {
            candidates.push(`${repoPath}/commit/${suffix.slice(1)}`);
        }
    }
    return candidates;
}

export function extractGitHubLinks(
    text: string,
    hrefs: string[] = [],
    enhanced = false,
): ExtractedGitHubLink[] {
    const explicit: ExtractedGitHubLink[] = [];
    const pattern = /https?:\/\/(?:www\.)?github\.com\/[^\s<>{}\[\]"']+/gi;
    for (const href of hrefs) {
        const parsed = parseGitHubUrl(href);
        if (parsed) {
            explicit.push(parsed);
        }
    }
    for (const match of text.matchAll(pattern)) {
        const parsed = parseGitHubUrl(trimUrl(match[0]));
        if (parsed) {
            explicit.push(parsed);
        }
    }
    const candidates = enhanced
        ? [
            ...explicit,
            ...findEnhancedCandidates(text)
                .map(value => parseGitHubUrl(value, true))
                .filter((v): v is ExtractedGitHubLink => v !== null),
        ]
        : explicit;
    const seen = new Set<string>();
    return candidates
        .filter(item => {
            if (seen.has(item.key)) {
                return false;
            }
            seen.add(item.key);
            return true;
        })
        .slice(0, 6);
}

export function defineLinkPreviewProvider<T extends { key: string }>(
    id: string,
    extract: (input: LinkPreviewScanInput) => T[],
    render: (item: T, isLive: () => boolean) => HTMLElement,
): LinkPreviewProvider {
    return {
        id,
        scan(input) {
            return extract(input).map(item => ({
                key: `${id}:${item.key}`,
                render: isLive => render(item, isLive),
            }));
        },
    };
}

export function collectLinkPreviewCards(
    providers: LinkPreviewProvider[],
    input: LinkPreviewScanInput,
): LinkPreviewCardDescriptor[] {
    const cards: LinkPreviewCardDescriptor[] = [];
    const seen = new Set<string>();
    for (const provider of providers) {
        for (const card of provider.scan(input)) {
            if (!card.key || seen.has(card.key)) {
                continue;
            }
            seen.add(card.key);
            cards.push(card);
        }
    }
    return cards;
}

export function appendCardsToMessage(
    contentEl: HTMLElement,
    container: HTMLElement,
    options: { alignRight: boolean; pageHeight: number },
): () => void {
    const computed = contentEl.ownerDocument.defaultView?.getComputedStyle(contentEl);
    const previousPosition = contentEl.style.position;
    const previousPaddingBottom = contentEl.style.paddingBottom;
    const previousContainerPosition = container.style.position;
    const previousContainerBottom = container.style.bottom;
    const previousContainerLeft = container.style.left;
    const previousContainerRight = container.style.right;

    const position = computed?.position || contentEl.style.position;
    const computedPaddingBottom = Number.parseFloat(computed?.paddingBottom ?? "0") || 0;
    const inlinePaddingBottom = Number.parseFloat(contentEl.style.paddingBottom) || 0;
    const basePaddingBottom = contentEl.isConnected ? computedPaddingBottom : inlinePaddingBottom;

    if (!position || position === "static") {
        contentEl.style.position = "relative";
    }
    contentEl.style.paddingBottom = `${basePaddingBottom + options.pageHeight + CARD_BOTTOM_GAP}px`;
    container.style.position = "absolute";
    container.style.bottom = "0";
    container.style.left = options.alignRight ? "auto" : "0";
    container.style.right = options.alignRight ? "0" : "auto";
    contentEl.append(container);

    return () => {
        for (const img of container.querySelectorAll("img")) {
            img.removeAttribute("src");
        }
        container.remove();
        contentEl.style.position = previousPosition;
        contentEl.style.paddingBottom = previousPaddingBottom;
        container.style.position = previousContainerPosition;
        container.style.bottom = previousContainerBottom;
        container.style.left = previousContainerLeft;
        container.style.right = previousContainerRight;
    };
}

function updateActivePage(
    pages: HTMLElement[],
    dots: HTMLButtonElement[],
    activeIndex: number,
): void {
    pages.forEach((pageEl, index) => {
        const active = index === activeIndex;
        pageEl.hidden = !active;
        pageEl.dataset.active = String(active);
        pageEl.setAttribute("aria-hidden", String(!active));
    });
    dots.forEach((dot, index) => {
        const active = index === activeIndex;
        dot.dataset.active = String(active);
        dot.setAttribute("aria-selected", String(active));
        dot.setAttribute("aria-pressed", String(active));
        dot.setAttribute("aria-label", `第 ${index + 1} 张链接预览`);
    });
}

function canScrollInternally(target: EventTarget | null, deltaY: number): boolean {
    if (!(target instanceof Element)) {
        return false;
    }
    const scrollArea = target.closest(INTERNAL_SCROLL_SELECTOR);
    if (!scrollArea) {
        return false;
    }
    const maxScroll = scrollArea.scrollHeight - scrollArea.clientHeight;
    if (maxScroll <= 1) {
        return false;
    }
    return deltaY < 0 ? scrollArea.scrollTop > 1 : scrollArea.scrollTop < maxScroll - 1;
}

export function createLinkPreviewCarousel(container: HTMLElement): LinkPreviewCarousel {
    const doc = container.ownerDocument;
    const viewport = doc.createElement("div");
    viewport.className = "sitools-link-card-carousel__viewport";
    viewport.setAttribute("aria-label", "链接预览卡片");
    viewport.setAttribute("role", "region");

    const pagination = doc.createElement("div");
    pagination.className = "sitools-link-card-carousel__pagination";
    pagination.setAttribute("role", "tablist");
    pagination.setAttribute("aria-label", "选择链接预览");
    pagination.hidden = true;

    container.classList.add("sitools-link-card-carousel");
    container.style.setProperty("--sitools-link-card-height", `${LINK_CARD_HEIGHT}px`);
    container.replaceChildren(viewport, pagination);

    const pages: HTMLElement[] = [];
    const dots: HTMLButtonElement[] = [];
    let activeIndex = 0;
    let wheelLocked = false;
    let wheelTimer: ReturnType<typeof setTimeout> | null = null;

    const selectPage = (index: number): void => {
        const nextIndex = Math.max(0, Math.min(index, pages.length - 1));
        if (nextIndex === activeIndex || pages.length === 0) {
            return;
        }
        activeIndex = nextIndex;
        updateActivePage(pages, dots, activeIndex);
    };

    const handleWheel = (event: WheelEvent): void => {
        if (pages.length < 2 || event.deltaY === 0) {
            return;
        }
        if (canScrollInternally(event.target, event.deltaY)) {
            return;
        }
        const nextIndex = activeIndex + (event.deltaY > 0 ? 1 : -1);
        if (nextIndex < 0 || nextIndex >= pages.length) {
            return;
        }
        event.preventDefault();
        if (wheelLocked) {
            return;
        }
        wheelLocked = true;
        selectPage(nextIndex);
        if (wheelTimer) {
            clearTimeout(wheelTimer);
        }
        wheelTimer = setTimeout(() => {
            wheelLocked = false;
        }, WHEEL_LOCK_MS);
    };

    viewport.addEventListener("wheel", handleWheel, { passive: false });

    return {
        add(card: HTMLElement) {
            const index = pages.length;
            const pageEl = doc.createElement("div");
            pageEl.className = "sitools-link-card-carousel__page";
            pageEl.setAttribute("role", "tabpanel");
            pageEl.setAttribute("aria-label", `第 ${index + 1} 张链接预览`);
            pageEl.hidden = index !== activeIndex;
            pageEl.dataset.active = String(index === activeIndex);
            card.style.removeProperty("height");
            card.style.removeProperty("max-height");
            pageEl.append(card);
            pages.push(pageEl);
            viewport.append(pageEl);

            const dot = doc.createElement("button");
            dot.type = "button";
            dot.className = "sitools-link-card-carousel__dot";
            dot.setAttribute("role", "tab");
            dot.setAttribute("aria-label", `第 ${index + 1} 张链接预览`);
            dot.setAttribute("aria-pressed", "false");
            dot.addEventListener("click", () => selectPage(index));
            dots.push(dot);
            pagination.append(dot);

            pagination.hidden = dots.length < 2;
            container.dataset.multiple = String(dots.length > 1);
            updateActivePage(pages, dots, activeIndex);
        },
        dispose() {
            viewport.removeEventListener("wheel", handleWheel);
            if (wheelTimer) {
                clearTimeout(wheelTimer);
                wheelTimer = null;
            }
        },
    };
}

function createEl<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    text?: string,
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag);
    element.className = className;
    if (text) {
        element.textContent = text;
    }
    return element;
}

function appendIcon(parent: HTMLElement, name: CardIconName, className: string): void {
    const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    icon.setAttribute("class", className);
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("width", "14");
    icon.setAttribute("height", "14");
    icon.setAttribute("fill", "none");
    icon.setAttribute("stroke", "currentColor");
    icon.setAttribute("stroke-width", "1.75");
    icon.setAttribute("stroke-linecap", "round");
    icon.setAttribute("stroke-linejoin", "round");
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = ICON_PATHS[name];
    parent.append(icon);
}

function isSafeAvatarUrl(value: string): boolean {
    try {
        const url = new URL(value);
        return url.protocol === "https:"
            && (url.hostname === "avatars.githubusercontent.com"
                || url.hostname.endsWith(".githubusercontent.com"));
    }
    catch {
        return false;
    }
}

function compactCount(value: number): string {
    if (value >= 1e6) {
        return `${(value / 1e6).toFixed(1).replace(/\.0$/, "")}m`;
    }
    if (value >= 1e3) {
        return `${(value / 1e3).toFixed(1).replace(/\.0$/, "")}k`;
    }
    return String(value);
}

function metadataValue(
    data: GitHubPreviewData,
    name: "stars" | "forks" | "comments" | "additions" | "deletions" | "changedFiles" | "publicRepos" | "followers",
): string {
    switch (name) {
        case "stars":
            return data.details?.stars === undefined ? "" : compactCount(data.details.stars);
        case "forks":
            return data.details?.forks === undefined ? "" : compactCount(data.details.forks);
        case "comments":
            return data.details?.comments === undefined ? "" : compactCount(data.details.comments);
        case "additions":
            return data.details?.additions ? `+${compactCount(data.details.additions)}` : "";
        case "deletions":
            return data.details?.deletions ? `−${compactCount(data.details.deletions)}` : "";
        case "changedFiles":
            return data.details?.changedFiles ? compactCount(data.details.changedFiles) : "";
        case "publicRepos":
            return data.details?.publicRepos === undefined ? "" : compactCount(data.details.publicRepos);
        case "followers":
            return data.details?.followers === undefined ? "" : compactCount(data.details.followers);
    }
}

function relativeTime(value: string): string {
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) {
        return "";
    }
    const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1_000));
    if (seconds < 60) {
        return "刚刚";
    }
    if (seconds < 3_600) {
        return `${Math.floor(seconds / 60)} 分钟前`;
    }
    if (seconds < 86_400) {
        return `${Math.floor(seconds / 3_600)} 小时前`;
    }
    if (seconds < 2_592_000) {
        return `${Math.floor(seconds / 86_400)} 天前`;
    }
    const date = new Date(timestamp);
    return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
}

function appendAvatar(parent: HTMLElement, data: GitHubPreviewData, size: "small" | "profile" = "small"): void {
    if (!isSafeAvatarUrl(data.avatarUrl)) {
        const fallback = createEl(
            "span",
            "sitools-github-card__avatar-fallback",
            data.title.slice(0, 1).toUpperCase(),
        );
        fallback.setAttribute("aria-hidden", "true");
        parent.append(fallback);
        return;
    }
    const avatar = createEl("img", `sitools-github-card__avatar sitools-github-card__avatar--${size}`);
    avatar.src = data.avatarUrl;
    avatar.alt = "";
    avatar.loading = "lazy";
    avatar.referrerPolicy = "no-referrer";
    parent.append(avatar);
}

function makeBadge(label: string, kind: "open" | "merged" | "closed" | "draft" | "neutral"): HTMLSpanElement {
    return createEl("span", `sitools-github-card__badge sitools-github-card__badge--${kind}`, label);
}

function makeSourceLine(label: string, icon: CardIconName): HTMLDivElement {
    const line = createEl("div", "sitools-github-card__source");
    appendIcon(line, icon, "sitools-github-card__source-icon");
    const source = createEl("span", "sitools-github-card__source-text", label);
    source.title = label;
    line.append(source);
    return line;
}

function addLinkedTitle(parent: HTMLElement, data: GitHubPreviewData): void {
    const title = createEl("a", "sitools-github-card__title", data.title);
    title.href = data.url;
    title.target = "_blank";
    title.rel = "noopener noreferrer";
    title.title = data.title;
    title.setAttribute("aria-label", `在 GitHub 打开 ${data.title}`);
    parent.append(title);
}

function addDescription(parent: HTMLElement, data: GitHubPreviewData): void {
    if (!data.description || ["无正文", "暂无简介", "GitHub 用户"].includes(data.description)) {
        return;
    }
    const description = createEl("div", "sitools-github-card__description");
    description.setAttribute("data-sitools-link-scroll", "true");
    appendSafeMarkdown(description, data.description.trim());
    if (!description.childNodes.length) {
        description.textContent = data.description;
    }
    parent.append(description);
}

function issueStatus(data: GitHubPreviewData): { label: string; kind: "open" | "merged" | "closed" | "draft" } {
    if (data.details?.issueReason === "completed") {
        return { label: "Completed", kind: "merged" };
    }
    if (data.details?.issueReason === "not_planned") {
        return { label: "Not planned", kind: "closed" };
    }
    if (data.status === "已合并") {
        return { label: "Merged", kind: "merged" };
    }
    if (data.status === "草稿") {
        return { label: "Draft", kind: "draft" };
    }
    if (data.status === "已关闭") {
        return { label: "Closed", kind: "closed" };
    }
    return { label: "Open", kind: "open" };
}

function renderIdentity(identity: HTMLElement, data: GitHubPreviewData): void {
    identity.replaceChildren();
    const info = data.details;

    if (data.kind === "repo") {
        const ownerName = info?.author || data.title.split("/")[0] || data.title;
        appendAvatar(identity, { ...data, title: ownerName });
        const content = createEl("div", "sitools-github-card__identity-text");
        const title = createEl("a", "sitools-github-card__title sitools-github-card__title--repo");
        title.href = data.url;
        title.target = "_blank";
        title.rel = "noopener noreferrer";
        title.title = data.title;
        title.setAttribute("aria-label", `在 GitHub 打开 ${data.title}`);
        const [owner, repo] = data.title.split("/", 2);
        const ownerLabel = createEl("span", "sitools-github-card__repo-owner", owner || data.title);
        const separator = document.createTextNode(" / ");
        const repoLabel = createEl("strong", "sitools-github-card__repo-name", repo || "");
        title.append(ownerLabel, separator, repoLabel);
        content.append(title);
        identity.append(content);
        return;
    }

    if (data.kind === "profile") {
        appendAvatar(identity, data, "profile");
        const content = createEl("div", "sitools-github-card__identity-text");
        const heading = createEl("div", "sitools-github-card__profile-heading");
        addLinkedTitle(heading, data);
        if (info?.isOrg) {
            heading.append(makeBadge("组织", "neutral"));
        }
        content.append(heading, createEl("span", "sitools-github-card__subtitle", data.subtitle));
        identity.append(content);
        return;
    }

    const header = createEl("div", "sitools-github-card__heading");
    const sourceLine = makeSourceLine(data.subtitle.split(" · ")[0] ?? data.subtitle, data.kind);
    header.append(sourceLine);

    if (data.kind === "issue" || data.kind === "pull") {
        const status = issueStatus(data);
        header.append(makeBadge(status.label, status.kind));
    }
    else if (data.kind === "release") {
        const tag = info?.tag || data.subtitle.split(" · ").at(-1) || "Release";
        header.append(makeBadge(`${info?.latest ? "★ " : ""}${tag}`, info?.latest ? "open" : "neutral"));
    }
    else if (data.kind === "commit") {
        const sha = info?.sha || data.subtitle.split(" · ").at(-1) || "";
        header.append(makeBadge(sha.slice(0, 7), "neutral"));
    }

    const content = createEl("div", "sitools-github-card__identity-text");
    content.append(header);
    addLinkedTitle(content, data);
    identity.append(content);
}

function renderFooter(card: HTMLElement, data: GitHubPreviewData): void {
    const footer = createEl("div", "sitools-github-card__footer");
    const details = createEl("div", "sitools-github-card__footer-details");
    const author = data.details?.author;
    if (author && data.kind !== "repo" && data.kind !== "profile") {
        const byline = createEl("span", "sitools-github-card__byline", author);
        byline.title = author;
        details.append(byline);
    }

    const metrics = createEl("div", "sitools-github-card__metrics");
    const appendMetric = (
        icon: CardIconName,
        value: string,
        label: string,
        kind: "" | "add" | "delete" = "",
    ): void => {
        if (!value) {
            return;
        }
        const metric = createEl(
            "span",
            `sitools-github-card__metric${kind ? ` sitools-github-card__metric--${kind}` : ""}`,
        );
        appendIcon(metric, icon, "sitools-github-card__metric-icon");
        metric.append(createEl("span", "sitools-github-card__metric-value", value));
        metric.title = `${label} ${value}`;
        metrics.append(metric);
    };

    const labelsList = data.details?.labels ?? [];

    if (data.kind === "repo") {
        if (data.subtitle) {
            const language = createEl("span", "sitools-github-card__language", data.subtitle);
            language.title = data.subtitle;
            details.append(language);
        }
        appendMetric("star", metadataValue(data, "stars"), "Stars");
        appendMetric("fork", metadataValue(data, "forks"), "Forks");
    }
    else if (data.kind === "issue" || data.kind === "pull") {
        appendMetric("comments", metadataValue(data, "comments"), "评论");
        if (data.kind === "pull") {
            appendMetric("commit", metadataValue(data, "additions"), "新增", "add");
            appendMetric("commit", metadataValue(data, "deletions"), "删除", "delete");
        }
        if (labelsList.length > 0) {
            const labelsEl = createEl("span", "sitools-github-card__footer-labels", labelsList[0]);
            labelsEl.title = labelsList.join(", ");
            details.append(labelsEl);
        }
    }
    else if (data.kind === "release" || data.kind === "commit") {
        if (data.kind === "commit" && (metadataValue(data, "additions") || metadataValue(data, "deletions"))) {
            appendMetric("commit", metadataValue(data, "additions"), "新增", "add");
            appendMetric("commit", metadataValue(data, "deletions"), "删除", "delete");
        }
        appendMetric("comments", metadataValue(data, "changedFiles"), "变更文件");
    }
    else {
        appendMetric("repo", metadataValue(data, "publicRepos"), "公开仓库");
        appendMetric("profile", metadataValue(data, "followers"), "关注者");
    }

    const date = data.details?.date;
    if (date) {
        const time = createEl("time", "sitools-github-card__date", relativeTime(date));
        time.dateTime = date;
        time.title = new Date(date).toLocaleString();
        details.append(time);
    }

    footer.append(details, metrics);
    card.append(footer);

    const languages = data.kind === "repo"
        ? (data.details?.languages?.length
            ? data.details.languages
            : data.subtitle
                ? [{ name: data.subtitle, bytes: 1 }]
                : [])
        : [];

    if (languages.length > 0) {
        const languageBar = createEl("div", "sitools-github-card__language-bar");
        languageBar.setAttribute("role", "group");
        languageBar.setAttribute("aria-label", languages.map(l => l.name).join(", "));
        const maxBytes = Math.max(...languages.map(l => l.bytes));
        const relativeBytes = languages.map(l => l.bytes / maxBytes);
        const totalBytes = relativeBytes.reduce((sum, b) => sum + b, 0);
        languages.forEach((lang, index) => {
            const ratio = (relativeBytes[index]! / totalBytes) * 100;
            const segment = createEl("span", "sitools-github-card__language-segment");
            segment.dataset.language = lang.name;
            segment.style.width = `${ratio}%`;
            segment.style.backgroundColor = languageColor(lang.name);
            segment.title = `${lang.name} · ${ratio.toFixed(1)}%`;
            segment.setAttribute("aria-label", lang.name);
            languageBar.append(segment);
        });
        card.append(languageBar);
    }
}

export function renderGitHubCard(
    link: ExtractedGitHubLink,
    isLive: () => boolean,
): HTMLElement {
    const card = createEl("article", "sitools-github-card");
    const refreshButton = document.createElement("button");
    refreshButton.type = "button";
    refreshButton.className = "sitools-github-card__refresh";
    refreshButton.setAttribute("aria-label", "重新获取 GitHub 预览");
    refreshButton.title = "重新获取预览";
    appendIcon(refreshButton, "refresh", "sitools-github-card__icon");

    let requestGeneration = 0;

    const showMessage = (message: string, state: string): void => {
        card.dataset.state = state;
        card.replaceChildren(
            refreshButton,
            createEl("div", "sitools-github-card__message", message),
        );
    };

    const loadPreview = async (forceRefresh: boolean): Promise<void> => {
        const generation = ++requestGeneration;
        const preservePreview = forceRefresh && card.dataset.state === "ready";
        card.dataset.state = "loading";
        if (!preservePreview) {
            showMessage("正在读取 GitHub 预览…", "loading");
        }
        refreshButton.disabled = true;
        refreshButton.setAttribute("aria-label", "正在获取 GitHub 预览");
        refreshButton.title = "正在获取预览";

        try {
            const result = forceRefresh
                ? await siToolsApi.refreshGithubLink(link.target, link.url)
                : await siToolsApi.previewGithubLink(link.target, link.url);
            if (!isLive() || generation !== requestGeneration) {
                return;
            }
            if (result.status === "ok") {
                card.dataset.state = "ready";
                card.dataset.kind = result.data.kind;
                card.replaceChildren(refreshButton);
                const body = createEl("div", "sitools-github-card__body");
                const identity = createEl("div", "sitools-github-card__identity");
                body.append(identity);
                card.append(body);
                renderIdentity(identity, result.data);
                addDescription(body, result.data);
                renderFooter(card, result.data);
            }
            else if (result.status === "rate-limited") {
                showMessage("GitHub API 当前限流，普通链接仍可直接打开", "rate-limited");
            }
            else if (result.status === "not-found") {
                showMessage("GitHub API 返回 404，请检查链接路径或 Token 的仓库访问权限", "not-found");
            }
            else {
                showMessage("暂时无法生成预览", "error");
            }
        }
        catch {
            if (!isLive() || generation !== requestGeneration) {
                return;
            }
            showMessage("暂时无法生成预览", "error");
        }
        finally {
            if (isLive() && generation === requestGeneration) {
                refreshButton.disabled = false;
                refreshButton.setAttribute("aria-label", "重新获取 GitHub 预览");
                refreshButton.title = "重新获取预览";
            }
        }
    };

    refreshButton.addEventListener("click", () => {
        void loadPreview(true);
    });
    void loadPreview(false);
    return card;
}

export const defaultLinkPreviewProviders: LinkPreviewProvider[] = [
    defineLinkPreviewProvider(
        "github",
        ({ text, hrefs, enhanced }) => extractGitHubLinks(text, hrefs, enhanced),
        renderGitHubCard,
    ),
];

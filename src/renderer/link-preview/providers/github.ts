import type {
    GenericLinkPreviewCardData,
    GitHubLinkSettings,
    GitHubLinkTarget,
    GitHubPreviewData,
    LinkPreviewBadgeTone,
    LinkPreviewIconName,
} from "../../../shared";
import type {
    ExtractedLinkItem,
    LinkCardRenderHelpers,
    RendererLinkPreviewProvider,
} from "../types";

import { siToolsApi } from "../../bridge-client";
import { isSafeHttpsMediaUrl, trimUrlCandidate } from "../url-utils";

const OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const STRICT_SHORTHAND_OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}$/;
const SHA_RE = /^[a-f\d]{7,40}$/i;

const UNIT_DENOMINATOR_RE = /^(?:\d+(?:[a-z]{1,4})?|s|ms|us|ns|min|sec|hr|h|d|m|w|wk|mo|yr|px|dp|pt|hz|khz|mhz|ghz|fps|bps|kbps|mbps|gbps|kb|mb|gb|tb|b|v|a|ma|kw|mw|db|km|cm|mm|kg|mg|ml|l)$/i;

const MIME_SUBTYPES_BY_TYPE: Record<string, ReadonlySet<string>> = {
    text: new Set(["plain", "html", "css", "javascript", "xml", "csv", "markdown", "event-stream", "calendar", "rtf"]),
    application: new Set([
        "json",
        "xml",
        "pdf",
        "zip",
        "gzip",
        "octet-stream",
        "javascript",
        "wasm",
        "graphql",
        "x-www-form-urlencoded",
        "x-ndjson",
        "x-tar",
        "x-gzip",
        "x-7z-compressed",
        "x-rar-compressed",
        "ld+json",
        "problem+json",
    ]),
    image: new Set(["png", "jpeg", "jpg", "gif", "webp", "avif", "bmp", "tiff", "heic", "heif", "apng", "svg+xml", "x-icon"]),
    video: new Set(["mp4", "webm", "ogg", "quicktime", "x-matroska", "x-msvideo", "x-flv", "mp2t"]),
    audio: new Set(["mpeg", "mp4", "ogg", "wav", "aac", "flac", "webm", "opus", "midi"]),
    multipart: new Set(["form-data", "mixed", "alternative", "related", "byteranges"]),
    font: new Set(["woff", "woff2", "ttf", "otf", "collection"]),
};

const COMMON_SHORTHAND_EXCLUSIONS = new Set([
    "true/false",
    "false/true",
    "yes/no",
    "no/yes",
    "on/off",
    "off/on",
    "ok/err",
    "ok/error",
    "get/post",
    "get/set",
    "read/write",
    "in/out",
    "input/output",
    "up/down",
    "left/right",
    "top/bottom",
    "min/max",
    "start/end",
    "open/close",
    "add/remove",
    "push/pull",
    "import/export",
    "encode/decode",
    "sync/async",
    "client/server",
    "frontend/backend",
    "dev/prod",
    "debug/release",
    "alpha/beta",
    "dark/light",
    "light/dark",
    "cpu/gpu",
    "ram/rom",
    "ssd/hdd",
    "pc/mac",
    "win/mac",
    "win/linux",
    "windows/linux",
    "windows/macos",
    "mac/windows",
    "macos/windows",
    "linux/windows",
    "ios/android",
    "android/ios",
    "arm/x86",
    "arm64/x64",
    "x86/x64",
    "x64/arm64",
    "zh/en",
    "en/zh",
    "cn/en",
    "en/cn",
    "http/https",
    "tcp/ip",
    "tcp/udp",
    "udp/tcp",
    "ssl/tls",
    "tls/ssl",
    "ipv4/ipv6",
    "cr/lf",
    "lf/crlf",
    "utf-8/gbk",
    "ascii/utf-8",
    "js/ts",
    "ts/js",
    "html/css",
    "mp4/mkv",
    "png/jpg",
    "jpg/png",
    "png/webp",
    "webp/png",
    "h264/h265",
    "hevc/av1",
    "w/o",
    "n/a",
    "and/or",
    "his/her",
    "he/she",
    "src/main",
    "src/renderer",
    "src/shared",
    "src/index",
    "src/app",
    "src/utils",
    "src/components",
    "src/types",
    "dist/index",
    "bin/sh",
    "bin/bash",
    "usr/bin",
    "usr/local",
    "etc/hosts",
    "dev/null",
    "proc/self",
    "var/log",
]);

function isLikelyFalsePositiveShorthand(
    ownerRaw: string,
    repoRaw: string,
    hasSuffix: boolean,
): boolean {
    if (!STRICT_SHORTHAND_OWNER_RE.test(ownerRaw)) {
        return true;
    }
    if (!repoRaw || repoRaw === "." || repoRaw === "..") {
        return true;
    }
    if (hasSuffix) {
        return false;
    }
    const owner = ownerRaw.toLowerCase();
    const repo = repoRaw.toLowerCase();
    if (ownerRaw.length === 1 && repoRaw.length === 1) {
        return true;
    }
    // 纯数字仓库（日期、比分、版本号、HTTP/2、top/10 等）
    if (/^\d+$/.test(repoRaw)) {
        return true;
    }
    // 数值/规格配比（16G/512G、100MB/s、5V/2A、60Hz/120Hz、1080p/60fps 等）
    if (/^\d+(?:[a-z]{1,4})?$/i.test(ownerRaw) && UNIT_DENOMINATOR_RE.test(repoRaw)) {
        return true;
    }
    // 标准 MIME 类型（application/json、image/png、video/mp4 等）
    const mimeSet = MIME_SUBTYPES_BY_TYPE[owner];
    if (mimeSet && (mimeSet.has(repo) || (owner === "application" && (repo.startsWith("x-") || repo.startsWith("vnd."))))) {
        return true;
    }
    if (COMMON_SHORTHAND_EXCLUSIONS.has(`${owner}/${repo}`)) {
        return true;
    }
    return false;
}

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

function isSafeGitHubAvatarUrl(value: string): boolean {
    return isSafeHttpsMediaUrl(value, ["avatars.githubusercontent.com", "githubusercontent.com"]);
}

export function parseGitHubUrl(
    raw: string,
    enhanced = false,
): ExtractedLinkItem<GitHubLinkTarget> | null {
    if (/(?:^|\/)\.{1,2}(?:\/|$)|%2e(?:%2e)?(?:\/|%2f|$)/i.test(raw)) {
        return null;
    }
    let candidate = raw;
    let isShorthand = false;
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
        isShorthand = true;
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
        isShorthand = true;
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
            providerId: "github",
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
        providerId: "github",
        key: `${target.kind}:${publicPath.toLowerCase()}`,
        url: `https://github.com/${publicPath}`,
        target,
        ...(isShorthand ? { silentOnFailure: true } : {}),
    };
}

function findEnhancedCandidates(text: string): string[] {
    const candidates: string[] = [];
    for (const match of text.matchAll(/(?:^|[\s([<{])((?:www\.)?github\.com\/[^\s<>{}\[\]"']+)/gi)) {
        candidates.push(trimUrlCandidate(match[1]!));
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
        if (isLikelyFalsePositiveShorthand(ownerRaw ?? "", repoRaw ?? "", Boolean(suffix))) {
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

function metadataValue(
    data: GitHubPreviewData,
    name: "stars" | "forks" | "comments" | "additions" | "deletions" | "changedFiles" | "publicRepos" | "followers",
    compactCount: (v: number) => string,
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

function issueStatus(data: GitHubPreviewData): { label: string; tone: LinkPreviewBadgeTone } {
    if (data.details?.issueReason === "completed") {
        return { label: "Completed", tone: "merged" };
    }
    if (data.details?.issueReason === "not_planned") {
        return { label: "Not planned", tone: "closed" };
    }
    if (data.status === "已合并") {
        return { label: "Merged", tone: "merged" };
    }
    if (data.status === "草稿") {
        return { label: "Draft", tone: "draft" };
    }
    if (data.status === "已关闭") {
        return { label: "Closed", tone: "closed" };
    }
    return { label: "Open", tone: "open" };
}

function renderGitHubContent(
    card: HTMLElement,
    genericData: GenericLinkPreviewCardData,
    helpers: LinkCardRenderHelpers,
): void {
    const data = genericData.extra?.github as GitHubPreviewData | undefined;
    if (!data) {
        return;
    }

    const body = helpers.createEl("div", "sitools-link-card__body");
    const identity = helpers.createEl("div", "sitools-link-card__identity");
    body.append(identity);
    card.append(body);

    const info = data.details;

    if (data.kind === "repo") {
        const ownerName = info?.author || data.title.split("/")[0] || data.title;
        helpers.appendSafeAvatar(identity, data.avatarUrl, ownerName, "square", isSafeGitHubAvatarUrl, "github");
        const content = helpers.createEl("div", "sitools-link-card__identity-text");
        const title = helpers.createEl("a", "sitools-link-card__title sitools-link-card__title--repo");
        if (/^https?:\/\//i.test(data.url)) {
            title.href = data.url;
            title.target = "_blank";
            title.rel = "noopener noreferrer";
        }
        title.title = data.title;
        title.setAttribute("aria-label", `在 GitHub 打开 ${data.title}`);
        const [owner, repo] = data.title.split("/", 2);
        const ownerLabel = helpers.createEl("span", "sitools-link-card__repo-owner", owner || data.title);
        const separator = document.createTextNode(" / ");
        const repoLabel = helpers.createEl("strong", "sitools-link-card__repo-name", repo || "");
        title.append(ownerLabel, separator, repoLabel);
        content.append(title);
        identity.append(content);
    }
    else if (data.kind === "profile") {
        helpers.appendSafeAvatar(identity, data.avatarUrl, data.title, "profile", isSafeGitHubAvatarUrl, "github");
        const content = helpers.createEl("div", "sitools-link-card__identity-text");
        const heading = helpers.createEl("div", "sitools-link-card__profile-heading");
        helpers.addLinkedTitle(heading, data.title, data.url, `在 GitHub 打开 ${data.title}`);
        if (info?.isOrg) {
            heading.append(helpers.makeBadge("组织", "neutral"));
        }
        content.append(heading, helpers.createEl("span", "sitools-link-card__subtitle", data.subtitle));
        identity.append(content);
    }
    else {
        const header = helpers.createEl("div", "sitools-link-card__heading");
        const sourceLine = helpers.makeSourceLine(
            data.subtitle.split(" · ")[0] ?? data.subtitle,
            data.kind,
        );
        header.append(sourceLine);

        if (data.kind === "issue" || data.kind === "pull") {
            const status = issueStatus(data);
            header.append(helpers.makeBadge(status.label, status.tone));
        }
        else if (data.kind === "release") {
            const tag = info?.tag || data.subtitle.split(" · ").at(-1) || "Release";
            header.append(
                helpers.makeBadge(`${info?.latest ? "★ " : ""}${tag}`, info?.latest ? "open" : "neutral"),
            );
        }
        else if (data.kind === "commit") {
            const sha = info?.sha || data.subtitle.split(" · ").at(-1) || "";
            header.append(helpers.makeBadge(sha.slice(0, 7), "neutral"));
        }

        const content = helpers.createEl("div", "sitools-link-card__identity-text");
        content.append(header);
        helpers.addLinkedTitle(content, data.title, data.url, `在 GitHub 打开 ${data.title}`);
        identity.append(content);
    }

    if (data.description && !["无正文", "暂无简介", "GitHub 用户"].includes(data.description)) {
        helpers.addDescription(body, data.description, "markdown");
    }

    // Footer
    const footer = helpers.createEl("div", "sitools-link-card__footer");
    const details = helpers.createEl("div", "sitools-link-card__footer-details");
    const author = data.details?.author;
    if (author && data.kind !== "repo" && data.kind !== "profile") {
        const byline = helpers.createEl("span", "sitools-link-card__byline", author);
        byline.title = author;
        details.append(byline);
    }

    const metrics = helpers.createEl("div", "sitools-link-card__metrics");
    const appendMetric = (
        icon: LinkPreviewIconName,
        value: string,
        label: string,
        tone: "" | "add" | "delete" = "",
    ): void => {
        if (!value) {
            return;
        }
        const metric = helpers.createEl(
            "span",
            `sitools-link-card__metric${tone ? ` sitools-link-card__metric--${tone}` : ""}`,
        );
        helpers.appendIcon(metric, icon, "sitools-link-card__metric-icon");
        metric.append(helpers.createEl("span", "sitools-link-card__metric-value", value));
        metric.title = `${label} ${value}`;
        metrics.append(metric);
    };

    const labelsList = data.details?.labels ?? [];

    if (data.kind === "repo") {
        if (data.subtitle) {
            const language = helpers.createEl("span", "sitools-link-card__language", data.subtitle);
            language.title = data.subtitle;
            details.append(language);
        }
        appendMetric("star", metadataValue(data, "stars", helpers.compactCount), "Stars");
        appendMetric("fork", metadataValue(data, "forks", helpers.compactCount), "Forks");
    }
    else if (data.kind === "issue" || data.kind === "pull") {
        appendMetric("comments", metadataValue(data, "comments", helpers.compactCount), "评论");
        if (data.kind === "pull") {
            appendMetric("commit", metadataValue(data, "additions", helpers.compactCount), "新增", "add");
            appendMetric("commit", metadataValue(data, "deletions", helpers.compactCount), "删除", "delete");
        }
        if (labelsList.length > 0) {
            const labelsEl = helpers.createEl("span", "sitools-link-card__footer-labels", labelsList[0]);
            labelsEl.title = labelsList.join(", ");
            details.append(labelsEl);
        }
    }
    else if (data.kind === "release" || data.kind === "commit") {
        if (
            data.kind === "commit"
            && (metadataValue(data, "additions", helpers.compactCount)
                || metadataValue(data, "deletions", helpers.compactCount))
        ) {
            appendMetric("commit", metadataValue(data, "additions", helpers.compactCount), "新增", "add");
            appendMetric("commit", metadataValue(data, "deletions", helpers.compactCount), "删除", "delete");
        }
        appendMetric("comments", metadataValue(data, "changedFiles", helpers.compactCount), "变更文件");
    }
    else {
        appendMetric("repo", metadataValue(data, "publicRepos", helpers.compactCount), "公开仓库");
        appendMetric("profile", metadataValue(data, "followers", helpers.compactCount), "关注者");
    }

    const date = data.details?.date;
    if (date) {
        const time = helpers.createEl("time", "sitools-link-card__date", helpers.relativeTime(date));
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
        const languageBar = helpers.createEl("div", "sitools-link-card__accent-bar");
        languageBar.setAttribute("role", "group");
        languageBar.setAttribute("aria-label", languages.map(l => l.name).join(", "));
        const maxBytes = Math.max(...languages.map(l => l.bytes));
        const relativeBytes = languages.map(l => l.bytes / maxBytes);
        const totalBytes = relativeBytes.reduce((sum, b) => sum + b, 0);
        languages.forEach((lang, index) => {
            const ratio = (relativeBytes[index]! / totalBytes) * 100;
            const segment = helpers.createEl("span", "sitools-link-card__accent-segment");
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

let cachedSettings: GitHubLinkSettings | null = null;
let cachedSettingsAt = 0;
let inflightSettingsPromise: Promise<GitHubLinkSettings> | null = null;

async function fetchGitHubRuntimeOptions(): Promise<Record<string, unknown>> {
    if (cachedSettings && Date.now() - cachedSettingsAt < 2_000) {
        return { enhanced: cachedSettings.enhanced };
    }
    if (!inflightSettingsPromise) {
        inflightSettingsPromise = siToolsApi.getGithubLinkSettings()
            .then(settings => {
                cachedSettings = settings;
                cachedSettingsAt = Date.now();
                return settings;
            })
            .finally(() => {
                inflightSettingsPromise = null;
            });
    }
    const settings = await inflightSettingsPromise;
    return { enhanced: settings.enhanced };
}

export const githubLinkPreviewProvider: RendererLinkPreviewProvider<GitHubLinkTarget> = {
    id: "github",
    name: "GitHub",
    description: "仓库、Issue、PR、Release、Commit 与主页",
    defaultEnabled: true,
    loadingText: "正在读取 GitHub 预览…",
    notFoundText: "GitHub API 返回 404，请检查链接路径或 Token 的仓库访问权限",
    rateLimitedText: "GitHub API 当前限流，普通链接仍可直接打开",
    errorText: "暂时无法生成预览",
    isAllowedMediaUrl: isSafeGitHubAvatarUrl,

    matchesUrl(url, options) {
        return parseGitHubUrl(url, options?.enhanced === true) !== null;
    },

    extract({ text, explicitUrls, options }) {
        const enhanced = options?.enhanced === true;
        const explicit: ExtractedLinkItem<GitHubLinkTarget>[] = [];
        for (const url of explicitUrls) {
            const parsed = parseGitHubUrl(url, false);
            if (parsed) {
                explicit.push(parsed);
            }
        }
        const candidates = enhanced
            ? [
                ...explicit,
                ...findEnhancedCandidates(text)
                    .map(value => parseGitHubUrl(value, true))
                    .filter((item): item is ExtractedLinkItem<GitHubLinkTarget> => item !== null),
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
    },

    getRuntimeOptions: fetchGitHubRuntimeOptions,

    subscribeChanges(onChange) {
        return siToolsApi.subscribeGithubLinkSettings(latest => {
            cachedSettings = latest;
            cachedSettingsAt = Date.now();
            onChange();
        });
    },

    renderContent: renderGitHubContent,
};

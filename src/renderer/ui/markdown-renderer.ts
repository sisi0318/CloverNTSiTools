/**
 * 零依赖、纯 DOM 构建的安全 GFM Markdown 渲染器。
 * 全程仅使用 createElement / textContent，不使用 innerHTML，从根源杜绝 XSS。
 */

const MAX_SOURCE_LENGTH = 4_000;
const ALLOWED_LINK_URI = /^(?:https?|mailto):/i;

function normalizeSource(raw: string): string {
    return raw
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
        .replace(/\r\n?/g, "\n")
        .slice(0, MAX_SOURCE_LENGTH)
        .replace(/^(?:[ \t]*\n)+/, "")
        .replace(/(?:\n[ \t]*)+$/, "");
}

function createSafeLink(doc: Document, href: string, label: string): Node {
    const trimmed = href.trim();
    if (!ALLOWED_LINK_URI.test(trimmed)) {
        return doc.createTextNode(label || trimmed);
    }
    const a = doc.createElement("a");
    a.href = trimmed;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = label || trimmed;
    return a;
}

const INLINE_TOKEN_SOURCE
    = /(`+)([^`]+?)\1|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*([^*]+)\*\*|(?<![A-Za-z0-9])__([^_]+)__(?![A-Za-z0-9])|~~([^~]+)~~|\*([^*\n]+)\*|(?<![A-Za-z0-9])_([^_\n]+)_(?![A-Za-z0-9])|(https?:\/\/[^\s<>()[\]"']+)/.source;
const MAX_INLINE_TOKENS = 512;

function appendInline(parent: HTMLElement, text: string, depth = 0): void {
    const doc = parent.ownerDocument;
    if (depth > 4 || !text) {
        if (text) {
            parent.append(doc.createTextNode(text));
        }
        return;
    }

    // 每次调用必须使用独立 RegExp 实例，避免递归调用重置共享 `/g` 正则的 lastIndex 导致死循环与内存暴涨
    const tokenRe = new RegExp(INLINE_TOKEN_SOURCE, "g");
    let lastIndex = 0;
    let tokenCount = 0;
    let match: RegExpExecArray | null;

    while ((match = tokenRe.exec(text)) !== null) {
        if (tokenCount >= MAX_INLINE_TOKENS) {
            break;
        }
        tokenCount += 1;

        const matchStart = match.index;
        const matchEnd = matchStart + match[0].length;
        if (matchEnd <= matchStart) {
            tokenRe.lastIndex = matchStart + 1;
            continue;
        }

        if (matchStart > lastIndex) {
            parent.append(doc.createTextNode(text.slice(lastIndex, matchStart)));
        }

        if (match[2] !== undefined) {
            // `inline code`
            const code = doc.createElement("code");
            code.textContent = match[2];
            parent.append(code);
        }
        else if (match[4] !== undefined) {
            // ![alt](url) -> 禁止外部 img，降级为纯文本提示
            const alt = match[3]?.trim();
            if (alt) {
                parent.append(doc.createTextNode(alt));
            }
        }
        else if (match[5] !== undefined && match[6] !== undefined) {
            // [label](url)
            parent.append(createSafeLink(doc, match[6], match[5]));
        }
        else if (match[7] !== undefined || match[8] !== undefined) {
            // **bold** / __bold__
            const strong = doc.createElement("strong");
            appendInline(strong, (match[7] ?? match[8])!, depth + 1);
            parent.append(strong);
        }
        else if (match[9] !== undefined) {
            // ~~del~~
            const del = doc.createElement("del");
            appendInline(del, match[9], depth + 1);
            parent.append(del);
        }
        else if (match[10] !== undefined || match[11] !== undefined) {
            // *em* / _em_
            const em = doc.createElement("em");
            appendInline(em, (match[10] ?? match[11])!, depth + 1);
            parent.append(em);
        }
        else if (match[12] !== undefined) {
            // bare https://...
            const rawUrl = match[12].replace(/[.,!?;:，。！？；：]+$/, "");
            const trail = match[12].slice(rawUrl.length);
            parent.append(createSafeLink(doc, rawUrl, rawUrl));
            if (trail) {
                parent.append(doc.createTextNode(trail));
            }
        }

        lastIndex = matchEnd;
        tokenRe.lastIndex = matchEnd;
    }

    if (lastIndex < text.length) {
        parent.append(doc.createTextNode(text.slice(lastIndex)));
    }
}

function splitTableRow(line: string): string[] {
    let trimmed = line.trim();
    if (trimmed.startsWith("|")) {
        trimmed = trimmed.slice(1);
    }
    if (trimmed.endsWith("|")) {
        trimmed = trimmed.slice(0, -1);
    }
    return trimmed.split("|").map(cell => cell.trim());
}

function isTableSeparator(line: string): boolean {
    const trimmed = line.trim();
    return /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

function isBlockStarter(line: string, nextLine?: string): boolean {
    const trimmed = line.trim();
    if (!trimmed) {
        return true;
    }
    if (/^```/.test(trimmed)) {
        return true;
    }
    if (/^#{1,6}\s+/.test(trimmed)) {
        return true;
    }
    if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
        return true;
    }
    if (/^>\s?/.test(trimmed)) {
        return true;
    }
    if (/^(?:[-*+]|\d+\.)\s+/.test(trimmed)) {
        return true;
    }
    if (nextLine !== undefined && trimmed.includes("|") && isTableSeparator(nextLine)) {
        return true;
    }
    return false;
}

function renderBlocks(container: HTMLElement, lines: string[], depth = 0): void {
    const doc = container.ownerDocument;
    let i = 0;

    while (i < lines.length) {
        const line = lines[i]!;
        const trimmed = line.trim();

        if (!trimmed) {
            i += 1;
            continue;
        }

        // 1. Fenced code block
        const fenceMatch = trimmed.match(/^(`{3,}|~{3,})/);
        if (fenceMatch) {
            const fence = fenceMatch[1]!;
            const codeLines: string[] = [];
            i += 1;
            while (i < lines.length && !lines[i]!.trim().startsWith(fence)) {
                codeLines.push(lines[i]!);
                i += 1;
            }
            if (i < lines.length) {
                i += 1;
            }
            const pre = doc.createElement("pre");
            const code = doc.createElement("code");
            code.textContent = codeLines.join("\n");
            pre.append(code);
            container.append(pre);
            continue;
        }

        // 2. Heading
        const headingMatch = trimmed.match(/^(#{1,6})\s+(.+?)\s*#*$/);
        if (headingMatch) {
            const level = headingMatch[1]!.length;
            const h = doc.createElement(`h${level}`);
            appendInline(h, headingMatch[2]!);
            container.append(h);
            i += 1;
            continue;
        }

        // 3. Horizontal rule
        if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
            container.append(doc.createElement("hr"));
            i += 1;
            continue;
        }

        // 4. Blockquote
        if (/^>\s?/.test(trimmed) && depth < 3) {
            const quoteLines: string[] = [];
            while (i < lines.length && /^>\s?/.test(lines[i]!.trim())) {
                quoteLines.push(lines[i]!.trim().replace(/^>\s?/, ""));
                i += 1;
            }
            const bq = doc.createElement("blockquote");
            renderBlocks(bq, quoteLines, depth + 1);
            container.append(bq);
            continue;
        }

        // 5. GFM Table
        if (trimmed.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1]!)) {
            const headers = splitTableRow(line);
            i += 2;
            const rows: string[][] = [];
            while (i < lines.length && lines[i]!.trim().includes("|") && lines[i]!.trim().length > 0) {
                rows.push(splitTableRow(lines[i]!));
                i += 1;
            }
            const table = doc.createElement("table");
            const thead = doc.createElement("thead");
            const headerTr = doc.createElement("tr");
            for (const cell of headers) {
                const th = doc.createElement("th");
                appendInline(th, cell);
                headerTr.append(th);
            }
            thead.append(headerTr);
            table.append(thead);

            if (rows.length > 0) {
                const tbody = doc.createElement("tbody");
                for (const row of rows) {
                    const tr = doc.createElement("tr");
                    for (let col = 0; col < headers.length; col += 1) {
                        const td = doc.createElement("td");
                        appendInline(td, row[col] ?? "");
                        tr.append(td);
                    }
                    tbody.append(tr);
                }
                table.append(tbody);
            }
            container.append(table);
            continue;
        }

        // 6. Unordered / ordered list (+ GFM checkboxes)
        const ulMatch = trimmed.match(/^[-*+]\s+(.+)$/);
        const olMatch = trimmed.match(/^\d+\.\s+(.+)$/);
        if (ulMatch || olMatch) {
            const ordered = Boolean(olMatch);
            const list = doc.createElement(ordered ? "ol" : "ul");
            const itemRe = ordered ? /^\d+\.\s+(.+)$/ : /^[-*+]\s+(.+)$/;
            while (i < lines.length) {
                const itemMatch = lines[i]!.trim().match(itemRe);
                if (!itemMatch) {
                    break;
                }
                const li = doc.createElement("li");
                let content = itemMatch[1]!;
                const taskMatch = content.match(/^\[([ xX])\]\s+(.*)$/);
                if (taskMatch) {
                    const checked = taskMatch[1]!.toLowerCase() === "x";
                    li.append(doc.createTextNode(checked ? "☑ " : "☐ "));
                    content = taskMatch[2]!;
                }
                appendInline(li, content);
                list.append(li);
                i += 1;
            }
            container.append(list);
            continue;
        }

        // 7. Paragraph (GFM breaks: true -> single newline becomes <br>)
        const paraLines: string[] = [line];
        i += 1;
        while (i < lines.length && !isBlockStarter(lines[i]!, lines[i + 1])) {
            paraLines.push(lines[i]!);
            i += 1;
        }
        const p = doc.createElement("p");
        paraLines.forEach((pLine, idx) => {
            if (idx > 0) {
                p.append(doc.createElement("br"));
            }
            appendInline(p, pLine.trim());
        });
        container.append(p);
    }
}

export function appendSafeMarkdown(container: HTMLElement, source: string): void {
    const markdown = normalizeSource(source);
    if (!markdown) {
        return;
    }
    const lines = markdown.split("\n");
    renderBlocks(container, lines, 0);
}

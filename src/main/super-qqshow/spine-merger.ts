import type { Buffer } from "node:buffer";

export interface SpinePackageFiles {
    prefix: string;
    partType: number;
    itemId: string;
    jsonText: string;
    atlasText: string;
    pngs: Map<string, Buffer>;
}

export interface MergedSpine2DPayload {
    mergedSkeletonJson: string;
    combinedAtlasText: string;
    textures: Record<string, string>;
    animationNames: string[];
}

interface ParsedAtlasPage {
    origPageName: string;
    headerLines: string[];
    regions: Map<string, string[]>;
}

function parseAtlasPages(atlasText: string): ParsedAtlasPage[] {
    const pages: ParsedAtlasPage[] = [];
    const lines = atlasText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

    let currentPage: ParsedAtlasPage | null = null;
    let currentRegionName: string | null = null;
    let currentRegionLines: string[] = [];

    const flushRegion = (): void => {
        if (currentPage && currentRegionName) {
            currentPage.regions.set(currentRegionName, currentRegionLines);
        }
        currentRegionName = null;
        currentRegionLines = [];
    };

    const flushPage = (): void => {
        flushRegion();
        if (currentPage) {
            pages.push(currentPage);
        }
        currentPage = null;
    };

    let idx = 0;
    while (idx < lines.length) {
        const line = lines[idx] ?? "";
        const trimmed = line.trim();

        if (!trimmed) {
            if (currentPage) {
                flushPage();
            }
            idx += 1;
            continue;
        }

        if (!currentPage) {
            currentPage = {
                origPageName: trimmed,
                headerLines: [],
                regions: new Map(),
            };
            idx += 1;
            while (idx < lines.length) {
                const hLine = lines[idx] ?? "";
                const hTrim = hLine.trim();
                if (!hTrim || !hTrim.includes(":")) {
                    break;
                }
                currentPage.headerLines.push(hTrim);
                idx += 1;
            }
            continue;
        }

        if (!line.startsWith(" ") && !line.startsWith("\t") && !trimmed.includes(":")) {
            flushRegion();
            currentRegionName = trimmed;
            currentRegionLines = [];
            idx += 1;
            continue;
        }

        if (currentRegionName) {
            currentRegionLines.push(line);
        }
        idx += 1;
    }

    flushPage();
    return pages;
}

function getAttachmentRegionName(
    attachKey: string,
    attachDef: Record<string, unknown>,
): string {
    const p = attachDef.path;
    if (typeof p === "string" && p.trim()) {
        return p.trim();
    }
    const n = attachDef.name;
    if (typeof n === "string" && n.trim()) {
        return n.trim();
    }
    return attachKey;
}

function isVisualAttachment(attachDef: Record<string, unknown>): boolean {
    const t = typeof attachDef.type === "string" ? attachDef.type : "region";
    return t === "region" || t === "mesh" || t === "linkedmesh";
}

function itemMergePriority(partType: number): number {
    // Base body first -> face/head -> eyes/brows/nose/mouth -> clothes/suits/shoes -> hair -> ornaments
    if (partType === 2)
        return 10;
    if (partType === 8)
        return 20;
    if (partType === 9 || partType === 10 || partType === 11 || partType === 20)
        return 30;
    if (partType === 15 || partType === 16 || partType === 17 || partType === 18 || partType === 21)
        return 40;
    if (partType === 4)
        return 50;
    return 60 + partType;
}

interface PackageAtlasIndex {
    prefix: string;
    regionToPage: Map<string, ParsedAtlasPage>;
    pngs: Map<string, Buffer>;
}

function buildAtlasIndex(pkg: SpinePackageFiles): PackageAtlasIndex {
    const pages = parseAtlasPages(pkg.atlasText);
    const regionToPage = new Map<string, ParsedAtlasPage>();
    for (const page of pages) {
        if (!pkg.pngs.has(page.origPageName)) {
            continue;
        }
        for (const regionName of page.regions.keys()) {
            regionToPage.set(regionName, page);
        }
    }
    return {
        prefix: pkg.prefix,
        regionToPage,
        pngs: pkg.pngs,
    };
}

/**
 * 将动作骨架（action.json）与多件 2D 换装部件（dress.json + AIGC 替换贴图）
 * 合并为单个标准 Spine 4.2 骨架 JSON + 统一 Atlas + 按需打包的 PNG Data URL 映射。
 */
export function mergeSpine42Packages(
    actionPkg: SpinePackageFiles,
    itemPkgs: SpinePackageFiles[],
): MergedSpine2DPayload {
    const actionJson = JSON.parse(actionPkg.jsonText) as Record<string, unknown>;
    const actionAtlasIdx = buildAtlasIndex(actionPkg);

    const bones: Record<string, unknown>[] = Array.isArray(actionJson.bones)
        ? structuredClone(actionJson.bones as Record<string, unknown>[])
        : [];
    const boneNames = new Set<string>(
        bones
            .map(b => (typeof b.name === "string" ? b.name : ""))
            .filter(Boolean),
    );

    const slots: Record<string, unknown>[] = Array.isArray(actionJson.slots)
        ? structuredClone(actionJson.slots as Record<string, unknown>[])
        : [];
    const slotMap = new Map<string, Record<string, unknown>>();
    for (const s of slots) {
        if (typeof s.name === "string") {
            slotMap.set(s.name, s);
        }
    }

    const mergedAttachments: Record<string, Record<string, Record<string, unknown>>> = {};
    const usedRegions = new Map<string, { idx: PackageAtlasIndex; origRegion: string }>();

    const registerAttachment = (
        slotName: string,
        attachKey: string,
        rawDef: Record<string, unknown>,
        atlasIdx: PackageAtlasIndex,
    ): boolean => {
        const cloned = structuredClone(rawDef);
        if (isVisualAttachment(cloned)) {
            const origRegion = getAttachmentRegionName(attachKey, cloned);
            if (!atlasIdx.regionToPage.has(origRegion)) {
                return false;
            }
            const namespaced = `${atlasIdx.prefix}${origRegion}`;
            cloned.path = namespaced;
            usedRegions.set(namespaced, { idx: atlasIdx, origRegion });
        }
        if (!mergedAttachments[slotName]) {
            mergedAttachments[slotName] = {};
        }
        mergedAttachments[slotName]![attachKey] = cloned;
        return true;
    };

    // 1. Seed action's own REAL attachments (e.g. Avatar_Shadow, Star, Line1..7, Hand_Right6, Mouth2)
    const actionSkins = Array.isArray(actionJson.skins)
        ? (actionJson.skins as Record<string, unknown>[])
        : [];
    const actionDefaultSkin = actionSkins[0];
    const actionSkinAttach = (actionDefaultSkin?.attachments ?? {}) as Record<
        string,
        Record<string, Record<string, unknown>>
    >;

    for (const [slotName, slotAttachMap] of Object.entries(actionSkinAttach)) {
        if (!slotAttachMap || typeof slotAttachMap !== "object")
            continue;
        for (const [attachKey, attachDef] of Object.entries(slotAttachMap)) {
            if (!attachDef || typeof attachDef !== "object")
                continue;
            registerAttachment(slotName, attachKey, attachDef, actionAtlasIdx);
        }
    }

    // 2. Merge equipped items in proper draw/layer priority order
    const sortedItems = [...itemPkgs].sort(
        (a, b) => itemMergePriority(a.partType) - itemMergePriority(b.partType),
    );

    for (const pkg of sortedItems) {
        let dressJson: Record<string, unknown>;
        try {
            dressJson = JSON.parse(pkg.jsonText) as Record<string, unknown>;
        }
        catch {
            continue;
        }
        const itemAtlasIdx = buildAtlasIndex(pkg);

        // Merge any extra bones not present in the action skeleton
        if (Array.isArray(dressJson.bones)) {
            for (const b of dressJson.bones as Record<string, unknown>[]) {
                const name = typeof b?.name === "string" ? b.name : "";
                if (name && !boneNames.has(name)) {
                    bones.push(structuredClone(b));
                    boneNames.add(name);
                }
            }
        }

        // Merge item's default skin attachments
        const skins = Array.isArray(dressJson.skins)
            ? (dressJson.skins as Record<string, unknown>[])
            : [];
        const skinAttach = (skins[0]?.attachments ?? {}) as Record<
            string,
            Record<string, Record<string, unknown>>
        >;

        for (const [slotName, slotAttachMap] of Object.entries(skinAttach)) {
            if (!slotAttachMap || typeof slotAttachMap !== "object")
                continue;
            for (const [attachKey, attachDef] of Object.entries(slotAttachMap)) {
                if (!attachDef || typeof attachDef !== "object")
                    continue;
                registerAttachment(slotName, attachKey, attachDef, itemAtlasIdx);
            }
        }

        // Merge/update slot defaults declared by this item
        if (Array.isArray(dressJson.slots)) {
            for (const itemSlot of dressJson.slots as Record<string, unknown>[]) {
                const sName = typeof itemSlot?.name === "string" ? itemSlot.name : "";
                if (!sName)
                    continue;
                let targetSlot = slotMap.get(sName);
                if (!targetSlot) {
                    targetSlot = structuredClone(itemSlot);
                    slots.push(targetSlot);
                    slotMap.set(sName, targetSlot);
                }
                const itemDefaultAttach = typeof itemSlot.attachment === "string" ? itemSlot.attachment : "";
                if (itemDefaultAttach && mergedAttachments[sName]?.[itemDefaultAttach]) {
                    targetSlot.attachment = itemDefaultAttach;
                }
            }
        }
    }

    // 3. Sanitize every slot's default attachment so missing optional slots never crash Spine 4.2
    for (const slot of slots) {
        const sName = typeof slot.name === "string" ? slot.name : "";
        const att = typeof slot.attachment === "string" ? slot.attachment : "";
        if (att && !mergedAttachments[sName]?.[att]) {
            delete slot.attachment;
        }
    }

    // 4. Sanitize animation slot-attachment timelines against mergedAttachments
    const animations = structuredClone(
        (actionJson.animations ?? {}) as Record<string, Record<string, unknown>>,
    );
    const animationNames = Object.keys(animations);
    for (const anim of Object.values(animations)) {
        const animSlots = anim?.slots as Record<string, Record<string, unknown>> | undefined;
        if (!animSlots || typeof animSlots !== "object")
            continue;
        for (const [slotName, slotTimelines] of Object.entries(animSlots)) {
            if (!slotTimelines || typeof slotTimelines !== "object")
                continue;
            const attFrames = slotTimelines.attachment;
            if (!Array.isArray(attFrames))
                continue;
            const availableForSlot = mergedAttachments[slotName] ?? {};
            const fallbackName = typeof slotMap.get(slotName)?.attachment === "string"
                ? (slotMap.get(slotName)!.attachment as string)
                : null;
            for (const frame of attFrames as Record<string, unknown>[]) {
                const refName = frame?.name;
                if (typeof refName === "string" && refName && !availableForSlot[refName]) {
                    // If the animation tries to switch to a missing attachment, keep slot's default or hide cleanly
                    frame.name = fallbackName;
                }
            }
        }
    }

    // 5. Build combined Spine 4.2 atlas text & PNG base64 map (ONLY for referenced pages!)
    const pageGroups = new Map<
        string,
        {
            pageName: string;
            headerLines: string[];
            png: Buffer;
            regions: Array<{ namespaced: string; lines: string[] }>;
        }
    >();

    for (const [namespaced, { idx, origRegion }] of usedRegions.entries()) {
        const page = idx.regionToPage.get(origRegion);
        if (!page)
            continue;
        const png = idx.pngs.get(page.origPageName);
        if (!png)
            continue;
        const regionLines = page.regions.get(origRegion);
        if (!regionLines)
            continue;

        const pageName = `${idx.prefix}${page.origPageName}`;
        let group = pageGroups.get(pageName);
        if (!group) {
            group = {
                pageName,
                headerLines: page.headerLines,
                png,
                regions: [],
            };
            pageGroups.set(pageName, group);
        }
        group.regions.push({ namespaced, lines: regionLines });
    }

    const atlasBlocks: string[] = [];
    const textures: Record<string, string> = {};
    for (const group of pageGroups.values()) {
        const blockLines: string[] = [group.pageName, ...group.headerLines];
        for (const r of group.regions) {
            blockLines.push(r.namespaced);
            blockLines.push(...r.lines);
        }
        atlasBlocks.push(blockLines.join("\n"));
        textures[group.pageName] = `data:image/png;base64,${group.png.toString("base64")}`;
    }

    const mergedSkeleton = {
        skeleton: actionJson.skeleton ?? { spine: "4.2.43" },
        bones,
        slots,
        skins: [
            {
                name: "default",
                attachments: mergedAttachments,
            },
        ],
        ...(actionJson.ik ? { ik: actionJson.ik } : {}),
        ...(actionJson.transform ? { transform: actionJson.transform } : {}),
        ...(actionJson.path ? { path: actionJson.path } : {}),
        ...(actionJson.physics ? { physics: actionJson.physics } : {}),
        ...(actionJson.events ? { events: actionJson.events } : {}),
        animations,
    };

    return {
        mergedSkeletonJson: JSON.stringify(mergedSkeleton),
        combinedAtlasText: `${atlasBlocks.join("\n\n")}\n`,
        textures,
        animationNames,
    };
}

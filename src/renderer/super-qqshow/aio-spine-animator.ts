import type { SuperQQShow2DItem } from "../../shared";

import {
    AnimationState,
    AnimationStateData,
    AtlasAttachmentLoader,
    GLTexture,
    ManagedWebGLRenderingContext,
    Matrix4,
    Physics,
    PolygonBatcher,
    Shader,
    Skeleton,
    SkeletonJson,
    SkeletonRenderer,
    TextureAtlas,
    Vector2,
} from "@esotericsoftware/spine-webgl";
import { siToolsApi } from "../bridge-client";

const SHARED_GL_WIDTH = 198;
const SHARED_GL_HEIGHT = 297;
const TARGET_FPS = 25;
const FRAME_INTERVAL_MS = Math.floor(1000 / TARGET_FPS);
const MAX_ACTIVE_SKELETONS = 6;
const IDLE_DISPOSE_MS = 45_000;
const FAILED_RETRY_COOLDOWN_MS = 120_000;

export interface AioSpineSource {
    uin: string;
    actionId: string;
    items: SuperQQShow2DItem[];
}

interface AttachedCanvas {
    uin: string;
    canvas: HTMLCanvasElement;
    ctx2d: CanvasRenderingContext2D | null;
    source: AioSpineSource;
    visible: boolean;
    firstFrameNotified: boolean;
    onFirstFrame: () => void;
    onFallback: () => void;
}

interface CompiledSpineSlot {
    uin: string;
    sourceKey: string;
    atlas: TextureAtlas;
    skeleton: Skeleton;
    state: AnimationState;
    animName: string;
    viewX: number;
    viewY: number;
    viewW: number;
    viewH: number;
    lastUsedAt: number;
}

function makeSourceKey(source: AioSpineSource): string {
    const itemSig = source.items
        .map(it => `${it.partType}:${it.itemId}:${it.aigcId || ""}`)
        .join(",");
    return `${source.actionId}|${itemSig}`;
}

const MAX_FAILED_CACHE = 500;

async function decodeImageBitmapFromDataUrl(dataUrl: string): Promise<ImageBitmap> {
    const commaIdx = dataUrl.indexOf(",");
    if (commaIdx < 0) {
        throw new Error("无效贴图 data URL");
    }
    const header = dataUrl.slice(0, commaIdx);
    const base64 = dataUrl.slice(commaIdx + 1);
    const mimeMatch = /^data:([^;,]+)/i.exec(header);
    const mime = mimeMatch?.[1] || "image/png";
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    return createImageBitmap(blob);
}

function uploadBitmapTexture(
    context: ManagedWebGLRenderingContext,
    bitmap: ImageBitmap,
): GLTexture {
    const glTex = new GLTexture(context, bitmap as unknown as HTMLImageElement, false);
    // 上传 GPU 后立即从 restorable 列表移除并释放 CPU 侧引用（本调度器上下文丢失时直接重建，不依赖 CPU 副本）
    try {
        context.removeRestorable(glTex);
    }
    catch {}
    try {
        (glTex as unknown as { _image: unknown })._image = null;
    }
    catch {}
    return glTex;
}

function computeUnionCamera(
    skeleton: Skeleton,
    state: AnimationState,
    animName: string,
): { viewX: number; viewY: number; viewW: number; viewH: number } {
    const offset = new Vector2();
    const size = new Vector2();

    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;

    const anim = animName ? skeleton.data.findAnimation(animName) : null;
    const duration = anim && anim.duration > 0.05 ? anim.duration : 0;
    const sampleFractions = duration > 0 ? [0, 0.25, 0.5, 0.75] : [0];

    for (const frac of sampleFractions) {
        if (anim) {
            const entry = state.setAnimation(0, animName, true);
            entry.trackTime = duration * frac;
            state.update(0);
            state.apply(skeleton);
        }
        skeleton.updateWorldTransform(Physics.update);
        skeleton.getBounds(offset, size, []);
        if (
            Number.isFinite(offset.x)
            && Number.isFinite(offset.y)
            && Number.isFinite(size.x)
            && Number.isFinite(size.y)
            && size.x > 40
            && size.y > 40
        ) {
            minX = Math.min(minX, offset.x);
            minY = Math.min(minY, offset.y);
            maxX = Math.max(maxX, offset.x + size.x);
            maxY = Math.max(maxY, offset.y + size.y);
        }
    }

    // 复位回起始帧
    if (anim) {
        state.setAnimation(0, animName, true);
        state.update(0.016);
        state.apply(skeleton);
        skeleton.updateWorldTransform(Physics.update);
    }

    let cx = 0;
    let topY = 1020;
    let bboxW = 650;
    let bboxH = 1020;

    if (Number.isFinite(minX) && Number.isFinite(maxX) && maxX - minX > 40 && maxY - minY > 40) {
        cx = (minX + maxX) * 0.5;
        topY = maxY;
        bboxW = Math.max(maxX - minX, 340);
        bboxH = Math.max(maxY - minY, 460);
    }

    const aspect = SHARED_GL_WIDTH / SHARED_GL_HEIGHT;
    const paddedW = bboxW * 1.06;
    const paddedH = bboxH * 1.06;
    let viewH = paddedH;
    let viewW = viewH * aspect;
    if (viewW < paddedW) {
        viewW = paddedW;
        viewH = viewW / aspect;
    }

    const viewX = cx - viewW * 0.5;
    // 顶部对齐（仅留约 2.5% 头顶安全边距），让宽装扮/坐姿人物头顶与普通圆形头像及昵称栏齐平，不再整体下沉
    const viewY = topY + viewH * 0.025 - viewH;
    return { viewX, viewY, viewW, viewH };
}

/**
 * 聊天列表共享单 WebGL 上下文 Spine 4.2 动效调度器：
 * - 全局仅创建 1 个 198×297 离屏 WebGL 上下文，按 25 FPS 渲染当前可视发送者并 blit 到对应 2D canvas；
 * - 严格 LRU 上限（最多 6 套活跃骨架），无可见动效 45 秒后自动释放全部显存与 WebGL 上下文。
 */
export class AioSpineAnimator {
    private glCanvas: HTMLCanvasElement | null = null;
    private context: ManagedWebGLRenderingContext | null = null;
    private shader: Shader | null = null;
    private batcher: PolygonBatcher | null = null;
    private renderer: SkeletonRenderer | null = null;
    private readonly mvp = new Matrix4();
    private glEpoch = 0;

    private readonly attached = new Map<HTMLCanvasElement, AttachedCanvas>();
    private readonly slots = new Map<string, CompiledSpineSlot>();
    private readonly loadingUins = new Set<string>();
    private readonly failedUntil = new Map<string, number>();

    private rafId = 0;
    private lastTickTime = 0;
    private lastAdvanceTime = 0;
    private idleTimer = 0;
    private paused = false;
    private disposed = false;

    private readonly onGlContextLost = (ev: Event): void => {
        if (ev.currentTarget !== this.glCanvas) {
            return;
        }
        ev.preventDefault();
        this.releaseAllGlResources(true);
    };

    private pruneDisconnectedAttached(): void {
        for (const [canvas, rec] of [...this.attached.entries()]) {
            if (!rec.canvas.isConnected) {
                this.attached.delete(canvas);
                rec.ctx2d = null;
                canvas.width = 0;
                canvas.height = 0;
            }
        }
    }

    private recordFailedUin(uin: string): void {
        const now = Date.now();
        this.failedUntil.delete(uin);
        this.failedUntil.set(uin, now + FAILED_RETRY_COOLDOWN_MS);
        if (this.failedUntil.size > MAX_FAILED_CACHE) {
            for (const [k, until] of [...this.failedUntil.entries()]) {
                if (now >= until || this.failedUntil.size > MAX_FAILED_CACHE) {
                    this.failedUntil.delete(k);
                }
            }
        }
    }

    private readonly onVisibilityChange = (): void => {
        if (this.disposed) {
            return;
        }
        if (document.hidden) {
            this.stopLoop();
            if (this.slots.size > 0 || this.context) {
                this.scheduleIdleDispose();
            }
        }
        else {
            this.clearIdleTimer();
            this.pruneDisconnectedAttached();
            if (!this.paused) {
                for (const rec of this.attached.values()) {
                    if (rec.visible && rec.canvas.isConnected && !this.slots.has(rec.uin)) {
                        void this.ensureSlotLoaded(rec.source);
                    }
                }
            }
            this.syncLoopState();
        }
    };

    constructor() {
        document.addEventListener("visibilitychange", this.onVisibilityChange);
    }

    attachCanvas(
        canvas: HTMLCanvasElement,
        source: AioSpineSource,
        callbacks: {
            onFirstFrame: () => void;
            onFallback: () => void;
        },
    ): () => void {
        if (this.disposed) {
            return () => {};
        }
        if (this.attached.size > 48) {
            this.pruneDisconnectedAttached();
        }

        const record: AttachedCanvas = {
            uin: source.uin,
            canvas,
            ctx2d: null,
            source,
            visible: false,
            firstFrameNotified: false,
            onFirstFrame: callbacks.onFirstFrame,
            onFallback: callbacks.onFallback,
        };
        this.attached.set(canvas, record);

        return () => {
            this.detachCanvas(canvas);
        };
    }

    detachCanvas(canvas: HTMLCanvasElement): void {
        const rec = this.attached.get(canvas);
        if (!rec) {
            return;
        }
        this.attached.delete(canvas);
        rec.ctx2d = null;
        canvas.width = 0;
        canvas.height = 0;
        this.syncLoopState();
    }

    setCanvasVisible(canvas: HTMLCanvasElement, visible: boolean): void {
        const rec = this.attached.get(canvas);
        if (!rec || rec.visible === visible) {
            return;
        }
        rec.visible = visible;
        if (visible && !this.paused && !this.disposed) {
            this.clearIdleTimer();
            const slot = this.slots.get(rec.uin);
            const expectedKey = makeSourceKey(rec.source);
            if (slot && slot.sourceKey === expectedKey) {
                slot.lastUsedAt = Date.now();
                this.renderSlotToCanvases(slot, 0);
            }
            else {
                void this.ensureSlotLoaded(rec.source);
            }
        }
        this.syncLoopState();
    }

    replay(uin: string): void {
        const slot = this.slots.get(uin);
        if (!slot || !slot.animName || this.disposed) {
            return;
        }
        slot.state.setAnimation(0, slot.animName, true);
        slot.state.update(0.016);
        slot.state.apply(slot.skeleton);
        slot.skeleton.updateWorldTransform(Physics.update);
        slot.lastUsedAt = Date.now();
        this.renderSlotToCanvases(slot, 0);
    }

    setPaused(paused: boolean): void {
        if (this.paused === paused) {
            return;
        }
        this.paused = paused;
        if (paused) {
            this.stopLoop();
            this.releaseAllGlResources(true);
        }
        else {
            for (const rec of this.attached.values()) {
                if (rec.visible) {
                    void this.ensureSlotLoaded(rec.source);
                }
            }
            this.syncLoopState();
        }
    }

    clear(): void {
        this.stopLoop();
        this.clearIdleTimer();
        this.failedUntil.clear();
        for (const [canvas, rec] of this.attached) {
            rec.ctx2d = null;
            canvas.width = 0;
            canvas.height = 0;
        }
        this.attached.clear();
        this.releaseAllGlResources(false);
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        document.removeEventListener("visibilitychange", this.onVisibilityChange);
        this.clear();
    }

    private hasVisibleCanvasesForUin(uin: string): boolean {
        for (const [canvas, rec] of [...this.attached.entries()]) {
            if (!rec.canvas.isConnected) {
                this.attached.delete(canvas);
                rec.ctx2d = null;
                canvas.width = 0;
                canvas.height = 0;
                continue;
            }
            if (rec.uin === uin && rec.visible) {
                return true;
            }
        }
        return false;
    }

    private hasAnyVisibleAnimatedTarget(): boolean {
        if (this.paused || this.disposed || document.hidden) {
            return false;
        }
        for (const [canvas, rec] of [...this.attached.entries()]) {
            if (!rec.canvas.isConnected) {
                this.attached.delete(canvas);
                rec.ctx2d = null;
                canvas.width = 0;
                canvas.height = 0;
                continue;
            }
            if (rec.visible && this.slots.has(rec.uin)) {
                return true;
            }
        }
        return false;
    }

    private hasAnyVisibleAttached(): boolean {
        for (const [canvas, rec] of [...this.attached.entries()]) {
            if (!rec.canvas.isConnected) {
                this.attached.delete(canvas);
                rec.ctx2d = null;
                canvas.width = 0;
                canvas.height = 0;
                continue;
            }
            if (rec.visible) {
                return true;
            }
        }
        return false;
    }

    private ensureGlContext(): boolean {
        if (this.disposed || this.paused) {
            return false;
        }
        if (this.context && this.shader && this.batcher && this.renderer && this.glCanvas) {
            if (!this.context.gl.isContextLost()) {
                return true;
            }
            this.releaseAllGlResources(true);
        }

        try {
            const canvas = document.createElement("canvas");
            canvas.width = SHARED_GL_WIDTH;
            canvas.height = SHARED_GL_HEIGHT;
            canvas.addEventListener("webglcontextlost", this.onGlContextLost);

            const context = new ManagedWebGLRenderingContext(canvas, {
                alpha: true,
                antialias: true,
                premultipliedAlpha: true,
                preserveDrawingBuffer: true,
            });
            const shader = Shader.newTwoColoredTextured(context);
            const batcher = new PolygonBatcher(context, true);
            const renderer = new SkeletonRenderer(context, true);
            renderer.premultipliedAlpha = true;

            this.glCanvas = canvas;
            this.context = context;
            this.shader = shader;
            this.batcher = batcher;
            this.renderer = renderer;
            this.glEpoch += 1;
            return true;
        }
        catch {
            this.releaseAllGlResources(true);
            return false;
        }
    }

    private evictSlotIfNeeded(incomingUin: string): boolean {
        if (this.slots.has(incomingUin) || this.slots.size < MAX_ACTIVE_SKELETONS) {
            return true;
        }
        // 优先淘汰当前不在视口内的最久未使用骨架
        let victim: CompiledSpineSlot | null = null;
        for (const slot of this.slots.values()) {
            if (this.hasVisibleCanvasesForUin(slot.uin)) {
                continue;
            }
            if (!victim || slot.lastUsedAt < victim.lastUsedAt) {
                victim = slot;
            }
        }
        if (!victim) {
            return false;
        }
        this.disposeSlot(victim.uin);
        return true;
    }

    private disposeSlot(uin: string): void {
        const slot = this.slots.get(uin);
        if (!slot) {
            return;
        }
        this.slots.delete(uin);
        try {
            slot.atlas.dispose();
        }
        catch {}
        for (const rec of this.attached.values()) {
            if (rec.uin === uin && rec.firstFrameNotified) {
                rec.firstFrameNotified = false;
                rec.onFallback();
            }
        }
    }

    private async ensureSlotLoaded(source: AioSpineSource): Promise<void> {
        if (this.disposed || this.paused) {
            return;
        }
        const { uin } = source;
        const sourceKey = makeSourceKey(source);
        const existing = this.slots.get(uin);
        if (existing && existing.sourceKey === sourceKey) {
            existing.lastUsedAt = Date.now();
            this.syncLoopState();
            return;
        }
        if (this.loadingUins.has(uin)) {
            return;
        }
        const retryAfter = this.failedUntil.get(uin) ?? 0;
        if (retryAfter > 0) {
            if (Date.now() < retryAfter) {
                return;
            }
            this.failedUntil.delete(uin);
        }
        if (!this.evictSlotIfNeeded(uin)) {
            return;
        }

        this.loadingUins.add(uin);
        try {
            const bundle = await siToolsApi.getSuperQQShow2DBundle({
                uin,
                actionId: source.actionId,
                items: source.items,
                skipStaticImages: true,
            });
            if (this.disposed || this.paused || !this.hasVisibleCanvasesForUin(uin)) {
                return;
            }
            if (!bundle.ok || !bundle.mergedSkeletonJson || !bundle.combinedAtlasText) {
                this.recordFailedUin(uin);
                return;
            }

            // 预解码所有 PNG 为 ImageBitmap（绕过 HTMLImageElement 与 Blink MemoryCache，上传后即刻 close）
            const atlas = new TextureAtlas(bundle.combinedAtlasText);
            let atlasOwned = false;
            const decodedPages = new Map<string, ImageBitmap>();
            try {
                await Promise.all(
                    atlas.pages.map(async page => {
                        const dataUrl = bundle.textures[page.name];
                        if (!dataUrl) {
                            throw new Error(`missing texture: ${page.name}`);
                        }
                        const bitmap = await decodeImageBitmapFromDataUrl(dataUrl);
                        decodedPages.set(page.name, bitmap);
                    }),
                );

                if (this.disposed || this.paused || !this.hasVisibleCanvasesForUin(uin)) {
                    return;
                }
                if (!this.evictSlotIfNeeded(uin) || !this.ensureGlContext() || !this.context) {
                    return;
                }

                const epochAtUpload = this.glEpoch;
                for (const page of atlas.pages) {
                    const bitmap = decodedPages.get(page.name);
                    if (!bitmap) {
                        throw new Error(`missing decoded page: ${page.name}`);
                    }
                    const glTex = uploadBitmapTexture(this.context, bitmap);
                    page.setTexture(glTex);
                }

                if (this.disposed || this.paused || epochAtUpload !== this.glEpoch) {
                    return;
                }

                const loader = new AtlasAttachmentLoader(atlas);
                const jsonParser = new SkeletonJson(loader);
                const skeletonData = jsonParser.readSkeletonData(JSON.parse(bundle.mergedSkeletonJson));
                const skeleton = new Skeleton(skeletonData);
                skeleton.setToSetupPose();
                skeleton.updateWorldTransform(Physics.update);

                const stateData = new AnimationStateData(skeletonData);
                stateData.defaultMix = 0.15;
                const state = new AnimationState(stateData);
                const animName = skeletonData.animations[0]?.name ?? "";
                const cam = computeUnionCamera(skeleton, state, animName);

                // 若之前有旧版本装扮，先释放旧纹理
                if (this.slots.has(uin)) {
                    this.disposeSlot(uin);
                }

                const compiled: CompiledSpineSlot = {
                    uin,
                    sourceKey,
                    atlas,
                    skeleton,
                    state,
                    animName,
                    viewX: cam.viewX,
                    viewY: cam.viewY,
                    viewW: cam.viewW,
                    viewH: cam.viewH,
                    lastUsedAt: Date.now(),
                };
                atlasOwned = true;
                this.refineCameraByVisiblePixels(compiled);
                this.failedUntil.delete(uin);
                this.slots.set(uin, compiled);
                this.renderSlotToCanvases(compiled, 0);
                this.syncLoopState();
            }
            finally {
                for (const bitmap of decodedPages.values()) {
                    try {
                        bitmap.close();
                    }
                    catch {}
                }
                decodedPages.clear();
                if (!atlasOwned) {
                    try {
                        atlas.dispose();
                    }
                    catch {}
                }
            }
        }
        catch {
            this.recordFailedUin(uin);
        }
        finally {
            this.loadingUins.delete(uin);
        }
    }

    private drawSlotToGl(slot: CompiledSpineSlot): void {
        if (!this.context || !this.shader || !this.batcher || !this.renderer) {
            return;
        }
        const gl = this.context.gl;
        gl.viewport(0, 0, SHARED_GL_WIDTH, SHARED_GL_HEIGHT);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        this.mvp.ortho2d(slot.viewX, slot.viewY, slot.viewW, slot.viewH);

        this.shader.bind();
        this.shader.setUniformi(Shader.SAMPLER, 0);
        this.shader.setUniform4x4f(Shader.MVP_MATRIX, this.mvp.values);

        this.batcher.begin(this.shader);
        this.renderer.draw(this.batcher, slot.skeleton);
        this.batcher.end();
        this.shader.unbind();
    }

    /**
     * 基于实际渲染出的非透明像素裁切 Spine 贴图透明白边并精确顶部对齐，
     * 避免因头饰/特效贴图四边透明留白导致聊天头像整体偏下或偏小。
     */
    private refineCameraByVisiblePixels(slot: CompiledSpineSlot): void {
        if (!this.context || !this.shader || !this.batcher || !this.renderer) {
            return;
        }
        const gl = this.context.gl;
        if (gl.isContextLost()) {
            return;
        }
        const w = SHARED_GL_WIDTH;
        const h = SHARED_GL_HEIGHT;
        const pixels = new Uint8Array(w * h * 4);

        let minPxX = w;
        let maxPxX = -1;
        let minPxY = h;
        let maxPxY = -1;

        const anim = slot.animName ? slot.skeleton.data.findAnimation(slot.animName) : null;
        const duration = anim && anim.duration > 0.05 ? anim.duration : 0;
        const samples = duration > 0 ? [0, 0.33, 0.66] : [0];

        for (const frac of samples) {
            if (anim) {
                const entry = slot.state.setAnimation(0, slot.animName, true);
                entry.trackTime = duration * frac;
                slot.state.update(0);
                slot.state.apply(slot.skeleton);
            }
            slot.skeleton.updateWorldTransform(Physics.update);
            this.drawSlotToGl(slot);
            gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

            for (let y = 0; y < h; y += 1) {
                const rowOff = y * w * 4;
                for (let x = 0; x < w; x += 1) {
                    if (pixels[rowOff + x * 4 + 3] > 20) {
                        if (x < minPxX)
                            minPxX = x;
                        if (x > maxPxX)
                            maxPxX = x;
                        if (y < minPxY)
                            minPxY = y;
                        if (y > maxPxY)
                            maxPxY = y;
                    }
                }
            }
        }

        // 恢复动画到第 0 帧
        if (anim) {
            slot.state.setAnimation(0, slot.animName, true);
            slot.state.update(0.016);
            slot.state.apply(slot.skeleton);
            slot.skeleton.updateWorldTransform(Physics.update);
        }

        if (maxPxX <= minPxX + 8 || maxPxY <= minPxY + 8) {
            return;
        }

        // WebGL readPixels 为 Y 轴向上，直接线性映射回 Spine 世界坐标
        const worldMinX = slot.viewX + (minPxX / w) * slot.viewW;
        const worldMaxX = slot.viewX + ((maxPxX + 1) / w) * slot.viewW;
        const worldMinY = slot.viewY + (minPxY / h) * slot.viewH;
        const worldMaxY = slot.viewY + ((maxPxY + 1) / h) * slot.viewH;

        const visW = worldMaxX - worldMinX;
        const visH = worldMaxY - worldMinY;
        const visCx = (worldMinX + worldMaxX) * 0.5;
        const aspect = w / h;

        const paddedW = visW * 1.06;
        const paddedH = visH * 1.06;
        let nextH = paddedH;
        let nextW = nextH * aspect;
        if (nextW < paddedW) {
            nextW = paddedW;
            nextH = nextW / aspect;
        }

        slot.viewX = visCx - nextW * 0.5;
        // 顶部仅留 1.5% 安全边距，保证人物最高可见像素与普通圆形头像顶部齐平
        slot.viewY = worldMaxY + nextH * 0.015 - nextH;
        slot.viewW = nextW;
        slot.viewH = nextH;
    }

    private renderSlotToCanvases(slot: CompiledSpineSlot, dtSeconds: number): void {
        if (!this.context || !this.shader || !this.batcher || !this.renderer || !this.glCanvas) {
            return;
        }
        if (this.context.gl.isContextLost()) {
            this.releaseAllGlResources(true);
            return;
        }

        const targets: AttachedCanvas[] = [];
        for (const [canvas, rec] of [...this.attached.entries()]) {
            if (!rec.canvas.isConnected) {
                this.attached.delete(canvas);
                rec.ctx2d = null;
                canvas.width = 0;
                canvas.height = 0;
                continue;
            }
            if (rec.uin === slot.uin && rec.visible) {
                targets.push(rec);
            }
        }
        if (targets.length === 0) {
            return;
        }

        if (dtSeconds > 0) {
            slot.state.update(dtSeconds);
            slot.state.apply(slot.skeleton);
            slot.skeleton.update(dtSeconds);
            slot.skeleton.updateWorldTransform(Physics.update);
        }
        slot.lastUsedAt = Date.now();

        this.drawSlotToGl(slot);

        for (const target of targets) {
            const ctx2d = target.ctx2d ?? target.canvas.getContext("2d");
            if (!ctx2d) {
                continue;
            }
            target.ctx2d = ctx2d;
            const cw = target.canvas.width;
            const ch = target.canvas.height;
            ctx2d.clearRect(0, 0, cw, ch);
            ctx2d.drawImage(this.glCanvas, 0, 0, cw, ch);
            if (!target.firstFrameNotified) {
                target.firstFrameNotified = true;
                target.onFirstFrame();
            }
        }
    }

    private syncLoopState(): void {
        if (this.hasAnyVisibleAnimatedTarget()) {
            this.clearIdleTimer();
            this.startLoop();
            return;
        }
        this.stopLoop();
        if (!this.hasAnyVisibleAttached() && (this.slots.size > 0 || this.context)) {
            this.scheduleIdleDispose();
        }
    }

    private startLoop(): void {
        if (this.rafId || this.disposed || this.paused) {
            return;
        }
        const now = performance.now();
        this.lastTickTime = now;
        this.lastAdvanceTime = now;

        const tick = (ts: number): void => {
            if (this.disposed || this.paused || document.hidden) {
                this.rafId = 0;
                return;
            }
            if (!this.hasAnyVisibleAnimatedTarget()) {
                this.rafId = 0;
                if (!this.hasAnyVisibleAttached()) {
                    this.scheduleIdleDispose();
                }
                return;
            }

            if (ts - this.lastTickTime >= FRAME_INTERVAL_MS) {
                const dt = Math.min(0.08, Math.max(0.001, (ts - this.lastAdvanceTime) / 1000));
                this.lastTickTime = ts;
                this.lastAdvanceTime = ts;

                for (const slot of this.slots.values()) {
                    if (this.hasVisibleCanvasesForUin(slot.uin)) {
                        this.renderSlotToCanvases(slot, dt);
                    }
                }
            }

            this.rafId = requestAnimationFrame(tick);
        };

        this.rafId = requestAnimationFrame(tick);
    }

    private stopLoop(): void {
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
        }
    }

    private clearIdleTimer(): void {
        if (this.idleTimer) {
            window.clearTimeout(this.idleTimer);
            this.idleTimer = 0;
        }
    }

    private scheduleIdleDispose(): void {
        if (this.idleTimer || this.disposed) {
            return;
        }
        this.idleTimer = window.setTimeout(() => {
            this.idleTimer = 0;
            if (!this.disposed && (document.hidden || !this.hasAnyVisibleAttached())) {
                this.releaseAllGlResources(true);
            }
        }, IDLE_DISPOSE_MS);
    }

    private releaseAllGlResources(notifyFallback: boolean): void {
        this.glEpoch += 1;
        this.stopLoop();
        for (const slot of this.slots.values()) {
            try {
                slot.atlas.dispose();
            }
            catch {}
        }
        this.slots.clear();

        if (this.batcher) {
            try {
                this.batcher.dispose();
            }
            catch {}
            this.batcher = null;
        }
        if (this.shader) {
            try {
                this.shader.dispose();
            }
            catch {}
            this.shader = null;
        }
        this.renderer = null;
        const oldCanvas = this.glCanvas;
        const oldContext = this.context;
        this.glCanvas = null;
        this.context = null;
        if (oldCanvas) {
            oldCanvas.removeEventListener("webglcontextlost", this.onGlContextLost);
        }
        if (oldContext) {
            // 先调用 ManagedWebGLRenderingContext.dispose() 解除其 webglcontextlost 监听器，避免主动 loseContext 触发 restore 保留
            try {
                oldContext.dispose();
            }
            catch {}
            try {
                oldContext.gl.getExtension("WEBGL_lose_context")?.loseContext();
            }
            catch {}
        }
        if (oldCanvas) {
            oldCanvas.width = 0;
            oldCanvas.height = 0;
        }

        if (notifyFallback) {
            for (const rec of this.attached.values()) {
                if (rec.firstFrameNotified) {
                    rec.firstFrameNotified = false;
                    rec.onFallback();
                }
            }
        }
    }
}

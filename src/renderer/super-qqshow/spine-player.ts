import type { SuperQQShow2DBundleResult } from "../../shared";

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

export interface Spine2DPlayerOptions {
    autoPlay?: boolean;
}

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
    return createImageBitmap(new Blob([bytes], { type: mime }));
}

function uploadBitmapTexture(
    context: ManagedWebGLRenderingContext,
    bitmap: ImageBitmap,
): GLTexture {
    const glTex = new GLTexture(context, bitmap as unknown as HTMLImageElement, false);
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

export class Spine2DPlayer {
    private readonly canvas: HTMLCanvasElement;
    private readonly context: ManagedWebGLRenderingContext;
    private readonly shader: Shader;
    private readonly batcher: PolygonBatcher;
    private readonly renderer: SkeletonRenderer;
    private readonly mvp = new Matrix4();

    private atlas: TextureAtlas | null = null;
    private skeleton: Skeleton | null = null;
    private state: AnimationState | null = null;
    private animationNames: string[] = [];
    private currentAnim = "";

    private boundsCenterX = 0;
    private boundsCenterY = 480;
    private boundsWidth = 650;
    private boundsHeight = 1050;
    private zoomFactor = 1;
    private panX = 0;
    private panY = 0;

    private playing = true;
    private speed = 1;
    private rafId = 0;
    private lastFrameTime = 0;
    private contextLost = false;
    private disposed = false;
    private loadGeneration = 0;

    private readonly onVisibilityChange = (): void => {
        if (this.disposed) {
            return;
        }
        if (document.hidden) {
            this.stopLoop();
        }
        else if (this.playing && !this.contextLost) {
            this.startLoop();
        }
    };

    private readonly onContextLost = (ev: Event): void => {
        ev.preventDefault();
        this.contextLost = true;
        this.stopLoop();
    };

    constructor(canvas: HTMLCanvasElement, options?: Spine2DPlayerOptions) {
        this.canvas = canvas;
        this.playing = options?.autoPlay !== false;
        this.context = new ManagedWebGLRenderingContext(canvas, {
            alpha: true,
            antialias: true,
            premultipliedAlpha: true,
            preserveDrawingBuffer: true,
        });
        this.shader = Shader.newTwoColoredTextured(this.context);
        this.batcher = new PolygonBatcher(this.context, true);
        this.renderer = new SkeletonRenderer(this.context, true);
        this.renderer.premultipliedAlpha = true;
        document.addEventListener("visibilitychange", this.onVisibilityChange);
        this.canvas.addEventListener("webglcontextlost", this.onContextLost);
    }

    async loadBundle(bundle: SuperQQShow2DBundleResult): Promise<void> {
        const gen = ++this.loadGeneration;
        this.clearScene();
        if (this.disposed || this.contextLost) {
            return;
        }

        const atlas = new TextureAtlas(bundle.combinedAtlasText);
        const decodedPages = new Map<string, ImageBitmap>();
        try {
            // 先完整异步解码所有页面为 ImageBitmap，再同步上传 GLTexture，杜绝部分失败/并发竞争时的显存泄漏
            await Promise.all(
                atlas.pages.map(async page => {
                    const dataUrl = bundle.textures[page.name];
                    if (!dataUrl) {
                        throw new Error(`缺少图集贴图: ${page.name}`);
                    }
                    const bitmap = await decodeImageBitmapFromDataUrl(dataUrl);
                    decodedPages.set(page.name, bitmap);
                }),
            );

            if (this.disposed || this.contextLost || gen !== this.loadGeneration) {
                atlas.dispose();
                return;
            }

            for (const page of atlas.pages) {
                const bitmap = decodedPages.get(page.name);
                if (!bitmap) {
                    throw new Error(`缺少已解码贴图: ${page.name}`);
                }
                page.setTexture(uploadBitmapTexture(this.context, bitmap));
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

            const animNames = skeletonData.animations.map(a => a.name);
            this.atlas = atlas;
            this.skeleton = skeleton;
            this.state = state;
            this.animationNames = animNames;
            this.zoomFactor = 1;
            this.panX = 0;
            this.panY = 0;

            if (animNames.length > 0) {
                this.currentAnim = animNames[0]!;
                state.setAnimation(0, this.currentAnim, true);
                state.update(0.016);
                state.apply(skeleton);
                skeleton.updateWorldTransform(Physics.update);
            }

            this.computeSmartBounds();
            this.renderFrame(0);
            this.startLoop();
        }
        catch (err) {
            if (this.atlas !== atlas) {
                try {
                    atlas.dispose();
                }
                catch {}
            }
            throw err;
        }
        finally {
            for (const bitmap of decodedPages.values()) {
                try {
                    bitmap.close();
                }
                catch {}
            }
            decodedPages.clear();
        }
    }

    private computeSmartBounds(): void {
        if (!this.skeleton) {
            return;
        }
        const offset = new Vector2();
        const size = new Vector2();
        this.skeleton.getBounds(offset, size, []);

        if (
            Number.isFinite(size.x)
            && Number.isFinite(size.y)
            && size.x > 40
            && size.y > 40
        ) {
            this.boundsCenterX = offset.x + size.x * 0.5;
            this.boundsCenterY = offset.y + size.y * 0.5;
            this.boundsWidth = Math.max(size.x, 320);
            this.boundsHeight = Math.max(size.y, 480);
        }
        else {
            this.boundsCenterX = 0;
            this.boundsCenterY = 480;
            this.boundsWidth = 650;
            this.boundsHeight = 1050;
        }
    }

    getAnimationNames(): string[] {
        return [...this.animationNames];
    }

    setAnimation(name: string): void {
        if (!this.state || !this.animationNames.includes(name)) {
            return;
        }
        this.currentAnim = name;
        this.state.setAnimation(0, name, true);
        if (!this.playing) {
            this.renderFrame(0.016);
        }
    }

    replay(): void {
        if (!this.state || !this.currentAnim) {
            return;
        }
        this.state.setAnimation(0, this.currentAnim, true);
        if (!this.playing) {
            this.renderFrame(0.016);
        }
    }

    setPlaying(playing: boolean): void {
        this.playing = playing;
        if (playing) {
            this.lastFrameTime = performance.now();
            this.startLoop();
        }
        else {
            this.stopLoop();
        }
    }

    isPlaying(): boolean {
        return this.playing;
    }

    setSpeed(speed: number): void {
        this.speed = Math.max(0.25, Math.min(2.5, speed));
    }

    adjustZoom(delta: number): void {
        this.zoomFactor = Math.max(0.55, Math.min(2.6, this.zoomFactor + delta));
        if (!this.playing) {
            this.renderFrame(0);
        }
    }

    adjustPan(dxPx: number, dyPx: number): void {
        const rect = this.canvas.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) {
            return;
        }
        const scale = (this.boundsHeight * 1.16) / (rect.height * this.zoomFactor);
        this.panX -= dxPx * scale;
        this.panY += dyPx * scale;
        if (!this.playing) {
            this.renderFrame(0);
        }
    }

    resetView(): void {
        this.zoomFactor = 1;
        this.panX = 0;
        this.panY = 0;
        if (!this.playing) {
            this.renderFrame(0);
        }
    }

    capturePngDataUrl(): string {
        this.renderFrame(0);
        return this.canvas.toDataURL("image/png");
    }

    resize(): void {
        if (this.disposed) {
            return;
        }
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = Math.max(1, Math.floor(this.canvas.clientWidth));
        const cssH = Math.max(1, Math.floor(this.canvas.clientHeight));
        const targetW = Math.floor(cssW * dpr);
        const targetH = Math.floor(cssH * dpr);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }
        if (!this.playing) {
            this.renderFrame(0);
        }
    }

    private startLoop(): void {
        if (this.disposed || !this.playing || this.rafId || document.hidden || this.contextLost) {
            return;
        }
        this.lastFrameTime = performance.now();
        const tick = (now: number): void => {
            if (this.disposed || !this.playing || document.hidden || this.contextLost) {
                this.rafId = 0;
                return;
            }
            const dt = Math.min(0.05, Math.max(0, (now - this.lastFrameTime) / 1000));
            this.lastFrameTime = now;
            this.renderFrame(dt * this.speed);
            if (this.contextLost) {
                this.rafId = 0;
                return;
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

    private renderFrame(deltaSeconds: number): void {
        if (this.disposed || this.contextLost || !this.skeleton || !this.state) {
            return;
        }
        if (this.context.gl.isContextLost()) {
            this.contextLost = true;
            this.stopLoop();
            return;
        }

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const cssW = Math.max(1, Math.floor(this.canvas.clientWidth || 360));
        const cssH = Math.max(1, Math.floor(this.canvas.clientHeight || 420));
        const targetW = Math.floor(cssW * dpr);
        const targetH = Math.floor(cssH * dpr);
        if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
            this.canvas.width = targetW;
            this.canvas.height = targetH;
        }

        if (deltaSeconds > 0) {
            this.state.update(deltaSeconds);
            this.state.apply(this.skeleton);
            this.skeleton.update(deltaSeconds);
            this.skeleton.updateWorldTransform(Physics.update);
        }

        const gl = this.context.gl;
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        const aspect = this.canvas.width / Math.max(1, this.canvas.height);
        const paddedH = this.boundsHeight * 1.16;
        const paddedW = this.boundsWidth * 1.16;
        let viewH = paddedH;
        let viewW = viewH * aspect;
        if (viewW < paddedW) {
            viewW = paddedW;
            viewH = viewW / aspect;
        }
        viewW /= this.zoomFactor;
        viewH /= this.zoomFactor;

        const cx = this.boundsCenterX + this.panX;
        const cy = this.boundsCenterY + this.panY;
        this.mvp.ortho2d(cx - viewW * 0.5, cy - viewH * 0.5, viewW, viewH);

        this.shader.bind();
        this.shader.setUniformi(Shader.SAMPLER, 0);
        this.shader.setUniform4x4f(Shader.MVP_MATRIX, this.mvp.values);

        this.batcher.begin(this.shader);
        this.renderer.draw(this.batcher, this.skeleton);
        this.batcher.end();
        this.shader.unbind();
    }

    private clearScene(): void {
        this.stopLoop();
        if (this.atlas) {
            this.atlas.dispose();
            this.atlas = null;
        }
        this.skeleton = null;
        this.state = null;
        this.animationNames = [];
        this.currentAnim = "";
    }

    dispose(): void {
        if (this.disposed) {
            return;
        }
        this.disposed = true;
        this.loadGeneration += 1;
        document.removeEventListener("visibilitychange", this.onVisibilityChange);
        this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
        this.clearScene();
        try {
            this.batcher.dispose();
        }
        catch {}
        try {
            this.shader.dispose();
        }
        catch {}
        try {
            this.context.dispose();
        }
        catch {}
        try {
            this.context.gl.getExtension("WEBGL_lose_context")?.loseContext();
        }
        catch {}
        this.canvas.width = 0;
        this.canvas.height = 0;
    }
}

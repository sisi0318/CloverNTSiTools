import type { CloverContext } from "@clovernt/sdk";
import type { PluginStatus } from "../shared";
import type { MainFeature, MainFeatureEnv, SelfAccountState } from "./features/types";

import {
    BRIDGE_RPC,
    normalizeNumericId,
    normalizeUid,
    PLUGIN_VERSION,
} from "../shared";
import { ConfigStore } from "./config-store";
import { AiVoiceFeature } from "./features/ai-voice";
import { CustomVoiceFeature } from "./features/custom-voice";
import { ForwardBuilderFeature } from "./features/forward-builder";
import { GroupBadgesFeature } from "./features/group-badges";
import { GroupContentFeature } from "./features/group-content";
import { GroupExtFeature } from "./features/group-ext";
import { GroupPollFeature } from "./features/group-poll";
import { GroupToolsFeature } from "./features/group-tools";
import { ImageViewerFeature } from "./features/image-viewer";
import { KeywordAlertFeature } from "./features/keyword-alert";
import { LinkCardsFeature } from "./features/link-cards";
import { MarketEmojiFeature } from "./features/market-emoji";
import { MediaToolsFeature } from "./features/media-tools";
import { MessageInspectorFeature } from "./features/message-inspector";
import { PokeToolsFeature } from "./features/poke-tools";
import { ProfileLikeFeature } from "./features/profile-like";
import { QzoneRecomFeature } from "./features/qzone-recom";
import { ShortVideoFeature } from "./features/short-video";
import { SpecialTitleFeature } from "./features/special-title";
import { SuperQQShowFeature } from "./features/super-qqshow";
import { SynthIdFeature } from "./features/synthid";
import { TemplateCardsFeature } from "./features/template-cards";
import { VoiceFixFeature } from "./features/voice-fix";

export function initMain(ctx: CloverContext): void {
    const log = ctx.logger;
    const config = new ConfigStore(ctx);

    const selfState: SelfAccountState = {
        uin: "",
        uid: "",
        nickname: "",
    };

    let refreshSelfInFlight: Promise<SelfAccountState> | null = null;
    const refreshSelf = async (): Promise<SelfAccountState> => {
        if (selfState.uin && selfState.uid) {
            return selfState;
        }
        if (refreshSelfInFlight) {
            return refreshSelfInFlight;
        }
        refreshSelfInFlight = (async () => {
            try {
                const info = await ctx.nt.auth.getSelfInfo();
                if (info) {
                    const uin = normalizeNumericId(info.uin);
                    const uid = normalizeUid(info.uid);
                    if (uin)
                        selfState.uin = uin;
                    if (uid)
                        selfState.uid = uid;
                    if (info.nickname)
                        selfState.nickname = info.nickname;
                }
            }
            catch (err) {
                log.debug(`Failed to query self info: ${String(err)}`);
            }
            finally {
                refreshSelfInFlight = null;
            }
            return selfState;
        })();
        return refreshSelfInFlight;
    };

    const specialTitleFeature = new SpecialTitleFeature();
    const marketEmojiFeature = new MarketEmojiFeature();
    const aiVoiceFeature = new AiVoiceFeature();
    const customVoiceFeature = new CustomVoiceFeature();
    const profileLikeFeature = new ProfileLikeFeature();
    const pokeToolsFeature = new PokeToolsFeature();
    const groupBadgesFeature = new GroupBadgesFeature();
    const groupToolsFeature = new GroupToolsFeature();
    const groupContentFeature = new GroupContentFeature();
    const groupExtFeature = new GroupExtFeature();
    const groupPollFeature = new GroupPollFeature();
    const imageViewerFeature = new ImageViewerFeature();
    const messageInspectorFeature = new MessageInspectorFeature();
    const mediaToolsFeature = new MediaToolsFeature();
    const shortVideoFeature = new ShortVideoFeature();
    const voiceFixFeature = new VoiceFixFeature();
    const forwardBuilderFeature = new ForwardBuilderFeature();
    const keywordAlertFeature = new KeywordAlertFeature();
    const qzoneRecomFeature = new QzoneRecomFeature();
    const linkCardsFeature = new LinkCardsFeature();
    const synthIdFeature = new SynthIdFeature();
    const superQQShowFeature = new SuperQQShowFeature();
    const templateCardsFeature = new TemplateCardsFeature();
    const features: MainFeature[] = [
        specialTitleFeature,
        marketEmojiFeature,
        aiVoiceFeature,
        customVoiceFeature,
        profileLikeFeature,
        pokeToolsFeature,
        groupBadgesFeature,
        groupToolsFeature,
        groupContentFeature,
        groupExtFeature,
        groupPollFeature,
        imageViewerFeature,
        messageInspectorFeature,
        mediaToolsFeature,
        shortVideoFeature,
        voiceFixFeature,
        forwardBuilderFeature,
        keywordAlertFeature,
        qzoneRecomFeature,
        linkCardsFeature,
        synthIdFeature,
        superQQShowFeature,
        templateCardsFeature,
    ];

    const env: MainFeatureEnv = {
        ctx,
        config,
        getSelf: () => selfState,
        refreshSelf,
    };

    const getStatusHandlerId = ctx.bridge.handle(
        BRIDGE_RPC.GET_STATUS,
        async (): Promise<PluginStatus> => {
            if (!selfState.uin) {
                await refreshSelf();
            }
            return {
                name: ctx.name,
                pluginVersion: PLUGIN_VERSION,
                coreVersion: ctx.version,
                qqVersion: ctx.qqVersion,
                mode: ctx.env.mode,
                selfUin: selfState.uin,
                selfUid: selfState.uid,
                selfNickname: selfState.nickname,
                packetLocked: ctx.packet.packetLocked(),
                packetReady: ctx.packet.ready(),
                ownedGroupCount: specialTitleFeature.getOwnedGroupCount(),
            };
        },
        { exposure: "renderer" },
    );

    ctx.onReady(async ev => {
        if (ev) {
            const uin = normalizeNumericId(ev.uin);
            const uid = normalizeUid(ev.uid);
            if (uin)
                selfState.uin = uin;
            if (uid)
                selfState.uid = uid;
            if (ev.nickname)
                selfState.nickname = ev.nickname;
        }
        if (!selfState.uin || !selfState.uid) {
            await refreshSelf();
        }
    });

    const initializedFeatures: MainFeature[] = [];
    for (const feature of features) {
        try {
            feature.init(env);
            initializedFeatures.push(feature);
            log.info(`Feature loaded: ${feature.id}`);
        }
        catch (err) {
            log.error(
                `Failed to initialize feature "${feature.id}": ${String(err)}`,
            );
            try {
                feature.dispose?.();
            }
            catch (disposeErr) {
                log.error(
                    `Failed to rollback feature "${feature.id}" after init error: ${String(disposeErr)}`,
                );
            }
        }
    }

    const unsubConfig = config.onChange((next, prev) => {
        for (const feature of initializedFeatures) {
            if (!feature.onConfigChange)
                continue;
            try {
                feature.onConfigChange(next, prev);
            }
            catch (err) {
                log.error(
                    `Feature "${feature.id}" onConfigChange error: ${String(err)}`,
                );
            }
        }
    });

    ctx.onUnload(() => {
        unsubConfig();
        ctx.bridge.unhandle(getStatusHandlerId);
        for (const feature of initializedFeatures.toReversed()) {
            try {
                feature.dispose?.();
            }
            catch (err) {
                log.error(
                    `Feature "${feature.id}" dispose error: ${String(err)}`,
                );
            }
        }
        initializedFeatures.length = 0;
        config.dispose();
        log.info(`${ctx.name} unloaded`);
    });

    log.info(
        `${ctx.name} v${PLUGIN_VERSION} loaded (CloverCore ${ctx.version}, QQ ${ctx.qqVersion}, mode=${ctx.env.mode})`,
    );
}

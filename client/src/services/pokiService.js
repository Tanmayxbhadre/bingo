import { sounds } from './soundEffects.js';

/** Non-blocking adapter for the existing Poki monetization integration. */
export class PokiService {
  constructor() {
    this.isInitialized = false;
    this.hasAdblock = false;
    this.isPokiEnvironment = false;
    this.initPromise = null;
    this.activeBreak = null;
    this.playing = false;
  }

  get sdk() { return typeof window === 'undefined' ? null : window.PokiSDK; }

  init() {
    const sdk = this.sdk;
    if (!sdk) return Promise.resolve();
    if (this.initPromise) return this.initPromise;
    this.isPokiEnvironment = true;
    try { sdk.gameLoadingStart(); } catch {}
    this.initPromise = Promise.resolve().then(() => sdk.init())
      .then(() => { this.hasAdblock = false; }, () => { this.hasAdblock = true; })
      .then(() => {
        this.isInitialized = true;
        try { sdk.gameLoadingFinished(); } catch {}
        // The async SDK may arrive after the user has already entered a game.
        if (this.playing) this.gameplayStart();
      });
    return this.initPromise;
  }

  gameplayStart() {
    this.playing = true;
    if (this.isInitialized) { try { this.sdk?.gameplayStart(); } catch {} }
  }

  gameplayStop() {
    this.playing = false;
    if (this.isInitialized) { try { this.sdk?.gameplayStop(); } catch {} }
  }

  async adBreak(method) {
    if (!this.isInitialized || !this.sdk) return false;
    // Never request overlapping ads (e.g. a double-tap on Play Again).
    if (this.activeBreak) {
      try { await this.activeBreak; } catch {}
      return false;
    }
    const restoreAudio = sounds.suspendForAd();
    const pending = Promise.resolve().then(() => this.sdk[method]());
    this.activeBreak = pending;
    try { return Boolean(await pending); }
    catch { return false; }
    finally { restoreAudio(); this.activeBreak = null; }
  }

  commercialBreak() { return this.adBreak('commercialBreak'); }
  rewardedBreak() { return this.adBreak('rewardedBreak'); }
}

export const poki = new PokiService();

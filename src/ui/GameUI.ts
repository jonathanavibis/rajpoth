import { GameEngine } from '../core/GameEngine';
import { t } from '../core/i18n';
import bangladeshData from '../data/bangladesh.json';
import { GameSettings, GraphicsQuality, HudSnapshot, Language, ShopDef, WeatherMode } from '../types/game';

export class GameUI {
  private root: HTMLElement;
  private hudLayer!: HTMLElement;
  private menuLayer!: HTMLElement;
  private modalLayer!: HTMLElement;
  private minimapCanvas!: HTMLCanvasElement;
  private toastEl!: HTMLElement;
  private mobileLayer!: HTMLElement;

  private hpFill!: HTMLElement;
  private stamFill!: HTMLElement;
  private cashEl!: HTMLElement;
  private wantedEl!: HTMLElement;
  private metaEl!: HTMLElement;
  private weaponEl!: HTMLElement;
  private vehicleEl!: HTMLElement;
  private missionBanner!: HTMLElement;
  private promptPill!: HTMLElement;
  private crosshairEl!: HTMLElement;

  private toastTimer = 0;

  constructor(private engine: GameEngine, rootEl: HTMLElement) {
    this.root = rootEl;
    this.buildBaseDOM();
    this.showMainMenu();
  }

  private lang(): Language {
    return this.engine.saveState.settings.language;
  }

  private buildBaseDOM(): void {
    this.root.innerHTML = `
      <div id="hud-layer" class="hidden">
        <div id="crosshair" class="crosshair"></div>
        <div id="prompt-pill" class="prompt-pill hidden"></div>
        <div id="mission-banner" class="mission-banner hidden"></div>

        <div class="hud-top-right">
          <div id="hud-wanted" class="wanted-stars"></div>
          <div id="hud-cash" class="hud-cash-big">৳4,500</div>
          <div id="hud-meta" class="hud-pill">KHULNA • INAN • 10:30</div>
          <div id="hud-weapon" class="hud-pill" style="border-right-color:#06b6d4">Shonar-9 Pistol 12 | 36</div>
        </div>

        <div class="hud-bottom-left">
          <div class="minimap-wrap">
            <canvas id="minimap-canvas" width="186" height="146"></canvas>
          </div>
          <div class="bars-row">
            <div class="stat-bar"><div id="hp-fill" class="stat-fill-hp" style="width:100%"></div></div>
            <div class="stat-bar"><div id="stam-fill" class="stat-fill-stam" style="width:100%"></div></div>
          </div>
          <div class="btn-row interactive" style="margin-top:2px;gap:6px">
            <button id="btn-hud-phone" class="btn btn-primary" style="padding:5px 10px;font-size:0.74rem">Phone (P)</button>
            <button id="btn-hud-map" class="btn" style="padding:5px 10px;font-size:0.74rem">Map (M)</button>
            <button id="btn-hud-pause" class="btn" style="padding:5px 10px;font-size:0.74rem">Menu</button>
          </div>
        </div>

        <div id="hud-vehicle" class="hud-bottom-right hidden"></div>
        <div id="controls-bar" class="controls-bar"></div>
      </div>

      <div id="mobile-controls" class="hidden">
        <div id="joystick-zone" class="joystick-zone">
          <div id="joystick-knob" class="joystick-knob"></div>
        </div>
        <div id="touch-look-zone" class="touch-look-zone"></div>
        <div class="mobile-actions">
          <button id="mob-fire" class="mob-btn">FIRE</button>
          <button id="mob-jump" class="mob-btn">JUMP</button>
          <button id="mob-veh" class="mob-btn">VEH</button>
          <button id="mob-act" class="mob-btn">ACT</button>
          <button id="mob-char" class="mob-btn">CHAR</button>
          <button id="mob-horn" class="mob-btn">HORN</button>
        </div>
      </div>

      <div id="menu-layer" class="menu-sidebar-overlay interactive"></div>
      <div id="modal-layer" class="overlay-screen interactive hidden"></div>
      <div id="toast-banner" class="toast-banner hidden"></div>
    `;

    this.hudLayer = this.root.querySelector('#hud-layer')!;
    this.menuLayer = this.root.querySelector('#menu-layer')!;
    this.modalLayer = this.root.querySelector('#modal-layer')!;
    this.minimapCanvas = this.root.querySelector('#minimap-canvas')!;
    this.toastEl = this.root.querySelector('#toast-banner')!;
    this.mobileLayer = this.root.querySelector('#mobile-controls')!;

    this.hpFill = this.root.querySelector('#hp-fill')!;
    this.stamFill = this.root.querySelector('#stam-fill')!;
    this.cashEl = this.root.querySelector('#hud-cash')!;
    this.wantedEl = this.root.querySelector('#hud-wanted')!;
    this.metaEl = this.root.querySelector('#hud-meta')!;
    this.weaponEl = this.root.querySelector('#hud-weapon')!;
    this.vehicleEl = this.root.querySelector('#hud-vehicle')!;
    this.missionBanner = this.root.querySelector('#mission-banner')!;
    this.promptPill = this.root.querySelector('#prompt-pill')!;
    this.crosshairEl = this.root.querySelector('#crosshair')!;

    this.root.querySelector('#btn-hud-phone')!.addEventListener('click', () => {
      this.engine.setPaused(true);
      this.showPhoneModal('home');
    });
    this.root.querySelector('#btn-hud-map')!.addEventListener('click', () => {
      this.engine.setPaused(true);
      this.showMapModal();
    });
    this.root.querySelector('#btn-hud-pause')!.addEventListener('click', () => {
      this.engine.setPaused(true);
      this.showPauseMenu();
    });

    this.bindMobileControls();
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyP' && !this.menuLayer.classList.contains('hidden') === false) {
        this.engine.setPaused(true);
        this.showPhoneModal('home');
      }
    });
  }

  private bindMobileControls(): void {
    const joyZone = this.root.querySelector('#joystick-zone') as HTMLElement;
    const knob = this.root.querySelector('#joystick-knob') as HTMLElement;
    const lookZone = this.root.querySelector('#touch-look-zone') as HTMLElement;

    let joyId: number | null = null;
    let joyOrigin = { x: 0, y: 0 };

    joyZone.addEventListener('touchstart', (e) => {
      const touch = e.changedTouches[0];
      joyId = touch.identifier;
      const rect = joyZone.getBoundingClientRect();
      joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    });

    joyZone.addEventListener('touchmove', (e) => {
      for (const touch of Array.from(e.changedTouches)) {
        if (touch.identifier === joyId) {
          const dx = touch.clientX - joyOrigin.x;
          const dy = touch.clientY - joyOrigin.y;
          const maxR = 40;
          const dist = Math.min(maxR, Math.hypot(dx, dy));
          const ang = Math.atan2(dy, dx);
          const nx = Math.cos(ang) * dist;
          const ny = Math.sin(ang) * dist;
          knob.style.transform = `translate(${nx}px, ${ny}px)`;
          this.engine.input.setVirtualMove(nx / maxR, -ny / maxR);
        }
      }
    });

    const resetJoy = () => {
      joyId = null;
      knob.style.transform = 'translate(0px, 0px)';
      this.engine.input.setVirtualMove(0, 0);
    };
    joyZone.addEventListener('touchend', resetJoy);
    joyZone.addEventListener('touchcancel', resetJoy);

    let lastLook: { x: number; y: number } | null = null;
    lookZone.addEventListener('touchstart', (e) => {
      const t0 = e.changedTouches[0];
      lastLook = { x: t0.clientX, y: t0.clientY };
    });
    lookZone.addEventListener('touchmove', (e) => {
      if (!lastLook) return;
      const t0 = e.changedTouches[0];
      this.engine.input.addTouchLook(t0.clientX - lastLook.x, t0.clientY - lastLook.y);
      lastLook = { x: t0.clientX, y: t0.clientY };
    });
    lookZone.addEventListener('touchend', () => {
      lastLook = null;
    });

    const holdBtn = (id: string, key: 'fire' | 'jump') => {
      const el = this.root.querySelector(id)!;
      el.addEventListener('touchstart', (e) => {
        e.preventDefault();
        this.engine.input.setVirtualButtons({ [key]: true });
      });
      el.addEventListener('touchend', () => this.engine.input.setVirtualButtons({ [key]: false }));
    };
    holdBtn('#mob-fire', 'fire');
    holdBtn('#mob-jump', 'jump');

    this.root.querySelector('#mob-veh')!.addEventListener('click', () => this.engine.input.triggerAction('vehicle'));
    this.root.querySelector('#mob-act')!.addEventListener('click', () => this.engine.input.triggerAction('interact'));
    this.root.querySelector('#mob-char')!.addEventListener('click', () => this.engine.input.triggerAction('switchChar'));
    this.root.querySelector('#mob-horn')!.addEventListener('click', () => this.engine.input.triggerAction('horn'));
  }

  showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.toastEl.classList.add('hidden'), 3200);
  }

  showMainMenu(): void {
    const l = this.lang();
    this.hudLayer.classList.add('hidden');
    this.mobileLayer.classList.add('hidden');
    this.modalLayer.classList.add('hidden');
    this.menuLayer.classList.remove('hidden');

    this.menuLayer.innerHTML = `
      <div class="menu-sidebar">
        <h1 class="title-hero">${t(l, 'gameTitle')}</h1>
        <p class="subtitle">${t(l, 'gameSubtitle')}</p>
        <div class="char-strip">
          ${this.engine.characters
            .map(
              (c) => `
            <div class="char-pill">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>${this.engine.saveState.settings.characterNames[c.id] || c.defaultName}</strong>
                <span style="font-size:0.75rem;color:#f59e0b;font-weight:700">${l === 'bn' ? c.roleBn : c.role}</span>
              </div>
              <div style="font-size:0.76rem;color:#a1a1aa;margin-top:3px">${l === 'bn' ? c.storyBn : c.story}</div>
            </div>
          `
            )
            .join('')}
        </div>
        <div class="btn-row" style="flex-direction:column">
          <button id="mm-continue" class="btn btn-primary">${t(l, 'continueGame')}</button>
          <button id="mm-new" class="btn">${t(l, 'newGame')}</button>
          <button id="mm-settings" class="btn">${t(l, 'settings')}</button>
        </div>
        <p style="margin-top:18px;font-size:0.72rem;color:#71717a">
          © OpenStreetMap contributors (ODbL) • ${this.engine.renderer.backendName}
        </p>
      </div>
    `;

    this.menuLayer.querySelector('#mm-continue')!.addEventListener('click', async () => {
      await this.engine.continueGame();
      this.enterPlayView();
    });
    this.menuLayer.querySelector('#mm-new')!.addEventListener('click', async () => {
      try {
        await this.engine.startNewGame();
        this.enterPlayView();
      } catch (err) {
        console.error('NEW_GAME_ERROR:', err, (err as Error)?.stack);
        this.showToast('Error starting game: ' + String(err));
      }
    });
    this.menuLayer.querySelector('#mm-settings')!.addEventListener('click', () => {
      this.showSettingsModal(() => this.showMainMenu());
    });
  }

  enterPlayView(): void {
    this.menuLayer.classList.add('hidden');
    this.modalLayer.classList.add('hidden');
    this.hudLayer.classList.remove('hidden');
    this.root.querySelector('#controls-bar')!.textContent = t(this.lang(), 'controlsHint');
    if (this.engine.input.isTouchDevice) {
      this.mobileLayer.classList.remove('hidden');
    } else {
      this.engine.input.requestPointerLock();
    }
    this.engine.setPaused(false);
  }

  showPhoneModal(tab: 'home' | 'contacts' | 'missions' | 'jobs' | 'bank' | 'politics' | 'camera' = 'home'): void {
    const l = this.lang();
    const s = this.engine.saveState;
    this.modalLayer.classList.remove('hidden');

    let screenHtml = '';
    if (tab === 'home') {
      screenHtml = `
        <div class="grid-2" style="grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px">
          <button data-ptab="map" class="btn" style="padding:12px 6px;font-size:0.74rem">Map</button>
          <button data-ptab="contacts" class="btn" style="padding:12px 6px;font-size:0.74rem">Contacts</button>
          <button data-ptab="missions" class="btn" style="padding:12px 6px;font-size:0.74rem">Missions</button>
          <button data-ptab="jobs" class="btn btn-primary" style="padding:12px 6px;font-size:0.74rem">Jobs</button>
          <button data-ptab="bank" class="btn" style="padding:12px 6px;font-size:0.74rem">Bank</button>
          <button data-ptab="politics" class="btn" style="padding:12px 6px;font-size:0.74rem">Politics</button>
          <button data-ptab="camera" class="btn" style="padding:12px 6px;font-size:0.74rem">Camera</button>
          <button data-ptab="settings" class="btn" style="padding:12px 6px;font-size:0.74rem">Settings</button>
        </div>
        <div class="card" style="margin-top:10px;font-size:0.76rem">
          <strong>Level ${this.engine.playerLevel}</strong> • XP ${this.engine.playerXp}/${this.engine.playerLevel * 120} • ★ ${this.engine.playerRating.toFixed(2)}
        </div>`;
    } else if (tab === 'contacts') {
      screenHtml = `
        <div style="display:flex;flex-direction:column;gap:6px">
          <div class="card" style="padding:8px"><strong>${s.settings.characterNames.inan}</strong><div style="font-size:0.72rem;color:#a1a1aa">Crew Tactician • Khulna</div></div>
          <div class="card" style="padding:8px"><strong>${s.settings.characterNames.jonathan}</strong><div style="font-size:0.72rem;color:#a1a1aa">Wheelman • Chattogram</div></div>
          <div class="card" style="padding:8px"><strong>${s.settings.characterNames.rafi}</strong><div style="font-size:0.72rem;color:#a1a1aa">Courier • Dhaka</div></div>
          <div class="card" style="padding:8px"><strong>${this.engine.politicsData.parties[0].leader}</strong><div style="font-size:0.72rem;color:#34d399">${this.engine.politicsData.parties[0].name}</div></div>
          <div class="card" style="padding:8px"><strong>${this.engine.politicsData.parties[1].leader}</strong><div style="font-size:0.72rem;color:#f87171">${this.engine.politicsData.parties[1].name}</div></div>
        </div>`;
    } else if (tab === 'jobs') {
      screenHtml = `
        <div style="font-size:0.76rem;color:#facc15;margin-bottom:6px">LVL ${this.engine.playerLevel} • ★ ${this.engine.playerRating.toFixed(2)}</div>
        <div style="display:flex;flex-direction:column;gap:6px;max-height:280px;overflow-y:auto">
          ${this.engine.jobsData
            .map(
              (j) => `
            <div class="card" style="padding:8px;display:flex;justify-content:space-between;align-items:center;gap:8px">
              <div>
                <strong style="font-size:0.8rem">${l === 'bn' ? j.nameBn : j.name}</strong>
                <div style="font-size:0.7rem;color:#a1a1aa">৳${j.pay} • +${j.xp} XP</div>
              </div>
              <button data-job="${j.id}" class="btn btn-primary" style="padding:5px 9px;font-size:0.7rem">Work</button>
            </div>`
            )
            .join('')}
        </div>`;
    } else if (tab === 'bank') {
      screenHtml = `
        <div class="card" style="margin-bottom:10px">
          <div style="font-size:0.82rem">${t(l, 'cash')}: <strong style="color:#4ade80">৳${s.cash}</strong></div>
          <div style="font-size:0.82rem;margin-top:4px">${t(l, 'bank')}: <strong style="color:#facc15">৳${s.bankBalance}</strong></div>
        </div>
        <div class="btn-row">
          <button data-pbank="deposit" class="btn btn-primary" style="flex:1">${t(l, 'deposit')}</button>
          <button data-pbank="withdraw" class="btn" style="flex:1">${t(l, 'withdraw')}</button>
        </div>`;
    } else if (tab === 'politics') {
      const gov = this.engine.politicsData.government;
      screenHtml = `
        <div class="card" style="padding:8px;margin-bottom:6px">
          <strong style="font-size:0.8rem">${l === 'bn' ? gov.nameBn : gov.name}</strong>
          <div style="font-size:0.7rem;color:#38bdf8">${gov.parliamentLocation.name} (Dhaka)</div>
        </div>
        ${this.engine.politicsData.parties
          .map(
            (p) => `
          <div class="card" style="padding:8px;margin-bottom:6px;border-left:4px solid ${p.flagPrimary}">
            <strong style="font-size:0.78rem">${l === 'bn' ? p.nameBn : p.name}</strong>
            <div style="font-size:0.7rem;color:#a1a1aa">Leader: ${l === 'bn' ? p.leaderBn : p.leader} • "${l === 'bn' ? p.sloganBn : p.slogan}"</div>
          </div>`
          )
          .join('')}`;
    } else if (tab === 'missions') {
      const list = [...this.engine.missionSys.getRegionMissions()];
      screenHtml = `
        <div style="display:flex;flex-direction:column;gap:6px;max-height:280px;overflow-y:auto">
          ${list
            .map(
              (m) => `
            <div class="card" style="padding:8px">
              <strong style="font-size:0.8rem">${l === 'bn' ? m.titleBn : m.title}</strong>
              <div style="font-size:0.7rem;color:#facc15">Reward: ৳${m.reward}</div>
              <div style="font-size:0.7rem;color:#a1a1aa">${l === 'bn' ? m.descriptionBn : m.description}</div>
            </div>`
            )
            .join('')}
        </div>`;
    } else if (tab === 'camera') {
      const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
      const dataUrl = canvas?.toDataURL?.('image/png') || '';
      screenHtml = `
        <img src="${dataUrl}" alt="Snapshot" style="width:100%;border-radius:6px;border:1px solid #334155"/>
        <div style="font-size:0.72rem;color:#a1a1aa;margin-top:6px">Snapshot captured from live view!</div>`;
    }

    this.modalLayer.innerHTML = `
      <div class="panel" style="width:min(360px,92vw);border-radius:26px;border:3px solid #3f3f46;padding:16px">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,0.1);padding-bottom:8px;margin-bottom:10px">
          <strong style="font-size:0.88rem;letter-spacing:0.06em">RAJPHONE OS • ${tab.toUpperCase()}</strong>
          <button id="phone-home" class="btn" style="padding:3px 8px;font-size:0.7rem">Home</button>
        </div>
        ${screenHtml}
        <div class="btn-row" style="justify-content:center;margin-top:12px">
          <button id="phone-close" class="btn btn-primary" style="width:100%;padding:8px">${t(l, 'resume')}</button>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#phone-home')!.addEventListener('click', () => this.showPhoneModal('home'));
    this.modalLayer.querySelector('#phone-close')!.addEventListener('click', () => this.enterPlayView());

    this.modalLayer.querySelectorAll('[data-ptab]').forEach((el) => {
      el.addEventListener('click', () => {
        const next = (el as HTMLElement).dataset.ptab!;
        if (next === 'map') this.showMapModal();
        else if (next === 'settings') this.showSettingsModal(() => this.showPhoneModal('home'));
        else this.showPhoneModal(next as 'contacts' | 'missions' | 'jobs' | 'bank' | 'politics' | 'camera');
      });
    });

    this.modalLayer.querySelectorAll('[data-job]').forEach((el) => {
      el.addEventListener('click', () => {
        this.engine.completeJob((el as HTMLElement).dataset.job!);
        this.showPhoneModal('jobs');
      });
    });

    this.modalLayer.querySelectorAll('[data-pbank]').forEach((el) => {
      el.addEventListener('click', () => {
        this.engine.performShopAction((el as HTMLElement).dataset.pbank!);
        this.showPhoneModal('bank');
      });
    });
  }

  showPauseMenu(): void {
    const l = this.lang();
    this.modalLayer.classList.remove('hidden');
    this.modalLayer.innerHTML = `
      <div class="panel">
        <h2 style="margin-top:0;text-transform:uppercase;letter-spacing:0.08em">${t(l, 'pause')}</h2>
        <div class="btn-row">
          <button id="pm-resume" class="btn btn-primary">${t(l, 'resume')}</button>
          <button id="pm-map" class="btn">${t(l, 'map')}</button>
          <button id="pm-inv" class="btn">${t(l, 'inventory')}</button>
          <button id="pm-save" class="btn">${t(l, 'saveGame')}</button>
          <button id="pm-settings" class="btn">${t(l, 'settings')}</button>
          <button id="pm-weather" class="btn">Weather: ${this.engine.saveState.weather}</button>
          <button id="pm-main" class="btn btn-danger">${t(l, 'mainMenu')}</button>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#pm-resume')!.addEventListener('click', () => this.enterPlayView());
    this.modalLayer.querySelector('#pm-map')!.addEventListener('click', () => this.showMapModal());
    this.modalLayer.querySelector('#pm-inv')!.addEventListener('click', () => this.showInventoryModal());
    this.modalLayer.querySelector('#pm-save')!.addEventListener('click', () => this.engine.saveProgress());
    this.modalLayer.querySelector('#pm-settings')!.addEventListener('click', () => this.showSettingsModal(() => this.showPauseMenu()));
    this.modalLayer.querySelector('#pm-weather')!.addEventListener('click', () => {
      const modes: WeatherMode[] = ['clear', 'monsoon', 'foggy'];
      const next = modes[(modes.indexOf(this.engine.saveState.weather) + 1) % modes.length];
      this.engine.setWeather(next);
      this.showPauseMenu();
    });
    this.modalLayer.querySelector('#pm-main')!.addEventListener('click', () => this.showMainMenu());
  }

  showMapModal(): void {
    const l = this.lang();
    const cur = this.engine.currentRegion;
    let zoom = 1;
    this.modalLayer.classList.remove('hidden');

    const toSvg = (lat: number, lon: number) => ({
      x: ((lon - 87.9) / 4.9) * 860 + 20,
      y: ((26.75 - lat) / 6.2) * 500 + 20
    });

    const borderPts = bangladeshData.border
      .map(([lat, lon]) => {
        const p = toSvg(lat, lon);
        return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      })
      .join(' ');

    const riversSvg = bangladeshData.rivers
      .map((rv) => {
        const d = rv.points
          .map(([lat, lon], idx) => {
            const p = toSvg(lat, lon);
            return `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        const mid = toSvg(rv.points[Math.floor(rv.points.length / 2)][0], rv.points[Math.floor(rv.points.length / 2)][1]);
        return `<path d="${d}" fill="none" stroke="rgba(6,182,212,0.72)" stroke-width="3.5" stroke-linecap="round"/>
                <text x="${mid.x + 6}" y="${mid.y}" fill="#67e8f9" font-size="10" font-weight="600">${l === 'bn' ? rv.nameBn : rv.name}</text>`;
      })
      .join('');

    const hwSvg = bangladeshData.highways
      .map((hw) => {
        const d = hw.points
          .map(([lat, lon], idx) => {
            const p = toSvg(lat, lon);
            return `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)},${p.y.toFixed(1)}`;
          })
          .join(' ');
        return `<path d="${d}" fill="none" stroke="rgba(245,158,11,0.68)" stroke-width="2.4" stroke-dasharray="6,4"/>`;
      })
      .join('');

    const landscapeSvg = bangladeshData.landscapes
      .map((ls) => {
        const p = toSvg(ls.lat, ls.lon);
        return `<circle cx="${p.x}" cy="${p.y}" r="22" fill="${ls.color}" fill-opacity="0.35" stroke="${ls.color}" stroke-width="1"/>
                <text x="${p.x}" y="${p.y + 3}" text-anchor="middle" fill="#e2e8f0" font-size="9" font-weight="700">${l === 'bn' ? ls.nameBn : ls.name}</text>`;
      })
      .join('');

    const bridgesSvg = bangladeshData.bridges
      .map((br) => {
        const p = toSvg(br.lat, br.lon);
        return `<rect x="${p.x - 5}" y="${p.y - 5}" width="10" height="10" fill="#ef4444" stroke="#fff" stroke-width="1.5"/>
                <text x="${p.x}" y="${p.y + 16}" text-anchor="middle" fill="#fca5a5" font-size="9" font-weight="700">${l === 'bn' ? br.nameBn : br.name}</text>`;
      })
      .join('');

    const pinsSvg = this.engine.regions
      .map((r) => {
        const p = toSvg(r.lat, r.lon);
        const isCur = r.id === cur.id;
        return `
          <g transform="translate(${p.x}, ${p.y})" style="cursor:pointer" data-pin="${r.id}">
            <circle r="${isCur ? 14 : 9}" fill="${isCur ? 'rgba(34,197,94,0.32)' : 'rgba(245,158,11,0.22)'}"/>
            <circle r="${isCur ? 7 : 5.5}" fill="${isCur ? '#22c55e' : '#f59e0b'}" stroke="#090a0f" stroke-width="2"/>
            <text y="-12" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="800">${l === 'bn' ? r.nameBn : r.name}</text>
          </g>`;
      })
      .join('');

    this.modalLayer.innerHTML = `
      <div class="panel" style="width:min(1080px,97vw);max-height:95vh">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <h2 style="margin:0;text-transform:uppercase">${t(l, 'map')} — ${l === 'bn' ? cur.nameBn : cur.name} (12 Cities • 9 Rivers)</h2>
          <div class="btn-row" style="margin:0">
            <button id="map-zoom-in" class="btn" style="padding:6px 12px">+</button>
            <button id="map-zoom-out" class="btn" style="padding:6px 12px">-</button>
            <button id="map-zoom-reset" class="btn" style="padding:6px 12px">Reset</button>
            <button id="map-close" class="btn btn-primary" style="padding:6px 14px">${t(l, 'resume')}</button>
          </div>
        </div>
        <div class="bd-map-board" style="height:440px;overflow:auto">
          <svg id="bd-full-svg" viewBox="0 0 900 540" style="width:100%;height:100%;transform-origin:center center;transition:transform 0.2s">
            <polygon points="${borderPts}" fill="rgba(22,38,44,0.88)" stroke="rgba(255,255,255,0.45)" stroke-width="2"/>
            ${landscapeSvg}
            ${riversSvg}
            ${hwSvg}
            ${bridgesSvg}
            ${pinsSvg}
          </svg>
        </div>
        <div class="grid-2" style="grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">
          ${this.engine.regions
            .map((r) => {
              const isCur = r.id === cur.id;
              const isHighway = cur.highwayLinks.includes(r.id);
              return `
              <div class="card" style="padding:9px">
                <strong style="font-size:0.86rem">${l === 'bn' ? r.nameBn : r.name}</strong>
                <div style="font-size:0.7rem;color:#06b6d4">${r.riverName}</div>
                ${
                  isCur
                    ? `<span style="color:#22c55e;font-size:0.72rem;font-weight:800">CURRENT</span>`
                    : `<button data-region="${r.id}" class="btn btn-primary" style="margin-top:5px;padding:4px 8px;font-size:0.7rem">
                        ${isHighway ? 'Highway' : 'Fast Travel'}
                      </button>`
                }
              </div>`;
            })
            .join('')}
        </div>
        <p style="margin:8px 0 0;font-size:0.72rem;color:#71717a">${bangladeshData.attribution} • Click any city pin or button to travel or set GPS route</p>
      </div>
    `;

    const svgEl = this.modalLayer.querySelector('#bd-full-svg') as HTMLElement;
    const applyZoom = () => {
      svgEl.style.transform = `scale(${zoom})`;
    };
    this.modalLayer.querySelector('#map-zoom-in')!.addEventListener('click', () => {
      zoom = Math.min(2.6, zoom + 0.3);
      applyZoom();
    });
    this.modalLayer.querySelector('#map-zoom-out')!.addEventListener('click', () => {
      zoom = Math.max(0.8, zoom - 0.3);
      applyZoom();
    });
    this.modalLayer.querySelector('#map-zoom-reset')!.addEventListener('click', () => {
      zoom = 1;
      applyZoom();
    });

    const travelTo = async (rid: string) => {
      await this.engine.loadRegion(rid, false);
      this.enterPlayView();
    };

    this.modalLayer.querySelectorAll('[data-region], [data-pin]').forEach((el) => {
      el.addEventListener('click', () => {
        const rid = (el as HTMLElement).dataset.region || (el as HTMLElement).dataset.pin;
        if (rid && rid !== cur.id) {
          void travelTo(rid);
        }
      });
    });
    this.modalLayer.querySelector('#map-close')!.addEventListener('click', () => this.enterPlayView());
  }

  showInventoryModal(): void {
    const l = this.lang();
    const s = this.engine.saveState;
    this.modalLayer.classList.remove('hidden');
    this.modalLayer.innerHTML = `
      <div class="panel">
        <h2 style="margin-top:0;text-transform:uppercase">${t(l, 'inventory')}</h2>
        <p>${t(l, 'cash')}: ৳${s.cash} • ${t(l, 'bank')}: ৳${s.bankBalance}</p>
        <h3>${t(l, 'switchChar')}</h3>
        <div class="btn-row">
          ${this.engine.characters
            .map(
              (c) => `
            <button data-char="${c.id}" class="btn ${s.activeCharacterId === c.id ? 'btn-primary' : ''}">
              ${s.settings.characterNames[c.id] || c.defaultName}
            </button>
          `
            )
            .join('')}
        </div>
        <h3>Weapons</h3>
        <div class="grid-2">
          ${this.engine.weaponsData
            .map((w, idx) => {
              const slot = this.engine.getWeaponSlot(w.id);
              return `
              <div class="card">
                <strong>${l === 'bn' ? w.nameBn : w.name}</strong>
                <div style="font-size:0.8rem;color:#a1a1aa">${slot.owned ? `${t(l, 'owned')} (${slot.mag}/${slot.reserve})` : 'Locked'}</div>
                ${slot.owned ? `<button data-wslot="${idx}" class="btn" style="margin-top:6px;padding:5px 10px">Equip</button>` : ''}
              </div>`;
            })
            .join('')}
        </div>
        <div class="btn-row"><button id="inv-close" class="btn btn-primary">${t(l, 'resume')}</button></div>
      </div>
    `;

    this.modalLayer.querySelectorAll('button[data-char]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.switchCharacter((b as HTMLElement).dataset.char as 'inan' | 'jonathan' | 'rafi');
        this.showInventoryModal();
      });
    });
    this.modalLayer.querySelectorAll('button[data-wslot]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.equipWeapon(Number((b as HTMLElement).dataset.wslot));
        this.enterPlayView();
      });
    });
    this.modalLayer.querySelector('#inv-close')!.addEventListener('click', () => this.enterPlayView());
  }

  showShopModal(shop: ShopDef): void {
    const l = this.lang();
    const s = this.engine.saveState;
    this.modalLayer.classList.remove('hidden');

    let bodyHtml = '';
    if (shop.type === 'bank') {
      bodyHtml = `
        <p>${t(l, 'cash')}: ৳${s.cash} • ${t(l, 'bank')}: ৳${s.bankBalance}</p>
        <div class="btn-row">
          <button data-shop="deposit" class="btn btn-primary">${t(l, 'deposit')}</button>
          <button data-shop="withdraw" class="btn">${t(l, 'withdraw')}</button>
        </div>`;
    } else if (shop.type === 'food') {
      bodyHtml = `<button data-shop="heal" class="btn btn-primary">${t(l, 'healFood')}</button>`;
    } else if (shop.type === 'garage') {
      bodyHtml = `<button data-shop="repair" class="btn btn-primary">${t(l, 'repairVehicle')}</button>`;
    } else if (shop.type === 'clothing') {
      bodyHtml = `<button data-shop="outfit" class="btn btn-primary">${t(l, 'changeOutfit')}</button>`;
    } else if (shop.type === 'weapon') {
      bodyHtml = `<div class="grid-2">${this.engine.weaponsData
        .filter((w) => w.type === 'firearm')
        .map((w) => {
          const slot = this.engine.getWeaponSlot(w.id);
          return `
          <div class="card">
            <strong>${l === 'bn' ? w.nameBn : w.name}</strong>
            <div style="font-size:0.8rem;color:#a1a1aa">DMG ${w.damage} • Mag ${w.magazineSize}</div>
            <button data-weapon="${w.id}" class="btn btn-primary" style="margin-top:8px">
              ${slot.owned ? `${t(l, 'buyAmmo')} (৳${w.ammoPrice})` : `${t(l, 'buyWeapon')} (৳${w.price})`}
            </button>
          </div>`;
        })
        .join('')}</div>`;
    }

    this.modalLayer.innerHTML = `
      <div class="panel">
        <h2 style="margin-top:0">${l === 'bn' ? shop.nameBn : shop.name}</h2>
        ${bodyHtml}
        <div class="btn-row"><button id="shop-close" class="btn">${t(l, 'resume')}</button></div>
      </div>
    `;

    this.modalLayer.querySelectorAll('button[data-shop]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.performShopAction((b as HTMLElement).dataset.shop!);
        this.showShopModal(shop);
      });
    });
    this.modalLayer.querySelectorAll('button[data-weapon]').forEach((b) => {
      b.addEventListener('click', () => {
        this.engine.performShopAction('buy_weapon', (b as HTMLElement).dataset.weapon!);
        this.showShopModal(shop);
      });
    });
    this.modalLayer.querySelector('#shop-close')!.addEventListener('click', () => this.enterPlayView());
  }

  showSettingsModal(onBack: () => void): void {
    const st = this.engine.saveState.settings;
    const l = st.language;
    this.modalLayer.classList.remove('hidden');
    this.modalLayer.innerHTML = `
      <div class="panel">
        <h2 style="margin-top:0;text-transform:uppercase">${t(l, 'settings')}</h2>
        <div class="grid-2">
          <div class="field">
            <label>${t(l, 'language')}</label>
            <select id="set-lang">
              <option value="en" ${st.language === 'en' ? 'selected' : ''}>English</option>
              <option value="bn" ${st.language === 'bn' ? 'selected' : ''}>বাংলা (Bangla)</option>
            </select>
          </div>
          <div class="field">
            <label>${t(l, 'graphics')}</label>
            <select id="set-qual">
              <option value="low" ${st.quality === 'low' ? 'selected' : ''}>${t(l, 'low')}</option>
              <option value="medium" ${st.quality === 'medium' ? 'selected' : ''}>${t(l, 'medium')}</option>
              <option value="high" ${st.quality === 'high' ? 'selected' : ''}>${t(l, 'high')}</option>
            </select>
          </div>
          <div class="field">
            <label>${t(l, 'sensitivity')} (${st.sensitivity.toFixed(1)})</label>
            <input id="set-sens" type="range" min="0.4" max="2.5" step="0.1" value="${st.sensitivity}" />
          </div>
          <div class="field">
            <label>${t(l, 'masterVol')} (${Math.round(st.masterVolume * 100)}%)</label>
            <input id="set-vol" type="range" min="0" max="1" step="0.05" value="${st.masterVolume}" />
          </div>
        </div>
        <h3>${t(l, 'characterNames')}</h3>
        <div class="grid-2">
          <div class="field"><label>Inan</label><input id="name-inan" value="${st.characterNames.inan}" /></div>
          <div class="field"><label>Jonathan</label><input id="name-jonathan" value="${st.characterNames.jonathan}" /></div>
          <div class="field"><label>Rafi</label><input id="name-rafi" value="${st.characterNames.rafi}" /></div>
        </div>
        <div class="btn-row">
          <button id="set-save" class="btn btn-primary">Apply</button>
          <button id="set-back" class="btn">Back</button>
        </div>
      </div>
    `;

    this.modalLayer.querySelector('#set-save')!.addEventListener('click', () => {
      const updated: GameSettings = {
        ...st,
        language: (this.modalLayer.querySelector('#set-lang') as HTMLSelectElement).value as Language,
        quality: (this.modalLayer.querySelector('#set-qual') as HTMLSelectElement).value as GraphicsQuality,
        sensitivity: Number((this.modalLayer.querySelector('#set-sens') as HTMLInputElement).value),
        masterVolume: Number((this.modalLayer.querySelector('#set-vol') as HTMLInputElement).value),
        characterNames: {
          inan: (this.modalLayer.querySelector('#name-inan') as HTMLInputElement).value.trim() || 'Inan',
          jonathan: (this.modalLayer.querySelector('#name-jonathan') as HTMLInputElement).value.trim() || 'Jonathan',
          rafi: (this.modalLayer.querySelector('#name-rafi') as HTMLInputElement).value.trim() || 'Rafi'
        }
      };
      this.engine.applySettings(updated);
      this.engine.saveProgress();
      this.modalLayer.classList.add('hidden');
      onBack();
    });

    this.modalLayer.querySelector('#set-back')!.addEventListener('click', () => {
      this.modalLayer.classList.add('hidden');
      onBack();
    });
  }

  updateHud(snap: HudSnapshot): void {
    this.hpFill.style.width = `${Math.max(0, Math.min(100, (snap.health / snap.maxHealth) * 100))}%`;
    this.stamFill.style.width = `${Math.max(0, Math.min(100, (snap.stamina / snap.maxStamina) * 100))}%`;
    const hh = Math.floor(snap.timeOfDay).toString().padStart(2, '0');
    const mm = Math.floor((snap.timeOfDay % 1) * 60).toString().padStart(2, '0');
    this.metaEl.textContent = `${snap.regionName.toUpperCase()} • ${snap.characterName.toUpperCase()} • ${hh}:${mm} (${snap.fps} FPS)`;
    this.wantedEl.textContent = snap.wantedLevel > 0 ? '★'.repeat(snap.wantedLevel) : '';
    this.cashEl.textContent = `৳${snap.cash.toLocaleString()}`;
    this.weaponEl.textContent = snap.weaponId === 'unarmed' ? snap.weaponName : `${snap.weaponName}  ${snap.mag} | ${snap.reserve}`;
    this.crosshairEl.classList.toggle('hidden', snap.inVehicle);

    const mobFire = this.root.querySelector('#mob-fire');
    const mobVeh = this.root.querySelector('#mob-veh');
    if (mobFire) mobFire.textContent = snap.inVehicle ? 'STOP' : 'FIRE';
    if (mobVeh) mobVeh.textContent = snap.inVehicle ? 'EXIT' : 'VEH';

    if (snap.inVehicle) {
      this.vehicleEl.classList.remove('hidden');
      this.vehicleEl.innerHTML = `<div style="font-size:1.3rem;font-weight:900;color:#f59e0b">${snap.speedKmh} <span style="font-size:0.75rem">KM/H</span></div><div style="font-size:0.75rem;color:#cbd5e1">${snap.vehicleName} • Fuel ${snap.fuelPct}%</div>`;
    } else {
      this.vehicleEl.classList.add('hidden');
    }

    if (snap.activeMission) {
      this.missionBanner.classList.remove('hidden');
      this.missionBanner.innerHTML = `<strong>${snap.activeMission.title}</strong> (${snap.activeMission.timeLeft}s)<div style="font-size:0.78rem;color:#d4d4d8">${snap.activeMission.objective}</div>`;
    } else {
      this.missionBanner.classList.add('hidden');
    }

    if (snap.nearbyPrompt) {
      this.promptPill.textContent = snap.nearbyPrompt;
      this.promptPill.classList.remove('hidden');
    } else {
      this.promptPill.classList.add('hidden');
    }

    this.drawMinimap();
  }

  private drawMinimap(): void {
    const ctx = this.minimapCanvas.getContext('2d');
    if (!ctx) return;
    const w = 186;
    const h = 146;
    const scale = 0.45;
    const focus = this.engine.getFocusPosition();

    ctx.fillStyle = '#0c1017';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w / 2, h / 2);

    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 11;
    for (const rv of this.engine.streamer.getRivers()) {
      ctx.beginPath();
      rv.points.forEach(([x, z], i) => {
        const sx = (x - focus.x) * scale;
        const sy = (z - focus.z) * scale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    for (const r of this.engine.streamer.getRoads()) {
      ctx.strokeStyle = r.kind === 'primary' ? '#d4d4d8' : r.kind === 'goli' ? '#52525b' : '#71717a';
      ctx.lineWidth = r.kind === 'primary' ? 3.5 : r.kind === 'goli' ? 1.4 : 2.2;
      ctx.beginPath();
      r.points.forEach(([x, z], i) => {
        const sx = (x - focus.x) * scale;
        const sy = (z - focus.z) * scale;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }

    for (const s of this.engine.shopsData) {
      if (s.region !== this.engine.currentRegion.id) continue;
      const sx = (s.x - focus.x) * scale;
      const sy = (s.z - focus.z) * scale;
      ctx.fillStyle = s.type === 'weapon' ? '#ef4444' : s.type === 'bank' ? '#f59e0b' : '#06b6d4';
      ctx.fillRect(sx - 3, sy - 3, 6, 6);
    }

    const target = this.engine.missionSys.getActiveTarget();
    if (target) {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo((target.x - focus.x) * scale, (target.z - focus.z) * scale);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc((target.x - focus.x) * scale, (target.z - focus.z) * scale, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(-this.engine.player.yaw);
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

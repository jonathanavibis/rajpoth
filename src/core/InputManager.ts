export interface InputState {
  moveX: number;
  moveY: number;
  lookDeltaX: number;
  lookDeltaY: number;
  jump: boolean;
  sprint: boolean;
  fire: boolean;
  interactPressed: boolean;
  vehicleTogglePressed: boolean;
  hornPressed: boolean;
  switchCharPressed: boolean;
  weaponSlotPressed: number | null;
  pausePressed: boolean;
  mapPressed: boolean;
}

export class InputManager {
  private keys = new Set<string>();
  private mouseDeltaX = 0;
  private mouseDeltaY = 0;
  private touchDeltaX = 0;
  private touchDeltaY = 0;
  private mouseDown = false;
  private virtualFire = false;
  private virtualJump = false;
  private virtualSprint = false;
  private virtualMoveX = 0;
  private virtualMoveY = 0;

  private pendingInteract = false;
  private pendingVehicleToggle = false;
  private pendingHorn = false;
  private pendingSwitchChar = false;
  private pendingWeaponSlot: number | null = null;
  private pendingPause = false;
  private pendingMap = false;

  private sensitivity = 1.0;
  private invertY = false;
  isTouchDevice = false;

  constructor(private canvas: HTMLCanvasElement) {
    this.isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    this.canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
  }

  setSettings(sensitivity: number, invertY: boolean): void {
    this.sensitivity = sensitivity;
    this.invertY = invertY;
  }

  requestPointerLock(): void {
    if (!this.isTouchDevice && document.pointerLockElement !== this.canvas) {
      try {
        Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {
          // Ignore pointer lock rejection in restricted/iframe contexts
        });
      } catch {
        // Ignore synchronous pointer lock error
      }
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  setVirtualMove(x: number, y: number): void {
    this.virtualMoveX = x;
    this.virtualMoveY = y;
  }

  addTouchLook(dx: number, dy: number): void {
    this.touchDeltaX += dx;
    this.touchDeltaY += dy;
  }

  setVirtualButtons(opts: { fire?: boolean; jump?: boolean; sprint?: boolean }): void {
    if (opts.fire !== undefined) this.virtualFire = opts.fire;
    if (opts.jump !== undefined) this.virtualJump = opts.jump;
    if (opts.sprint !== undefined) this.virtualSprint = opts.sprint;
  }

  triggerAction(action: 'interact' | 'vehicle' | 'horn' | 'switchChar' | 'pause' | 'map'): void {
    if (action === 'interact') this.pendingInteract = true;
    if (action === 'vehicle') this.pendingVehicleToggle = true;
    if (action === 'horn') this.pendingHorn = true;
    if (action === 'switchChar') this.pendingSwitchChar = true;
    if (action === 'pause') this.pendingPause = true;
    if (action === 'map') this.pendingMap = true;
  }

  triggerWeaponSlot(slot: number): void {
    this.pendingWeaponSlot = slot;
  }

  poll(): InputState {
    let moveX = 0;
    let moveY = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY -= 1;

    if (Math.abs(this.virtualMoveX) > 0.05 || Math.abs(this.virtualMoveY) > 0.05) {
      moveX = this.virtualMoveX;
      moveY = this.virtualMoveY;
    }

    let gpLookX = 0;
    let gpLookY = 0;
    let gpJump = false;
    let gpFire = false;
    let gpSprint = false;

    const pads = navigator.getGamepads?.() || [];
    const pad = pads[0];
    if (pad) {
      if (Math.abs(pad.axes[0]) > 0.15) moveX = pad.axes[0];
      if (Math.abs(pad.axes[1]) > 0.15) moveY = -pad.axes[1];
      if (Math.abs(pad.axes[2]) > 0.15) gpLookX = pad.axes[2] * 14;
      if (Math.abs(pad.axes[3]) > 0.15) gpLookY = pad.axes[3] * 14;
      gpJump = Boolean(pad.buttons[0]?.pressed);
      gpFire = Boolean(pad.buttons[7]?.pressed);
      gpSprint = Boolean(pad.buttons[10]?.pressed || pad.buttons[4]?.pressed);
    }

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    const ySign = this.invertY ? -1 : 1;
    const lookDeltaX = (this.mouseDeltaX + this.touchDeltaX * 1.4 + gpLookX) * 0.0024 * this.sensitivity;
    const lookDeltaY = (this.mouseDeltaY + this.touchDeltaY * 1.4 + gpLookY) * 0.0022 * this.sensitivity * ySign;

    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.touchDeltaX = 0;
    this.touchDeltaY = 0;

    const state: InputState = {
      moveX,
      moveY,
      lookDeltaX,
      lookDeltaY,
      jump: this.keys.has('Space') || this.virtualJump || gpJump,
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.virtualSprint || gpSprint,
      fire: this.mouseDown || this.virtualFire || gpFire,
      interactPressed: this.pendingInteract,
      vehicleTogglePressed: this.pendingVehicleToggle,
      hornPressed: this.pendingHorn,
      switchCharPressed: this.pendingSwitchChar,
      weaponSlotPressed: this.pendingWeaponSlot,
      pausePressed: this.pendingPause,
      mapPressed: this.pendingMap
    };

    this.pendingInteract = false;
    this.pendingVehicleToggle = false;
    this.pendingHorn = false;
    this.pendingSwitchChar = false;
    this.pendingWeaponSlot = null;
    this.pendingPause = false;
    this.pendingMap = false;

    return state;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.keys.add(e.code);
    if (e.code === 'KeyE') this.pendingVehicleToggle = true;
    if (e.code === 'KeyF') this.pendingInteract = true;
    if (e.code === 'KeyH') this.pendingHorn = true;
    if (e.code === 'Tab') {
      e.preventDefault();
      this.pendingSwitchChar = true;
    }
    if (e.code === 'Escape') this.pendingPause = true;
    if (e.code === 'KeyM') this.pendingMap = true;
    if (e.code === 'Digit1') this.pendingWeaponSlot = 0;
    if (e.code === 'Digit2') this.pendingWeaponSlot = 1;
    if (e.code === 'Digit3') this.pendingWeaponSlot = 2;
    if (e.code === 'Digit4') this.pendingWeaponSlot = 3;
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (document.pointerLockElement === this.canvas) {
      this.mouseDeltaX += e.movementX;
      this.mouseDeltaY += e.movementY;
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseDown = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.mouseDown = false;
    }
  };

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
  }
}

const ANGULAR_SPEED_RADIANS_PER_SECOND = 1.8;

/** Para cima é y negativo na tela e inclinação positiva na câmera. */
export function cameraRotationDelta(x: number, y: number, seconds: number, sensitivity: number): { yaw: number; pitch: number } {
  const step = ANGULAR_SPEED_RADIANS_PER_SECOND * seconds * sensitivity;
  return { yaw: -x * step, pitch: -y * step };
}

/** Um ponteiro controla a câmera; os demais continuam livres para o botão de caminhada. */
export class CameraJoystick {
  private pointerId: number | null = null;

  constructor(
    private readonly base: HTMLElement,
    private readonly thumb: HTMLElement,
    private readonly onInput: (x: number, y: number) => void,
  ) {
    base.addEventListener('pointerdown', this.onPointerDown);
    base.addEventListener('pointermove', this.onPointerMove);
    base.addEventListener('pointerup', this.onPointerEnd);
    base.addEventListener('pointercancel', this.onPointerEnd);
    base.addEventListener('lostpointercapture', this.onPointerEnd);
    window.addEventListener('blur', this.reset);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  reset = (): void => {
    const pointerId = this.pointerId;
    this.pointerId = null;
    if (pointerId !== null && this.base.hasPointerCapture(pointerId)) {
      this.base.releasePointerCapture(pointerId);
    }
    this.base.classList.remove('joystick--active');
    this.thumb.style.transform = 'translate(0px, 0px)';
    this.onInput(0, 0);
  };

  dispose(): void {
    this.reset();
    this.base.removeEventListener('pointerdown', this.onPointerDown);
    this.base.removeEventListener('pointermove', this.onPointerMove);
    this.base.removeEventListener('pointerup', this.onPointerEnd);
    this.base.removeEventListener('pointercancel', this.onPointerEnd);
    this.base.removeEventListener('lostpointercapture', this.onPointerEnd);
    window.removeEventListener('blur', this.reset);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (this.pointerId !== null || (event.pointerType === 'mouse' && event.button !== 0)) return;
    this.pointerId = event.pointerId;
    this.base.setPointerCapture(event.pointerId);
    this.base.classList.add('joystick--active');
    this.update(event);
    event.preventDefault();
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return;
    this.update(event);
    event.preventDefault();
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    if (event.pointerId === this.pointerId) this.reset();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.reset();
  };

  private update(event: PointerEvent): void {
    const bounds = this.base.getBoundingClientRect();
    const travel = Math.max(1, Math.min(bounds.width, bounds.height) * 0.32);
    const dx = event.clientX - (bounds.left + bounds.width / 2);
    const dy = event.clientY - (bounds.top + bounds.height / 2);
    const distance = Math.hypot(dx, dy);
    const clamped = Math.min(distance, travel);
    const x = distance > 0 ? dx / distance : 0;
    const y = distance > 0 ? dy / distance : 0;
    this.thumb.style.transform = `translate(${x * clamped}px, ${y * clamped}px)`;

    const magnitude = clamped / travel;
    const deadZone = 0.12;
    const speed = magnitude <= deadZone ? 0 : (magnitude - deadZone) / (1 - deadZone);
    this.onInput(x * speed, y * speed);
  }
}

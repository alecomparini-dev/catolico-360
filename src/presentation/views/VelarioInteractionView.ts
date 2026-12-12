import type {
  VotiveCandleViewDTO,
  VotiveStandSnapshotDTO,
} from '@application/dtos/VotiveStandDTO';
import {
  ALLOWED_CANDLE_DURATIONS_DAYS,
  VELARIO_SIMULATION_PRESETS,
  type CandleDurationDays,
} from '@domain/entities/VotiveCandleStand';

export interface VelarioInteractionViewHandlers {
  readonly onClose: () => void;
  readonly onSelectSlot: (slotIndex: number) => void;
  readonly onSelectDuration: (days: CandleDurationDays) => void;
  readonly onLightCandle: (payload: {
    readonly slotIndex: number | null;
    readonly durationDays: CandleDurationDays;
    readonly ownerName: string;
    readonly intention: string;
  }) => void;
  readonly onChangeTimeScale: (timeScale: number) => void;
  readonly onJumpDays: (days: number) => void;
  readonly onJumpHours: (hours: number) => void;
  readonly onResetEmpty: () => void;
  readonly onResetCommunity: () => void;
}

export class VelarioInteractionView {
  private readonly doc: Document;
  private rootEl: HTMLElement | null = null;
  private titleEl: HTMLElement | null = null;
  private summaryBadgeEl: HTMLElement | null = null;
  private gridEl: HTMLElement | null = null;
  private slotDetailEl: HTMLElement | null = null;
  private ownerInputEl: HTMLInputElement | null = null;
  private intentionInputEl: HTMLInputElement | null = null;
  private feedbackEl: HTMLElement | null = null;
  private lightBtnEl: HTMLButtonElement | null = null;
  private durationBtns: HTMLButtonElement[] = [];
  private speedBtns: HTMLButtonElement[] = [];

  private handlers: VelarioInteractionViewHandlers | null = null;
  private selectedSlotIndex: number | null = null;
  private selectedDurationDays: CandleDurationDays = 7;
  private latestSnapshot: VotiveStandSnapshotDTO | null = null;

  constructor(doc: Document = document) {
    this.doc = doc;
  }

  bind(handlers: VelarioInteractionViewHandlers): void {
    this.handlers = handlers;
    this.ensureMounted();
  }

  isOpen(): boolean {
    return Boolean(this.rootEl && !this.rootEl.hidden);
  }

  getSelectedSlotIndex(): number | null {
    return this.selectedSlotIndex;
  }

  setSelectedSlotIndex(slotIndex: number | null): void {
    this.selectedSlotIndex = slotIndex;
    if (this.latestSnapshot) {
      this.renderSnapshot(this.latestSnapshot);
    }
  }

  open(snapshot: VotiveStandSnapshotDTO, preferredSlotIndex?: number | null): void {
    this.ensureMounted();
    if (!this.rootEl) return;

    if (typeof preferredSlotIndex === 'number' && preferredSlotIndex >= 0) {
      this.selectedSlotIndex = preferredSlotIndex;
    } else if (
      this.selectedSlotIndex === null ||
      this.selectedSlotIndex >= snapshot.candles.length
    ) {
      const firstFree = snapshot.candles.find((c) => c.isAvailable);
      this.selectedSlotIndex = firstFree ? firstFree.slotIndex : 0;
    }

    this.hideFeedback();
    this.rootEl.hidden = false;
    this.renderSnapshot(snapshot);
  }

  close(): void {
    if (this.rootEl) {
      this.rootEl.hidden = true;
    }
  }

  showFeedback(message: string, kind: 'success' | 'error' = 'success'): void {
    if (!this.feedbackEl) return;
    this.feedbackEl.textContent = message;
    this.feedbackEl.dataset.kind = kind;
    this.feedbackEl.hidden = false;
  }

  hideFeedback(): void {
    if (!this.feedbackEl) return;
    this.feedbackEl.hidden = true;
    this.feedbackEl.textContent = '';
  }

  renderSnapshot(snapshot: VotiveStandSnapshotDTO): void {
    this.latestSnapshot = snapshot;
    if (!this.rootEl || this.rootEl.hidden) return;

    if (this.titleEl) {
      this.titleEl.textContent = snapshot.standName;
    }
    if (this.summaryBadgeEl) {
      this.summaryBadgeEl.textContent = `${snapshot.litCount} acesas • ${snapshot.availableCount} livres`;
    }

    this.renderCandleGrid(snapshot);
    this.renderSelectedSlotInspector(snapshot);
    this.syncDurationButtons();
    this.syncSpeedButtons(snapshot.timeScale);
  }

  private ensureMounted(): void {
    if (this.rootEl) return;

    const existing = this.doc.getElementById('velario-interaction-card');
    if (existing) {
      this.rootEl = existing;
      return;
    }

    const card = this.doc.createElement('aside');
    card.id = 'velario-interaction-card';
    card.className = 'velario-card';
    card.setAttribute('aria-label', 'Velário Digital Católico');
    card.hidden = true;

    const durationPillsHtml = ALLOWED_CANDLE_DURATIONS_DAYS.map(
      (days) =>
        `<button type="button" class="velario-pill-btn" data-velario-duration="${days}">${
          days === 1 ? '1 Dia' : `${days} Dias`
        }</button>`,
    ).join('');

    const speedPillsHtml = VELARIO_SIMULATION_PRESETS.map(
      (preset) =>
        `<button type="button" class="velario-chip-btn" data-velario-speed="${preset.timeScale}">${preset.label}</button>`,
    ).join('');

    card.innerHTML = `
      <header class="velario-header">
        <div class="velario-header-title-wrap">
          <span class="velario-cross-badge" aria-hidden="true">✝</span>
          <div>
            <h2 id="velario-card-title" class="velario-title">Velário Digital</h2>
            <span id="velario-card-summary" class="velario-subtitle">0 acesas • 24 livres</span>
          </div>
        </div>
        <button type="button" id="velario-close-btn" class="velario-close-btn" aria-label="Fechar velário">✕</button>
      </header>

      <div class="velario-body">
        <div class="velario-section">
          <div class="velario-section-head">
            <span>Escolha uma vela (ou clique nela em 3D)</span>
            <small class="velario-legend">
              <i class="v-dot v-dot-lit"></i>Acesa
              <i class="v-dot v-dot-mine"></i>Sua
              <i class="v-dot v-dot-free"></i>Livre
            </small>
          </div>
          <div id="velario-candle-grid" class="velario-grid" role="grid" aria-label="Grade de 24 velas"></div>
        </div>

        <div id="velario-slot-detail" class="velario-slot-detail"></div>

        <div class="velario-section velario-form-box">
          <span class="velario-label">Duração da vela votiva</span>
          <div class="velario-duration-row" role="group" aria-label="Duração em dias">
            ${durationPillsHtml}
          </div>

          <div class="velario-inputs-row">
            <input id="velario-owner-input" class="velario-input" type="text" maxlength="36" placeholder="Seu nome (opcional)">
            <input id="velario-intention-input" class="velario-input" type="text" maxlength="80" placeholder="Intenção ou oração (ex: Pela família)">
          </div>

          <button type="button" id="velario-light-btn" class="velario-light-btn">
            🕯️ Acender Vela de Oração
          </button>
          <p id="velario-feedback" class="velario-feedback" hidden></p>
        </div>

        <details class="velario-sim-box" open>
          <summary class="velario-sim-summary">⏱️ Simular Consumo das Velas (1, 2, 3 e 7 Dias)</summary>
          <div class="velario-sim-content">
            <span class="velario-label">Velocidade da passagem do tempo</span>
            <div class="velario-chip-row">
              ${speedPillsHtml}
            </div>
            <span class="velario-label">Avançar tempo imediatamente</span>
            <div class="velario-chip-row">
              <button type="button" class="velario-chip-btn" data-velario-jump-hours="6">+6h</button>
              <button type="button" class="velario-chip-btn" data-velario-jump-days="1">+1 Dia</button>
              <button type="button" class="velario-chip-btn" data-velario-jump-days="2">+2 Dias</button>
              <button type="button" class="velario-chip-btn" data-velario-jump-days="3">+3 Dias</button>
              <button type="button" class="velario-chip-btn" data-velario-jump-days="7">+7 Dias</button>
            </div>
            <div class="velario-chip-row velario-reset-row">
              <button type="button" id="velario-reset-empty-btn" class="velario-chip-btn">Apagar / Repor Todas</button>
              <button type="button" id="velario-reset-community-btn" class="velario-chip-btn">Exemplo Paróquia</button>
            </div>
          </div>
        </details>
      </div>
    `;

    // Prevent clicks inside the floating card from triggering 3D floor navigation behind it
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    card.addEventListener('click', (e) => e.stopPropagation());
    card.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    this.doc.body.appendChild(card);
    this.rootEl = card;
    this.titleEl = card.querySelector('#velario-card-title');
    this.summaryBadgeEl = card.querySelector('#velario-card-summary');
    this.gridEl = card.querySelector('#velario-candle-grid');
    this.slotDetailEl = card.querySelector('#velario-slot-detail');
    this.ownerInputEl = card.querySelector('#velario-owner-input');
    this.intentionInputEl = card.querySelector('#velario-intention-input');
    this.feedbackEl = card.querySelector('#velario-feedback');
    this.lightBtnEl = card.querySelector('#velario-light-btn');

    card.querySelector('#velario-close-btn')?.addEventListener('click', () => {
      this.handlers?.onClose();
    });

    this.durationBtns = Array.from(
      card.querySelectorAll<HTMLButtonElement>('[data-velario-duration]'),
    );
    for (const btn of this.durationBtns) {
      btn.addEventListener('click', () => {
        const days = Number(btn.dataset.velarioDuration) as CandleDurationDays;
        this.selectedDurationDays = days;
        this.syncDurationButtons();
        this.handlers?.onSelectDuration(days);
      });
    }

    this.speedBtns = Array.from(card.querySelectorAll<HTMLButtonElement>('[data-velario-speed]'));
    for (const btn of this.speedBtns) {
      btn.addEventListener('click', () => {
        const scale = Number(btn.dataset.velarioSpeed);
        if (Number.isFinite(scale)) {
          this.handlers?.onChangeTimeScale(scale);
        }
      });
    }

    card.querySelectorAll<HTMLButtonElement>('[data-velario-jump-days]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const days = Number(btn.dataset.velarioJumpDays);
        if (Number.isFinite(days)) this.handlers?.onJumpDays(days);
      });
    });

    card.querySelectorAll<HTMLButtonElement>('[data-velario-jump-hours]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hours = Number(btn.dataset.velarioJumpHours);
        if (Number.isFinite(hours)) this.handlers?.onJumpHours(hours);
      });
    });

    card.querySelector('#velario-reset-empty-btn')?.addEventListener('click', () => {
      this.handlers?.onResetEmpty();
    });

    card.querySelector('#velario-reset-community-btn')?.addEventListener('click', () => {
      this.handlers?.onResetCommunity();
    });

    this.lightBtnEl?.addEventListener('click', () => {
      this.handlers?.onLightCandle({
        slotIndex: this.selectedSlotIndex,
        durationDays: this.selectedDurationDays,
        ownerName: this.ownerInputEl?.value ?? '',
        intention: this.intentionInputEl?.value ?? '',
      });
    });
  }

  private renderCandleGrid(snapshot: VotiveStandSnapshotDTO): void {
    if (!this.gridEl) return;

    // Render top tier (back row = row 2) down to front tier (row 0) matching visual 3D perspective
    const orderedRows: VotiveCandleViewDTO[][] = [];
    for (let r = snapshot.rows - 1; r >= 0; r--) {
      orderedRows.push(snapshot.candles.filter((c) => c.row === r));
    }
    const orderedCandles = orderedRows.flat();

    if (this.gridEl.children.length !== orderedCandles.length) {
      this.gridEl.innerHTML = '';
      this.gridEl.style.gridTemplateColumns = `repeat(${snapshot.columns}, minmax(0, 1fr))`;

      for (const candle of orderedCandles) {
        const btn = this.doc.createElement('button');
        btn.type = 'button';
        btn.className = 'velario-slot-btn';
        btn.dataset.slotIndex = String(candle.slotIndex);
        btn.innerHTML = `
          <span class="v-slot-flame" aria-hidden="true"></span>
          <span class="v-slot-wax-track"><i class="v-slot-wax-fill"></i></span>
          <span class="v-slot-time"></span>
        `;
        btn.addEventListener('click', () => {
          this.selectedSlotIndex = candle.slotIndex;
          this.hideFeedback();
          this.handlers?.onSelectSlot(candle.slotIndex);
          if (this.latestSnapshot) {
            this.renderSnapshot(this.latestSnapshot);
          }
        });
        this.gridEl.appendChild(btn);
      }
    }

    Array.from(this.gridEl.querySelectorAll<HTMLButtonElement>('.velario-slot-btn')).forEach(
      (btn) => {
        const idx = Number(btn.dataset.slotIndex);
        const c = snapshot.candles[idx];
        if (!c) return;

        btn.classList.toggle('is-selected', idx === this.selectedSlotIndex);
        btn.classList.toggle('is-lit', c.isLit);
        btn.classList.toggle('is-mine', c.isLit && c.isLocalOwner);
        btn.classList.toggle('is-expired', c.status === 'expired');

        const waxPct =
          c.status === 'unlit' ? 100 : c.status === 'expired' ? 12 : Math.round(c.remainingRatio * 100);
        const fillEl = btn.querySelector<HTMLElement>('.v-slot-wax-fill');
        if (fillEl) {
          fillEl.style.height = `${Math.max(10, waxPct)}%`;
        }

        const timeEl = btn.querySelector<HTMLElement>('.v-slot-time');
        if (timeEl) {
          timeEl.textContent =
            c.status === 'unlit'
              ? `#${c.displayNumber}`
              : c.status === 'expired'
                ? 'Fim'
                : c.remainingLabel.split(' ')[0];
        }

        btn.title = c.isLit
          ? `Vela #${c.displayNumber} (${c.durationDays}d) — Restante: ${c.remainingLabel} (${waxPct}% cera)`
          : c.status === 'expired'
            ? `Vela #${c.displayNumber} — Consumida (clique para acender uma nova vela)`
            : `Vela #${c.displayNumber} — Disponível para acender`;
      },
    );
  }

  private renderSelectedSlotInspector(snapshot: VotiveStandSnapshotDTO): void {
    if (!this.slotDetailEl || !this.lightBtnEl) return;
    const selected =
      this.selectedSlotIndex !== null ? snapshot.candles[this.selectedSlotIndex] : null;

    if (!selected) {
      this.slotDetailEl.innerHTML =
        '<span>Selecione um espaço acima para acender ou ver a intenção.</span>';
      this.lightBtnEl.disabled = snapshot.availableCount === 0;
      return;
    }

    if (selected.isLit) {
      const pct = Math.max(1, Math.round(selected.remainingRatio * 100));
      const author = selected.isLocalOwner
        ? 'Sua vela votiva'
        : selected.ownerName
          ? `Acesa por ${this.escapeHtml(selected.ownerName)}`
          : 'Acesa por um fiel';
      const intentionText = selected.intention
        ? `“${this.escapeHtml(selected.intention)}”`
        : 'Intenção silenciosa no coração';

      this.slotDetailEl.innerHTML = `
        <div class="v-detail-head">
          <strong>🕯️ Vela #${selected.displayNumber} • ${author}</strong>
          <span class="v-detail-badge">${selected.durationDays} ${
            selected.durationDays === 1 ? 'dia' : 'dias'
          } • resta ${selected.remainingLabel}</span>
        </div>
        <p class="v-detail-intention">${intentionText}</p>
        <div class="v-detail-progress-bar">
          <div class="v-detail-progress-fill" style="width:${pct}%"></div>
        </div>
        <small class="v-detail-sub">Cera restante: ${pct}% (selecione um espaço livre ou clique abaixo p/ acender no próximo livre)</small>
      `;
      this.lightBtnEl.disabled = snapshot.availableCount === 0;
      this.lightBtnEl.textContent =
        snapshot.availableCount > 0
          ? `🕯️ Acender Nova Vela (${this.selectedDurationDays}d) em Espaço Livre`
          : 'Todas as 24 velas estão acesas';
    } else {
      const stateText =
        selected.status === 'expired'
          ? 'Vela anterior já cumpriu todo o período e foi consumida — pronta para nova vela.'
          : 'Espaço disponível para você acender sua vela de oração.';
      this.slotDetailEl.innerHTML = `
        <div class="v-detail-head">
          <strong>Vela #${selected.displayNumber} • Disponível</strong>
          <span class="v-detail-badge is-free">${
            selected.status === 'expired' ? 'Renovar Espaço' : 'Livre'
          }</span>
        </div>
        <small class="v-detail-sub">${stateText}</small>
      `;
      this.lightBtnEl.disabled = false;
      this.lightBtnEl.textContent = `🕯️ Acender Vela #${selected.displayNumber} (${
        this.selectedDurationDays === 1 ? '1 Dia' : `${this.selectedDurationDays} Dias`
      })`;
    }
  }

  private syncDurationButtons(): void {
    for (const btn of this.durationBtns) {
      const days = Number(btn.dataset.velarioDuration);
      btn.classList.toggle('is-active', days === this.selectedDurationDays);
    }
    if (this.latestSnapshot) {
      this.renderSelectedSlotInspector(this.latestSnapshot);
    }
  }

  private syncSpeedButtons(activeTimeScale: number): void {
    for (const btn of this.speedBtns) {
      const scale = Number(btn.dataset.velarioSpeed);
      btn.classList.toggle('is-active', scale === activeTimeScale);
    }
  }

  private escapeHtml(raw: string): string {
    return raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}

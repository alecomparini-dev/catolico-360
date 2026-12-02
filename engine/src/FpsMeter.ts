/** Média de quadros por segundo em uma janela de aproximadamente um segundo. */
export class FpsMeter {
  private startedAt: number | null = null;
  private frames = 0;

  frame(timestamp: number): number | null {
    if (this.startedAt === null) {
      this.startedAt = timestamp;
      return null;
    }

    this.frames += 1;
    const elapsed = timestamp - this.startedAt;
    if (elapsed < 1000) return null;

    const fps = (this.frames * 1000) / elapsed;
    this.startedAt = timestamp;
    this.frames = 0;
    return fps;
  }

  reset(): void {
    this.startedAt = null;
    this.frames = 0;
  }
}

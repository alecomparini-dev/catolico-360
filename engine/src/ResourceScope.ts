export interface DisposableResource {
  dispose(): void;
}

/** Cada cena registra os recursos de GPU que possui e os libera ao sair. */
export class ResourceScope {
  private readonly resources = new Set<DisposableResource>();
  private disposed = false;

  track<T extends DisposableResource>(resource: T): T {
    if (this.disposed) {
      throw new Error('Não é possível registrar recursos em uma cena encerrada.');
    }

    this.resources.add(resource);
    return resource;
  }

  release(resource: DisposableResource): void {
    if (this.resources.delete(resource)) {
      resource.dispose();
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    for (const resource of this.resources) {
      resource.dispose();
    }
    this.resources.clear();
  }
}

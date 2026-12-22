import './RewardFeed.css';

export interface RewardNotice {
  id: string;
  kind: 'level' | 'daily' | 'achievement';
  title: string;
  detail: string;
}

const DISPLAY_MS = 4600;
const MAX_PENDING = 8;
const CAPTIONS: Record<RewardNotice['kind'], string> = {
  level: 'Tu héroe crece', daily: 'Recompensa diaria', achievement: 'Logro desbloqueado',
};

/** Server-confirmed milestones get their own reading time, separate from errors. */
export class RewardFeed {
  private readonly root = document.createElement('aside');
  private readonly title: HTMLElement;
  private readonly detail: HTMLElement;
  private readonly caption: HTMLElement;
  private readonly count: HTMLElement;
  private readonly pending: RewardNotice[] = [];
  private current?: RewardNotice;
  private timer?: ReturnType<typeof setTimeout>;
  private ready = false;
  private disposed = false;

  constructor(parent: HTMLElement = document.body) {
    this.root.className = 'reward-feed';
    this.root.dataset.rewardFeed = '';
    this.root.hidden = true;
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');
    this.root.setAttribute('aria-atomic', 'true');
    this.root.innerHTML = `
      <div class="reward-feed__seal" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none"><path d="M24 4 41 24 24 44 7 24Z"/><path d="m24 13 9 11-9 11-9-11Z"/><path d="M4 24h7m26 0h7M24 0v8m0 32v8"/></svg></div>
      <div class="reward-feed__copy"><div class="reward-feed__caption"></div><div class="reward-feed__title" data-reward-title></div><p class="reward-feed__detail"></p></div>
      <span class="reward-feed__count" aria-hidden="true"></span>`;
    this.title = this.root.querySelector('[data-reward-title]')!;
    this.detail = this.root.querySelector('.reward-feed__detail')!;
    this.caption = this.root.querySelector('.reward-feed__caption')!;
    this.count = this.root.querySelector('.reward-feed__count')!;
    parent.appendChild(this.root);
  }

  /** The login reward must wait until the creation prologue has been dismissed. */
  start(): void {
    if (this.disposed) return;
    this.ready = true;
    this.showNext();
  }

  push(notice: RewardNotice): void {
    if (this.disposed || notice.id === this.current?.id || this.pending.some(item => item.id === notice.id)) return;
    if (this.pending.length >= MAX_PENDING) this.pending.shift();
    this.pending.push(notice);
    this.updateCount();
    this.showNext();
  }

  private showNext(): void {
    if (!this.ready || this.current || this.disposed) return;
    this.current = this.pending.shift();
    this.root.hidden = !this.current;
    if (!this.current) return;
    this.root.dataset.kind = this.current.kind;
    this.caption.textContent = CAPTIONS[this.current.kind];
    this.title.textContent = this.current.title;
    this.detail.textContent = this.current.detail;
    this.updateCount();
    this.root.classList.remove('reward-feed--arriving');
    void this.root.offsetWidth;
    this.root.classList.add('reward-feed--arriving');
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.current = undefined;
      this.showNext();
    }, DISPLAY_MS);
  }

  private updateCount(): void {
    this.count.hidden = this.pending.length === 0;
    this.count.textContent = this.pending.length ? `+${this.pending.length}` : '';
  }

  dispose(): void {
    this.disposed = true;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    this.pending.length = 0;
    this.current = undefined;
    this.root.remove();
  }
}

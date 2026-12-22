import { getSupportDestination, resolveSupportDestination } from '../commerce/support.js';
import './SupportPanel.css';

export interface SupportPanelOptions {
  /** Omit to use VITE_SUPPORT_URL; null explicitly keeps contributions disabled. */
  supportUrl?: string | null;
}

let nextSupportPanelId = 0;

/** Optional support information, isolated from character progression and purchases. */
export class SupportPanel {
  private readonly root = document.createElement('div');
  private readonly dialog = document.createElement('section');
  private readonly closeButton = document.createElement('button');
  private readonly backButton = document.createElement('button');
  private readonly inertElements = new Map<Element, boolean>();
  private previousFocus: HTMLElement | null = null;
  private disposed = false;

  constructor(parent: HTMLElement = document.body, options: SupportPanelOptions = {}) {
    const destination = options.supportUrl === undefined
      ? getSupportDestination()
      : resolveSupportDestination(options.supportUrl);
    const id = `aden-support-${++nextSupportPanelId}`;
    this.root.className = 'aden-support';
    this.root.dataset.supportPanel = '';
    this.root.hidden = true;
    this.dialog.className = 'aden-support__dialog';
    this.dialog.setAttribute('role', 'dialog');
    this.dialog.setAttribute('aria-modal', 'true');
    this.dialog.setAttribute('aria-labelledby', `${id}-title`);
    this.dialog.setAttribute('aria-describedby', `${id}-description`);
    this.dialog.tabIndex = -1;

    this.closeButton.type = 'button';
    this.closeButton.className = 'aden-support__close';
    this.closeButton.dataset.supportClose = '';
    this.closeButton.setAttribute('aria-label', 'Cerrar aportes');
    this.closeButton.textContent = '×';
    this.closeButton.addEventListener('click', () => this.close());

    const crest = document.createElement('span');
    crest.className = 'aden-support__crest';
    crest.setAttribute('aria-hidden', 'true');
    crest.textContent = 'A';
    const title = document.createElement('h2');
    title.id = `${id}-title`;
    title.textContent = 'Un mundo que vale la pena sostener';
    const description = document.createElement('p');
    description.id = `${id}-description`;
    description.className = 'aden-support__intro';
    description.textContent = 'Si disfrutás de Aden, podés acompañar su desarrollo con un aporte voluntario.';

    const promise = document.createElement('div');
    promise.className = 'aden-support__promise';
    const free = document.createElement('h3');
    free.textContent = 'Jugar es gratis';
    const terms = document.createElement('p');
    terms.textContent = 'Aportar no otorga ventajas, objetos ni acceso exclusivo. Tu aventura sigue igual, aportes o no.';
    promise.append(free, terms);

    const actionArea = document.createElement('div');
    actionArea.className = 'aden-support__actions';
    const explanation = document.createElement('p');
    explanation.className = 'aden-support__status';
    explanation.id = `${id}-status`;
    let action: HTMLAnchorElement | HTMLButtonElement;
    if (destination) {
      action = document.createElement('a');
      action.href = destination.href;
      action.target = '_blank';
      action.rel = 'noopener noreferrer';
      action.textContent = 'Ir al sitio de aportes';
      explanation.textContent = `Se abre ${destination.hostname} en una pestaña nueva. Revisá allí el importe y las condiciones antes de confirmar.`;
    } else {
      action = document.createElement('button');
      action.type = 'button';
      action.disabled = true;
      action.textContent = 'Aportes aún no disponibles';
      explanation.textContent = 'Todavía no habilitamos un medio de aportes. Mientras tanto, podés entrar y jugar gratis.';
    }
    action.className = 'aden-support__action';
    action.dataset.supportAction = '';
    action.setAttribute('aria-describedby', explanation.id);
    const back = this.backButton;
    back.type = 'button';
    back.className = 'aden-support__back';
    back.dataset.supportBack = '';
    back.textContent = 'Volver a Aden';
    back.addEventListener('click', () => this.close());
    actionArea.append(action, explanation, back);
    this.dialog.append(this.closeButton, crest, title, description, promise, actionArea);
    this.root.append(this.dialog);
    this.root.addEventListener('click', event => {
      event.stopPropagation();
      if (event.target === this.root) this.close();
    });
    // Keep pointer gestures on this overlay away from gameplay controls.
    this.root.addEventListener('pointerdown', event => event.stopPropagation());
    parent.append(this.root);
  }

  open(): void {
    if (this.disposed || !this.root.hidden) return;
    this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.root.hidden = false;
    // Also covers a panel mounted inside a nested application container.
    let current: Element = this.root;
    while (current.parentElement) {
      for (const sibling of current.parentElement.children) {
        if (sibling === current) continue;
        this.inertElements.set(sibling, sibling.hasAttribute('inert'));
        sibling.setAttribute('inert', '');
      }
      current = current.parentElement;
      if (current === document.body) break;
    }
    document.addEventListener('keydown', this.onKeyDown, true);
    document.addEventListener('focusin', this.onFocusIn, true);
    this.closeButton.focus();
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    document.removeEventListener('keydown', this.onKeyDown, true);
    document.removeEventListener('focusin', this.onFocusIn, true);
    for (const [element, wasInert] of this.inertElements) {
      if (!wasInert) element.removeAttribute('inert');
    }
    this.inertElements.clear();
    if (this.previousFocus?.isConnected) this.previousFocus.focus();
    this.previousFocus = null;
  }

  dispose(): void {
    this.close();
    this.disposed = true;
    this.root.remove();
  }

  private readonly onFocusIn = (event: FocusEvent): void => {
    if (event.target instanceof Node && !this.dialog.contains(event.target)) this.closeButton.focus();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    // Gameplay listens globally; modal keystrokes belong to this dialog.
    event.stopImmediatePropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'Tab') return;
    if (document.activeElement === this.dialog) {
      event.preventDefault();
      (event.shiftKey ? this.backButton : this.closeButton).focus();
    } else if (event.shiftKey && document.activeElement === this.closeButton) {
      event.preventDefault(); this.backButton.focus();
    } else if (!event.shiftKey && document.activeElement === this.backButton) {
      event.preventDefault(); this.closeButton.focus();
    }
  };
}

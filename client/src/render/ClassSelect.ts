import {CharacterCustomizer} from './CharacterCustomizer.js';
import { CLASSES, CLASS_ORDER, feminineClassName, defaultAppearance, type CharacterAppearanceV1, type CharacterGender } from '@aden/shared';
import type { CharacterFactory } from './CharacterFactory.js';
import { HeroPreview } from './HeroPreview.js';
import './ClassSelect.css';

const ROLES: Record<string, string> = {
  knight: 'Escudo de la vanguardia. Mucha vida y defensa.',
  mage: 'Fuego y escarcha. Daño mágico y control.',
  barbarian: 'Fuerza implacable. Combate cuerpo a cuerpo.',
  rogue: 'Acero entre las sombras. Velocidad y precisión.',
  ranger: 'Ataque a distancia. Dominio del terreno.',
};
const GLYPHS: Record<string, string> = { knight: '♜', mage: '✧', barbarian: '⚔', rogue: '◆', ranger: '➶' };
const CLASS_STORIES: Record<string, { role: string; story: string; strength: string }> = {
  knight: { role: 'La primera línea', story: 'Donde otros retroceden, vos levantás el escudo. Resistís el golpe, protegés a tu grupo y abrís el camino hacia el próximo jefe.', strength: 'Defensa y combate cercano' },
  mage: { role: 'El poder de lo arcano', story: 'Convertí la magia en tu ventaja. Combiná fuego, escarcha y control para dominar a tus enemigos antes de que lleguen a vos.', strength: 'Magia y control del combate' },
  barbarian: { role: 'La fuerza desatada', story: 'Entrá de lleno en la pelea. Tu fuerza marca el ritmo de cada encuentro y convierte el combate cercano en tu territorio.', strength: 'Fuerza y presión cuerpo a cuerpo' },
  rogue: { role: 'El filo de las sombras', story: 'Buscá la oportunidad y atacá con precisión. Cada movimiento te acerca al momento de atravesar la defensa enemiga.', strength: 'Velocidad y precisión' },
  ranger: { role: 'El horizonte es tuyo', story: 'Elegí la distancia, encontrá tu objetivo y soltá la flecha. El terreno es tu aliado cuando sabés dónde dar el próximo paso.', strength: 'Arco y combate a distancia' },
};
export type LoginMode = 'login' | 'create';
export interface LoginResult { name: string; className: string; password: string; mode: LoginMode; gender: CharacterGender; appearance?:CharacterAppearanceV1 }

export type CharacterPreview=Pick<HeroPreview,'show'|'rotate'|'zoom'|'focus'|'setVisible'|'dispose'>;
export interface ClassSelectOptions {loadAssets?:()=>Promise<void>;createPreview?:(host:HTMLElement,factory:CharacterFactory)=>CharacterPreview;onSupport?:()=>void}
export class ClassSelect {
  private readonly root = document.createElement('div');
  private resolver: ((v: LoginResult) => void) | null = null;
  private selected = 'knight';
  private gender: CharacterGender = 'male';
  private mode: LoginMode = 'login';
  private readonly nameInput: HTMLInputElement;
  private readonly passwordInput: HTMLInputElement;
  private readonly errorDiv: HTMLDivElement;
  private readonly enterBtn: HTMLButtonElement;
  private readonly creation: HTMLElement;
  private readonly caption: HTMLElement;
  private readonly cards = new Map<string, HTMLButtonElement>();
  private preview?:CharacterPreview;
  private readonly customizer:CharacterCustomizer;
  private readonly assetStatus:HTMLElement;
  private readonly retry:HTMLButtonElement;
  private assetsReady=false;private loading=false;private removed=false;
  private assetsResolved!:()=>void;
  readonly ready=new Promise<void>(resolve=>{this.assetsResolved=resolve;});
  private focusTimer?: ReturnType<typeof setTimeout>;
  private readonly stage: HTMLElement;
  private previewObserver?: IntersectionObserver;
  private stageVisible = true;

  constructor(parent: HTMLElement = document.body, private readonly factory?:CharacterFactory, private readonly options:ClassSelectOptions={}) {
    this.root.className = 'character-select aden-scroll';
    this.root.hidden = true;
    this.root.innerHTML = `
      <header class="character-brand"><div class="character-wordmark"><span aria-hidden="true">♜</span><div><h1>ADEN</h1><p>El asedio de Aden</p></div></div><nav aria-label="Descubrí el juego"><button type="button" data-open-classes>Las clases</button><button type="button" data-open-controls>Cómo jugar</button><button type="button" data-open-support>Apoyar Aden</button></nav></header>
      <div class="character-layout">
        <section class="character-welcome" aria-label="Descubrí Aden">
          <p class="character-world-note"><span aria-hidden="true"></span> RPG multijugador · Gratis en tu navegador</p>
          <h2>Un reino en sombras.<br>Tu leyenda empieza acá.</h2>
          <p class="character-welcome-copy">El bosque guarda secretos. Las criptas, tesoros. <br>Y al otro lado de la oscuridad, tu próximo desafío. <br>Elegí tu clase y enfrentá la maldición de Nihil.</p>
          <div class="character-hero-actions"><button type="button" class="character-start">Comenzá tu aventura <span aria-hidden="true">⚔</span></button><button type="button" class="character-explore" data-open-classes>Descubrí tu clase</button></div>
          <p class="character-first-steps">Sin descargar. Sin pagar para empezar.<span>Para computadora, con mouse y teclado. Rowan te guía en tu primera misión.</span></p>
        </section>
        <section class="character-creation" aria-label="Diseño del personaje">
          <div class="character-stage"><div class="character-canvas"></div>
            <div class="character-caption" aria-live="polite"></div>
            <div class="character-rotate"><button type="button" aria-label="Girar a la izquierda">↶</button><span>Girá tu personaje</span><button type="button" aria-label="Girar a la derecha">↷</button></div>
          </div>
          <fieldset class="character-gender"><legend>Apariencia</legend>
            <label><input type="radio" name="character-gender" value="male" checked> Masculino</label>
            <label><input type="radio" name="character-gender" value="female"> Femenino</label>
          </fieldset>
          <div class="character-camera" aria-label="Encuadre"><button type="button" data-focus="body" aria-pressed="true">Cuerpo</button><button type="button" data-focus="face" aria-pressed="false">Rostro</button><button type="button" data-zoom="-180" aria-label="Acercar">+</button><button type="button" data-zoom="180" aria-label="Alejar">−</button></div><p class="character-hint">Mismas habilidades y atributos en ambas apariencias.</p>
        </section>
        <form class="character-form">
          <div class="character-tabs" role="tablist" aria-label="Acceso">
            <button type="button" role="tab" data-mode="login">Entrar</button>
            <button type="button" role="tab" data-mode="create">Crear personaje</button>
          </div>
          <div class="character-form-heading"><h2>Volvé a tu aventura</h2><p>Tu personaje y su próximo destino te esperan.</p></div>
          <div class="character-class-picker"><h2>Elegí tu clase</h2><div class="character-classes" role="group" aria-label="Clase"></div><div class="character-cosmetics"></div></div>
          <div class="character-credentials">
            <label>Nombre del personaje<input type="text" maxlength="16" autocomplete="username" placeholder="Tu nombre en Aden" required></label>
            <label>Contraseña<input type="password" minlength="4" maxlength="40" autocomplete="current-password" placeholder="Al menos 4 caracteres" required></label>
          </div>
          <p class="character-assets" role="status">Cargando personajes…</p><button class="character-retry" type="button" hidden>Reintentar carga</button><div class="character-error" role="alert"></div>
          <button type="submit" class="character-enter">Entrar a Aden</button>
          <p class="character-entry-note">Jugá desde una computadora, con mouse y teclado.</p>
        </form>
      </div>
      <section class="character-discover" aria-label="Tu aventura en Aden">
        <article><span aria-hidden="true">⚔</span><div><h3>Un combate más. Un hallazgo más.</h3><p>Dominá tus habilidades, encontrá equipo y preparate para enfrentar a los jefes.</p></div></article>
        <article><span aria-hidden="true">♜</span><div><h3>Más allá de las murallas</h3><p>Del bosque de Umbra a las criptas. Una campaña que te lleva cada vez más lejos.</p></div></article>
        <article><span aria-hidden="true">✧</span><div><h3>Las mejores historias se comparten</h3><p>Reuní a tu grupo, combiná habilidades e intercambiá ese equipo que le falta a un aliado.</p></div></article>
      </section>
      <section class="character-showcase" aria-labelledby="character-showcase-heading">
        <div class="character-showcase-heading"><div><p>Cinco clases. Tu forma de jugar.</p><h2 id="character-showcase-heading">Encontrá tu lugar en Aden.</h2></div><span>Personajes reales del juego<br>Giralo para verlo desde otro ángulo</span></div>
        <div class="character-showcase-classes" role="group" aria-label="Explorar las clases"></div>
        <div class="character-showcase-body"><div class="character-showcase-story" aria-live="polite"><p data-class-role></p><h3 data-class-name></h3><p data-class-story></p><div class="character-class-strength"><span aria-hidden="true">◇</span><span data-class-strength></span></div><button type="button" class="character-showcase-play">Crear mi personaje</button></div><div class="character-showcase-preview"></div><div class="character-showcase-note"><span aria-hidden="true">✦</span><p>Tu clase es el comienzo.<br>Tu aventura la escribís vos.</p></div></div>
      </section>
      <section class="character-support-callout"><div><h2>Un mundo al que vale la pena volver.</h2><p>Jugá gratis. Y si Aden se convierte en tu lugar, podés ayudar a que siga creciendo con un aporte voluntario.</p></div><button type="button" data-open-support>Conocé cómo apoyar</button></section>
      <details class="character-guide">
        <summary id="character-guide-title">Tu primer viaje a Aden <span>Ver controles y consejos</span></summary>
        <h2>Cómo jugar</h2>
        <p class="character-guide-intro">Movete con el mouse y usá el teclado para combatir y abrir tus paneles.</p>
        <div class="character-guide-columns">
          <div>
            <h3>Mouse</h3>
            <dl class="character-guide-mouse">
              <div><dt>Clic en el suelo</dt><dd>Caminá hasta ese lugar.</dd></div>
              <div><dt>Clic en un enemigo</dt><dd>Seleccionalo como objetivo. Lo atacás automáticamente cuando está a tu alcance.</dd></div>
              <div><dt>Clic en un personaje del pueblo</dt><dd>Acercate para hablar, aceptar misiones o comprar.</dd></div>
              <div><dt>Clic en un objeto</dt><dd>Recogé botín del suelo o interactuá con cofres, barriles y santuarios al acercarte.</dd></div>
            </dl>
          </div>
          <div>
            <h3>Combate</h3>
            <dl class="character-guide-keys">
              <div><dt><kbd>1</kbd> a <kbd>6</kbd></dt><dd>Usar las habilidades de tu barra.</dd></div>
              <div><dt><kbd>Espacio</kbd></dt><dd>Usar la primera habilidad de tu barra.</dd></div>
              <div><dt><kbd>Q</kbd></dt><dd>Usar una poción de vida si tenés una y te falta salud.</dd></div>
            </dl>
            <p class="character-guide-note">Para las habilidades de ataque, seleccioná un enemigo y acercate. Revisá tu maná y esperá a que la habilidad esté lista otra vez.</p>
          </div>
          <div>
            <h3>Paneles y sonido</h3>
            <dl class="character-guide-keys">
              <div><dt><kbd>I</kbd></dt><dd>Inventario y equipo</dd></div>
              <div><dt><kbd>H</kbd></dt><dd>Guía de juego y consejos para tu aventura</dd></div>
              <div><dt><kbd>C</kbd></dt><dd>Atributos del personaje</dd></div>
              <div><dt><kbd>M</kbd></dt><dd>Mapa y viajes</dd></div>
              <div><dt><kbd>P</kbd></dt><dd>Grupo (party)</dd></div>
              <div><dt><kbd>R</kbd></dt><dd>Trade de oro y objetos con jugadores cercanos</dd></div>
              <div><dt><kbd>G</kbd></dt><dd>Clan (guild)</dd></div>
              <div><dt><kbd>T</kbd></dt><dd>Progreso, logros y misión diaria</dd></div>
              <div><dt><kbd>L</kbd></dt><dd>Clasificación de jugadores y clanes</dd></div>
              <div><dt><kbd>N</kbd></dt><dd>Silenciar o activar el sonido</dd></div>
              <div><dt><kbd>Enter</kbd></dt><dd>Escribir y enviar en el chat. Cerca habla con vecinos; Global con todo el servidor.</dd></div>
            </dl>
            <p class="character-guide-note">Volvé a pulsar la misma tecla para cerrar un panel. <kbd>Esc</kbd> sale del chat o cierra el grupo y el trade. En el inventario podés tirar objetos al suelo. En el chat, usá /g para Global y /s para Cerca.</p>
          </div>
        </div>
        <p class="character-guide-tip"><strong>Tu primera misión:</strong> al entrar, hablá con el Anciano del pueblo para comenzar la aventura.</p>
      </details>
      <footer class="character-footer">Aden <span>El asedio de Aden</span><span>Una aventura compartida, desde tu navegador.</span></footer>`;
    this.creation = this.root.querySelector('.character-creation')!;
    this.caption = this.root.querySelector('.character-caption')!;
    this.stage = this.root.querySelector('.character-stage')!;
    this.nameInput = this.root.querySelector('input[type="text"]')!;
    this.passwordInput = this.root.querySelector('input[type="password"]')!;
    this.errorDiv = this.root.querySelector('.character-error')!;
    this.enterBtn = this.root.querySelector('.character-enter')!;
    this.assetStatus=this.root.querySelector('.character-assets')!;this.retry=this.root.querySelector('.character-retry')!;this.retry.addEventListener('click',()=>void this.loadAssets());
    this.customizer=new CharacterCustomizer(this.root.querySelector('.character-cosmetics')!,defaultAppearance('knight','male'),()=>this.refreshAppearance());
    for (const id of CLASS_ORDER) {
      const button = document.createElement('button');
      button.type = 'button'; button.dataset.class = id;
      button.innerHTML = `<span class="character-glyph" aria-hidden="true">${GLYPHS[id]}</span><span><strong></strong><small>${ROLES[id]}</small></span>`;
      button.addEventListener('click', () => { this.selected = id; this.customizer.setClass(id);this.refreshAppearance(); });
      this.cards.set(id, button);
      this.root.querySelector('.character-classes')!.append(button);
      const discover = document.createElement('button');
      discover.type = 'button'; discover.dataset.previewClass = id;
      discover.innerHTML = `<span aria-hidden="true">${GLYPHS[id]}</span><strong>${CLASSES[id].name}</strong>`;
      discover.addEventListener('click', () => { this.selected = id; this.customizer.setClass(id); this.refreshAppearance(); });
      this.root.querySelector('.character-showcase-classes')!.append(discover);
    }
    this.root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button => {
      button.addEventListener('click', () => this.setMode(button.dataset.mode as LoginMode));
    });
    this.root.querySelector('.character-start')!.addEventListener('click', () => {
      this.setMode('create'); this.root.scrollTo?.({ top: 0 });
      this.root.querySelector<HTMLButtonElement>('[data-mode="create"]')!.focus();
    });
    this.root.querySelector('.character-showcase-play')!.addEventListener('click', () => {
      this.setMode('create'); this.root.scrollTo?.({ top: 0 }); this.nameInput.focus({ preventScroll: true });
    });
    this.root.querySelectorAll('[data-open-classes]').forEach(button => button.addEventListener('click', () => {
      this.setMode('login');
      this.root.querySelector('.character-showcase')!.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      this.root.querySelector<HTMLButtonElement>(`[data-preview-class="${this.selected}"]`)!.focus({ preventScroll: true });
    }));
    this.root.querySelectorAll('[data-open-support]').forEach(button => button.addEventListener('click', () => this.options.onSupport?.()));
    this.root.querySelector('[data-open-controls]')!.addEventListener('click', () => {
      const guide = this.root.querySelector<HTMLDetailsElement>('.character-guide')!;
      guide.open = true; guide.scrollIntoView?.({ block: 'start' });
      guide.querySelector('summary')!.focus();
    });
    this.root.querySelectorAll<HTMLInputElement>('input[type="radio"]').forEach(input => {
      input.addEventListener('change', () => { this.gender = input.value as CharacterGender;this.customizer.setGender(this.gender); this.refreshAppearance(); });
    });
    this.root.querySelector('form')!.addEventListener('submit', event => { event.preventDefault(); this.confirm(); });
    this.nameInput.addEventListener('input', () => this.refreshButton());
    this.passwordInput.addEventListener('input', () => this.refreshButton());
    parent.append(this.root);
    if (typeof IntersectionObserver !== 'undefined') {
      this.previewObserver = new IntersectionObserver(entries => {
        this.stageVisible = entries.some(entry => entry.isIntersecting);
        this.preview?.setVisible(this.stageVisible && !this.root.hidden);
      });
      this.previewObserver.observe(this.stage);
    }
    this.root.querySelectorAll<HTMLButtonElement>('.character-rotate button').forEach((button, i) => {
      button.addEventListener('click', () => this.preview?.rotate(i === 0 ? -Math.PI / 4 : Math.PI / 4));
    });
    this.root.querySelectorAll<HTMLButtonElement>('[data-focus]').forEach(b=>b.addEventListener('click',()=>{this.preview?.focus(b.dataset.focus as 'body'|'face');this.root.querySelectorAll('[data-focus]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));}));
    this.root.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach(b=>b.addEventListener('click',()=>this.preview?.zoom(Number(b.dataset.zoom))));
    this.refreshAppearance(); this.setMode('login');void this.loadAssets();
  }

  private setMode(mode: LoginMode) {
    this.mode = mode;
    this.root.dataset.mode = mode;
    this.root.querySelector<HTMLElement>('.character-welcome')!.hidden = mode === 'create';
    this.root.querySelector<HTMLElement>('.character-discover')!.hidden = mode === 'create';
    this.root.querySelector<HTMLElement>('.character-showcase')!.hidden = mode === 'create';
    this.root.querySelector<HTMLElement>('.character-support-callout')!.hidden = mode === 'create';
    if (mode === 'create') this.creation.prepend(this.stage);
    else this.root.querySelector('.character-showcase-preview')!.append(this.stage);
    this.root.querySelector('.character-form-heading h2')!.textContent = mode === 'create' ? 'Tu historia empieza acá' : 'Volvé a tu aventura';
    this.root.querySelector('.character-form-heading p')!.textContent = mode === 'create' ? 'Elegí tu clase, personalizá tu héroe y dale un nombre.' : 'Tu personaje y su próximo destino te esperan.';
    this.creation.hidden = mode !== 'create';
    this.root.querySelector<HTMLElement>('.character-class-picker')!.hidden = mode !== 'create';
    this.root.querySelectorAll('[data-mode]').forEach(button => button.setAttribute('aria-selected', String((button as HTMLElement).dataset.mode === mode)));
    this.passwordInput.autocomplete = mode === 'create' ? 'new-password' : 'current-password';
    this.preview?.setVisible(this.stageVisible && !this.root.hidden);
    this.errorDiv.textContent = ''; this.refreshButton();
  }

  private refreshAppearance() {
    for (const [id, button] of this.cards) {
      button.setAttribute('aria-pressed', String(id === this.selected));
      button.querySelector('strong')!.textContent = this.gender === 'female' ? feminineClassName(id, CLASSES[id].name) : CLASSES[id].name;
    }
    this.caption.textContent = this.cards.get(this.selected)!.querySelector('strong')!.textContent;
    const story = CLASS_STORIES[this.selected];
    this.root.querySelector('[data-class-role]')!.textContent = story.role;
    this.root.querySelector('[data-class-name]')!.textContent = this.caption.textContent;
    this.root.querySelector('[data-class-story]')!.textContent = story.story;
    this.root.querySelector('[data-class-strength]')!.textContent = story.strength;
    this.root.querySelectorAll<HTMLButtonElement>('[data-preview-class]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.previewClass === this.selected));
    });
    if(this.assetsReady&&this.preview){try{this.preview.show(this.selected,this.customizer.value);}catch(error){this.assetsReady=false;this.assetStatus.textContent='No se pudo mostrar el personaje. Reintentá la carga.';this.retry.hidden=false;}}
    this.refreshButton();
  }

  private refreshButton() {
    this.enterBtn.textContent = this.mode === 'login' ? 'Entrar a Aden' : 'Crear personaje';
    this.enterBtn.disabled = !this.nameInput.value.trim() || this.passwordInput.value.length < 4 || !this.assetsReady || (this.mode==='create'&&!this.preview);
  }

  private confirm() {
    if (!this.resolver||!this.assetsReady||(this.mode==='create'&&!this.preview)) return;
    const name = this.nameInput.value.trim(), password = this.passwordInput.value;
    if (!name || password.length < 4) return;
    this.resolver({ name, password, mode: this.mode, className: this.mode === 'create' ? this.selected : '', gender: this.gender, ...(this.mode==='create'?{appearance:this.customizer.value}:{}) });
    this.root.hidden = true; this.preview?.setVisible(false); this.resolver = null;
  }

  async create(errorMsg = ''): Promise<LoginResult> {
    return new Promise(resolve => {
      this.resolver = resolve; this.errorDiv.textContent = errorMsg; this.passwordInput.value = '';
      this.root.hidden = false; this.preview?.setVisible(this.stageVisible); this.refreshButton();
      clearTimeout(this.focusTimer);
      // The first visit belongs to discovery; only an entry error needs to move
      // focus back to credentials. Never interrupt an action already in progress.
      if (errorMsg) {
        const previousFocus = document.activeElement;
        this.focusTimer = setTimeout(() => {
          if (!this.root.hidden && document.activeElement === previousFocus) {
            (this.nameInput.value ? this.passwordInput : this.nameInput).focus({ preventScroll: true });
          }
        }, 50);
      }
    });
  }

  private async loadAssets(){
    if(this.loading||this.removed)return;this.loading=true;this.assetsReady=false;this.retry.hidden=true;this.assetStatus.textContent='Cargando personajes y mundo…';this.refreshButton();
    try {
      if(!this.factory)throw Error('No se pudieron preparar los personajes.');
      await (this.options.loadAssets?.()??this.factory.preloadHeroes());if(this.removed)return;
      if(!this.preview)this.preview=(this.options.createPreview??((host,factory)=>new HeroPreview(host,factory)))(this.root.querySelector('.character-canvas')!,this.factory);
      this.assetsReady=true;this.refreshAppearance();if(!this.assetsReady)throw Error(this.assetStatus.textContent??'Error de vista previa');
      this.preview.setVisible(this.stageVisible&&!this.root.hidden);this.assetStatus.textContent='Personajes listos';this.retry.hidden=true;this.assetsResolved();
    }catch(error){if(this.removed)return;this.assetsReady=false;this.assetStatus.textContent='No se pudieron cargar los personajes. Revisá la conexión y reintentá.';this.retry.hidden=false;}
    finally{this.loading=false;if(!this.removed)this.refreshButton();}
  }
  remove() {this.removed=true;this.previewObserver?.disconnect();this.customizer.dispose(); clearTimeout(this.focusTimer); this.preview?.dispose(); this.root.remove(); }
}

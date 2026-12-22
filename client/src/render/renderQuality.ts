export type QualityLevel = 0 | 1 | 2;
export interface QualitySettings { pixelRatio: number; samples: number; ao: boolean; shadow: number; grass: number }

/** 0 = baja, 1 = media, 2 = alta. */
export const QUALITY: Record<QualityLevel, QualitySettings> = {
  0: { pixelRatio: 1, samples: 0, ao: false, shadow: 1024, grass: .25 },
  1: { pixelRatio: 1.25, samples: 2, ao: true, shadow: 2048, grass: .6 },
  2: { pixelRatio: 2, samples: 4, ao: true, shadow: 2048, grass: 1 },
};

/**
 * Baja un escalón cuando el juego no sostiene ~40 fps durante varios segundos.
 * No vuelve a subir solo: alternar calidad se nota más que quedarse en la menor.
 */
export class QualityGovernor {
  private elapsed = 0;
  private frames = 0;
  constructor(public level: QualityLevel) {}

  /** `ms` desde el frame anterior. Devuelve true si cambió el nivel. */
  sample(ms: number): boolean {
    // Pestaña oculta, carga de mapa o compilación de shaders: no cuentan.
    if (!(ms > 0) || ms > 250) { this.elapsed = this.frames = 0; return false; }
    this.elapsed += ms; this.frames++;
    if (this.elapsed < 4000) return false;
    const average = this.elapsed / this.frames;
    this.elapsed = this.frames = 0;
    if (average <= 25 || this.level === 0) return false;
    this.level = (this.level - 1) as QualityLevel;
    return true;
  }
}

/** `?calidad=baja|media|alta` fija el nivel y apaga el ajuste automático. */
export function requestedQuality(search: string): QualityLevel | undefined {
  const value = new URLSearchParams(search).get('calidad');
  return value === 'baja' ? 0 : value === 'media' ? 1 : value === 'alta' ? 2 : undefined;
}

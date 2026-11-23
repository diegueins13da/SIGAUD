import type { AlertaHallazgo } from '../reglas-hallazgo.js';
import type { EstadoHallazgo, RiesgoHallazgo } from '../enumeraciones.js';

/** Panel de la propia área del Auditado (05 §4.8): solo cuenta los hallazgos de sus cargos. */
export interface HallazgoDelPanel {
  id: string;
  codigo: string;
  titulo: string;
  riesgo: RiesgoHallazgo;
  estado: EstadoHallazgo;
  /** `AAAA-MM-DD`; `null` mientras el plan de acción no esté aprobado. */
  fechaCompromiso: string | null;
  /** Días que faltan (positivo) o que lleva vencido (negativo); `null` sin fecha compromiso. */
  diasRestantes: number | null;
  alerta: AlertaHallazgo | null;
}

export interface RespuestaPanelArea {
  /** Nombre de las áreas (cargos) de las que la persona es titular o suplente. */
  areas: string[];
  conteos: {
    abiertos: number;
    vencidos: number;
    porVencer: number;
    sinPlan: number;
    completados: number;
    riesgosAsumidos: number;
  };
  /** Hallazgos abiertos por estado y por riesgo. */
  porEstado: { estado: EstadoHallazgo; cantidad: number }[];
  porRiesgo: { riesgo: RiesgoHallazgo; cantidad: number }[];
  /** Los que vencen primero (o ya vencidos), hasta 8. */
  proximos: HallazgoDelPanel[];
  /** Los que esperan que el área presente su respuesta, del más antiguo al más reciente, hasta 8. */
  porResponder: (HallazgoDelPanel & { diasEsperando: number })[];
  /** Hallazgos completados a tiempo frente a los completados; `porcentaje` es `null` si no hay ninguno. */
  cumplimiento: { completados: number; aTiempo: number; porcentaje: number | null };
  reprogramaciones: { hallazgos: number; total: number };
}

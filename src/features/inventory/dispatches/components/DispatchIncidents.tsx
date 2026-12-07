// src/features/inventory/dispatches/components/DispatchIncidents.tsx

import type { DispatchIncident } from '../../../../types';
import { formatDateTime } from '../../../../lib/dates';
import { INCIDENT_KIND_LABELS } from '../../../../lib/labels';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import styles from './DispatchIncidents.module.css';

interface DispatchIncidentsProps {
  incidents: DispatchIncident[];
  /** El admin ve el botón "Resolver" y el enlace al ajuste */
  isAdmin: boolean;
  onResolve: (incident: DispatchIncident) => void;
  onOpenAdjustment: (adjustmentId: number) => void;
}

const by = (name: string | null | undefined) => (name ? ` por ${name}` : '');

/* Historial de incidencias de una salida, la más reciente primero */
export const DispatchIncidents = ({ incidents, isAdmin, onResolve, onOpenAdjustment }: DispatchIncidentsProps) => {
  const sorted = [...incidents].sort((a, b) => b.id - a.id);

  return (
    <ul className={styles.list}>
      {sorted.map((incident) => {
        const isOpen = incident.status === 'abierta';
        return (
          <li key={incident.id} className={styles.item}>
            <div className={styles.head}>
              <Badge
                tone={incident.kind === 'faltante' ? 'danger' : 'warning'}
                icon={incident.kind === 'faltante' ? 'bx-minus-circle' : 'bx-error'}
              >
                {INCIDENT_KIND_LABELS[incident.kind]}
              </Badge>
              <Badge tone={isOpen ? 'warning' : 'success'} icon={isOpen ? 'bx-time-five' : 'bx-check'}>
                {isOpen ? 'Abierta' : 'Resuelta'}
              </Badge>
            </div>

            <p className={styles.note}>“{incident.note}”</p>
            <p className={styles.meta}>
              Reportada el {formatDateTime(incident.reported_at)}
              {by(incident.reported?.full_name)}
            </p>

            {!isOpen && incident.resolved_at && (
              <div className={styles.resolution}>
                <p className={styles.meta}>
                  Resuelta el {formatDateTime(incident.resolved_at)}
                  {by(incident.resolved?.full_name)}
                </p>
                <p className={styles.resolutionNote}>{incident.resolution_note}</p>
                {incident.adjustment && isAdmin && (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="bx-slider-alt"
                    onClick={() => onOpenAdjustment(incident.adjustment!.id)}
                  >
                    Ver ajuste {incident.adjustment.code}
                  </Button>
                )}
                {incident.adjustment_id && !isAdmin && (
                  <p className={styles.meta}>Se corrigió el stock con un ajuste.</p>
                )}
              </div>
            )}

            {isOpen && incident.kind === 'faltante' && isAdmin && (
              <div>
                <Button size="sm" icon="bx-check-circle" onClick={() => onResolve(incident)}>
                  Resolver
                </Button>
              </div>
            )}

            {isOpen && incident.kind === 'faltante' && !isAdmin && (
              <p className={styles.meta}>Esperando que el administrador la revise.</p>
            )}
          </li>
        );
      })}
    </ul>
  );
};
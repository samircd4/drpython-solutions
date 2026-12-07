// Project.STAGE_CHOICES on the backend (apps/projects/models.py), in order.
export const PROJECT_STAGES = ['Analysis', 'Architecture', 'Dev', 'QA', 'Complete'];

const LABELS = { Dev: 'Development' };

/** Display name for a stage value ("Dev" → "Development"). */
export const stageLabel = (stage) => LABELS[stage] ?? stage ?? '—';

/** Position of a stage in PROJECT_STAGES; unknown or missing stages count as the first. */
export function stageIndex(stage) {
    const i = PROJECT_STAGES.indexOf(stage);
    return i === -1 ? 0 : i;
}

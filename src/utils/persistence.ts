import { createInitialState } from '../data/initialState';
import { SimulationState } from '../types/pipeline';

const STORAGE_KEY = 'aws_cicd_pipeline_lab_v1';

export function loadSimulationState(): SimulationState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as SimulationState;
    if (!parsed || !parsed.files || !parsed.stackName || !Array.isArray(parsed.runs)) {
      return createInitialState();
    }
    return parsed;
  } catch {
    return createInitialState();
  }
}

export function saveSimulationState(state: SimulationState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in sandboxed iframes
  }
}

export function clearSimulationState(): SimulationState {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return createInitialState();
}

import { PRESET_ACCOUNTS } from '../presets';
import { axisRadii } from '../shape/geometry';

const radiiOf = (id: string) => {
  const preset = PRESET_ACCOUNTS.find((p) => p.id === id);
  return preset ? axisRadii(preset.features, 'twitter') : [];
};
export const EVEN = radiiOf('tw_genuine');
export const ODD = radiiOf('tw_bot');

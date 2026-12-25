import { CircleCheck, CircleHelp, CircleX } from 'lucide-react';
import type { AnalyzeResponse } from '../types';

export type Classification = AnalyzeResponse['classification'];

export const VERDICTS = {
  FAKE: { label: 'Likely fake', Icon: CircleX },
  SUSPICIOUS: { label: 'Suspicious', Icon: CircleHelp },
  REAL: { label: 'Likely real', Icon: CircleCheck },
} as const;

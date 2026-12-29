// ============================================================
// Expedition contract definitions.
// ============================================================
import { ContractId } from '../core/types';

export interface ContractDef {
  id: ContractId;
  name: string;
  shortLabel: string;
  rumor: string;
  objective: string;
  bonusAsh: number;
  completionToast: string;
}

export const ALL_CONTRACT_IDS: ContractId[] = [
  'HOLLOW_SHRINE',
  'BONE_STAG',
  'LOST_CARTOGRAPHER',
];

export const CONTRACTS: Record<ContractId, ContractDef> = {
  HOLLOW_SHRINE: {
    id: 'HOLLOW_SHRINE',
    name: 'THE HOLLOW SHRINE',
    shortLabel: 'Hollow Shrine',
    rumor: 'Strange lights have appeared in an old forest.',
    objective: 'Find the ancient fragment inside the temple, then return to the settlement.',
    bonusAsh: 10,
    completionToast: 'The ancient fragment is safe. The Hollow Shrine is silent once more.',
  },
  BONE_STAG: {
    id: 'BONE_STAG',
    name: 'THE BONE STAG',
    shortLabel: 'Bone Stag',
    rumor: 'A horned terror is ravaging settlements beside the swamp.',
    objective: 'Hunt down the Bone Stag prowling the mire, then return to the settlement.',
    bonusAsh: 12,
    completionToast: 'The Bone Stag trophy hangs above the gate. The mire breathes easier.',
  },
  LOST_CARTOGRAPHER: {
    id: 'LOST_CARTOGRAPHER',
    name: 'THE LOST CARTOGRAPHER',
    shortLabel: 'Lost Cartographer',
    rumor: 'An explorer vanished while mapping the eastern ridges.',
    objective: "Recover the missing cartographer's ledger, then return to the settlement.",
    bonusAsh: 9,
    completionToast: 'The encrypted ledger is home. Its maps widen the frontier.',
  },
};

import type { RoomPlan } from "../room-plan";
import { archivePlan } from "./archive";
import { auditPlan } from "./audit";
import { boardPlan } from "./board";
import { financePlan } from "./finance";
import { peoplePlan } from "./people";
import { serversPlan } from "./servers";

const PLANS: Record<string, RoomPlan> = {
  arquivo: archivePlan,
  rh: peoplePlan,
  financeiro: financePlan,
  auditoria: auditPlan,
  diretoria: boardPlan,
  servidores: serversPlan,
};

export function planOf(levelId: string): RoomPlan {
  const plan = PLANS[levelId];
  if (!plan) throw new Error(`No room plan for ${levelId}`);
  return plan;
}

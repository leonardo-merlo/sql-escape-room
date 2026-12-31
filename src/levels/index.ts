import { archiveFloor } from "./floor-6-archive";
import { auditFloor } from "./floor-3-audit";
import { boardFloor } from "./floor-2-board";
import { financeFloor } from "./floor-4-finance";
import { peopleFloor } from "./floor-5-people";
import { serversFloor } from "./floor-1-servers";
import type { Level } from "./types";

/** In the order they are played: the player goes down the building. */
export const levels: Level[] = [archiveFloor, peopleFloor, financeFloor, auditFloor, boardFloor, serversFloor];

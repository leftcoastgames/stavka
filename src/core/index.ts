/**
 * The engine's public surface: one barrel re-exporting the core modules, so
 * callers import from './core/index.ts' and the module internals stay
 * swappable without touching a caller.
 */
export * from './types.ts';
export {
  buildWorld,
  validateScenario,
  alive,
  present,
  strengthX1E6,
  effectivenessX1E6,
  qualityX1E6,
  suppressionPct,
  resistPermille,
  occupancyMasks,
  meanMarksmanshipX100,
  terrainAt,
  forceMen,
  exitEdgeOf,
  exitHex,
  onEdge,
  ORIGIN_NAMES,
  grid,
} from './world.ts';
export { step, arrivalsPhase, situationRows, sideLosses, supplyPhase, recoveryPhase, victoryPhase, objectiveHeld, RECOVERY_STEP_S } from './step.ts';
export {
  buildField,
  cellX,
  cellY,
  cellCenterMm,
  cellImpassable,
  cellOfMm,
  damageCell,
  effectiveComposition,
  elementXyMm,
  fieldSpeedPermille,
  fieldCoverPermille,
  fieldSightPermille,
  fieldRangePermille,
  paintCell,
  stripWithinM,
  allMaterials,
  DEFAULT_CELLS_PER_HEX,
  INITIAL_TRENCH_CELL_X1E6,
} from './field.ts';
export type { EffectiveComposition } from './field.ts';
export { advance, replayLogged } from './driver.ts';
export { checksum } from './checksum.ts';
export { submitOrder, applyOrder, runnerStartHex } from './orders.ts';
export { inflictPerLaborHourX1E6, servedWeapons, findClusters, elementsInHex, yieldHex, exitToward } from './combat.ts';
export { elementSpeedMmPerH, marchSpeedMmPerH, loadFractionX1E6, movementPhase, hexFull } from './movement.ts';
export { crewed, issue, deliver, marchable, exitOpen, contactLineMm, hexBoundaryMm, planLabour, fightHeads, labourPhase } from './factory.ts';
export type { LabourPlan } from './factory.ts';
export { enemyPhase, playerIn, nearestEdgeHex } from './plan.ts';
export { hash32, rngX1E6, drawX1E6, SALT } from './rng.ts';
export { FX, idiv } from './int.ts';
export { DOCTRINES } from './types.ts';
export type { March, MoraleState } from './types.ts';
export { moralePhase, decayMorale, setMorale, checkSurrender, moraleQualityPermille } from './morale.ts';
export { facingOfLeg, footprintLineFrontageMm, footprintColumnFrontageMm, footprintShapeOf, footprintFrontageMm, footprintDepthMm, footprintCoverage, terrainUnderPermille } from './footprint.ts';
export type { StampCell } from './footprint.ts';

/**
 * Validation Utilities
 *
 * Functions for validating dialog structure before export.
 * Called both for real-time warnings and export blocking.
 */

import type { DialogClip, DialogLine, ActorRegistry } from '@/types';

/** Validation error severity */
export type ValidationSeverity = 'error' | 'warning';

/** Single validation issue */
export interface ValidationIssue {
  severity: ValidationSeverity;
  lineId: string | null;
  field: string;
  message: string;
}

/** Validation result */
export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

/** Asset availability check function (to avoid direct store dependency) */
export type AssetChecker = (filename: string) => boolean;

/**
 * Validate entire dialog clip
 * @param clip - The dialog clip to validate
 * @param registry - Actor registry
 * @param assetChecker - Optional function to check if asset exists (for texture validation)
 */
export function validateClip(
  clip: DialogClip,
  registry: ActorRegistry,
  assetChecker?: AssetChecker
): ValidationResult {
  const issues: ValidationIssue[] = [];

  // Check each line
  for (const line of clip.lines) {
    issues.push(...validateLine(line, clip, registry));
  }

  // Check for unreachable lines
  issues.push(...checkUnreachableLines(clip));

  // Check for infinite loops
  issues.push(...checkInfiniteLoops(clip));

  // Check for actors with missing textures (export blocker)
  if (assetChecker) {
    issues.push(...checkActorTextures(clip, registry, assetChecker));
  }

  return {
    valid: issues.filter(i => i.severity === 'error').length === 0,
    issues
  };
}

/**
 * Check that all used actors have textures available
 */
export function checkActorTextures(
  clip: DialogClip,
  registry: ActorRegistry,
  assetChecker: AssetChecker
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const checkedActors = new Set<string>();

  for (const line of clip.lines) {
    if (!line.actors) continue;

    for (const actor of line.actors) {
      if (checkedActors.has(actor.id)) continue;
      checkedActors.add(actor.id);

      const actorDef = registry.actors[actor.id];
      if (!actorDef) {
        // Actor not in registry at all
        issues.push({
          severity: 'error',
          lineId: null,
          field: 'actors',
          message: `Actor "${actor.id}" is not registered`
        });
        continue;
      }

      // Check if actor has a texture defined
      if (!actorDef.texture) {
        issues.push({
          severity: 'error',
          lineId: null,
          field: 'actors',
          message: `Actor "${actor.id}" has no texture assigned`
        });
        continue;
      }

      // Check if texture file exists in assets
      if (!assetChecker(actorDef.texture)) {
        issues.push({
          severity: 'error',
          lineId: null,
          field: 'actors',
          message: `Actor "${actor.id}" texture "${actorDef.texture}" not found in assets`
        });
      }
    }
  }

  return issues;
}

/**
 * Validate a single line
 */
export function validateLine(
  line: DialogLine,
  clip: DialogClip,
  registry: ActorRegistry
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // Text is required
  if (!line.text || line.text.trim() === '') {
    issues.push({
      severity: 'error',
      lineId: line.id,
      field: 'text',
      message: 'Dialog text is required'
    });
  }

  // Validate next reference
  if (line.nextId !== null) {
    const targetExists = clip.lines.some(l => l.id === line.nextId);
    if (!targetExists) {
      issues.push({
        severity: 'error',
        lineId: line.id,
        field: 'nextId',
        message: `Next line reference "${line.nextId}" does not exist`
      });
    }
  }

  // Validate choices
  if (line.choices && line.choiceTargetIds) {
    if (line.choices.length !== line.choiceTargetIds.length) {
      issues.push({
        severity: 'error',
        lineId: line.id,
        field: 'choices',
        message: `Choice count (${line.choices.length}) doesn't match target count (${line.choiceTargetIds.length})`
      });
    }

    // Check each choice target
    for (let i = 0; i < line.choiceTargetIds.length; i++) {
      const targetId = line.choiceTargetIds[i];
      const targetExists = clip.lines.some(l => l.id === targetId);
      if (!targetExists) {
        issues.push({
          severity: 'error',
          lineId: line.id,
          field: `choiceTargetIds[${i}]`,
          message: `Choice target "${targetId}" does not exist`
        });
      }
    }

    // Check for empty choice text
    for (let i = 0; i < line.choices.length; i++) {
      const choiceText = line.choices[i];
      if (!choiceText || choiceText.trim() === '') {
        issues.push({
          severity: 'warning',
          lineId: line.id,
          field: `choices[${i}]`,
          message: 'Choice text is empty'
        });
      }
    }
  }

  // Validate actor commands
  if (line.actors) {
    for (let i = 0; i < line.actors.length; i++) {
      const actor = line.actors[i];
      if (!actor) continue;

      // Check actor exists in registry (warning, not error - placeholder actors allowed)
      if (!registry.actors[actor.id]) {
        issues.push({
          severity: 'warning',
          lineId: line.id,
          field: `actors[${i}].id`,
          message: `Actor "${actor.id}" not found in registry (will use placeholder)`
        });
      }

      // Check position bounds
      if (actor.x < 0 || actor.x > 1 || actor.y < 0 || actor.y > 1) {
        issues.push({
          severity: 'warning',
          lineId: line.id,
          field: `actors[${i}].position`,
          message: 'Actor position is outside normalized bounds (0-1)'
        });
      }
    }
  }

  return issues;
}

/**
 * Check for unreachable lines (not reachable from start)
 */
export function checkUnreachableLines(clip: DialogClip): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (clip.lines.length === 0) return issues;

  // BFS from start line
  const reachable = new Set<string>();
  const startLine = clip.lines[clip.startIndex];
  if (!startLine) return issues;

  const queue = [startLine.id];
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);

    const line = clip.lines.find(l => l.id === id);
    if (!line) continue;

    // Add next line
    if (line.nextId && !reachable.has(line.nextId)) {
      queue.push(line.nextId);
    }

    // Add choice targets
    if (line.choiceTargetIds) {
      for (const targetId of line.choiceTargetIds) {
        if (targetId && !reachable.has(targetId)) {
          queue.push(targetId);
        }
      }
    }
  }

  // Find unreachable lines
  for (const line of clip.lines) {
    if (!reachable.has(line.id)) {
      issues.push({
        severity: 'warning',
        lineId: line.id,
        field: '',
        message: 'Line is not reachable from start'
      });
    }
  }

  return issues;
}

/**
 * Check for infinite loops in dialog flow
 */
export function checkInfiniteLoops(clip: DialogClip): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  // For each line, check if it can reach itself without going through a choice or end
  for (const startLine of clip.lines) {
    const visited = new Set<string>();
    let current: string | null = startLine.nextId;

    while (current !== null) {
      if (current === startLine.id) {
        issues.push({
          severity: 'warning',
          lineId: startLine.id,
          field: 'nextId',
          message: 'Potential infinite loop detected (line leads back to itself)'
        });
        break;
      }

      if (visited.has(current)) break;
      visited.add(current);

      const line = clip.lines.find(l => l.id === current);
      if (!line) break;

      // Stop if we hit a choice (user interaction breaks the loop)
      if (line.choices && line.choices.length > 0) break;

      current = line.nextId;
    }
  }

  return issues;
}

/**
 * Get issues for a specific line
 */
export function getIssuesForLine(result: ValidationResult, lineId: string): ValidationIssue[] {
  return result.issues.filter(i => i.lineId === lineId);
}

/**
 * Check if a line has errors
 */
export function lineHasErrors(result: ValidationResult, lineId: string): boolean {
  return result.issues.some(i => i.lineId === lineId && i.severity === 'error');
}

/**
 * Check if a line has warnings
 */
export function lineHasWarnings(result: ValidationResult, lineId: string): boolean {
  return result.issues.some(i => i.lineId === lineId && i.severity === 'warning');
}

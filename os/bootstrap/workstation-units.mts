/* SPDX-License-Identifier: BSD-3-Clause */
/**
 * os/bootstrap/workstation-units.mts
 *
 * Composable v2 `.b8p` Workstation Layer Composer, Zero-Reboot Hydrator,
 * Peer v11 CAS Mirror Exporter, and Hardware Capability Auto-Detector (#41).
 *
 * Usage:
 *   stealify os/bootstrap/workstation-units.mts --plan unit/advanced-graphics --arch x86_64
 */

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export type SupportedArch = 'x86_64' | 'aarch64' | 'riscv64';
export type UnitId =
  | 'bootstrap'
  | 'unit/arch'
  | 'unit/minimal'
  | 'unit/minimal-graphics'
  | 'unit/advanced-graphics';

export type LlmQuantTier = 'NONE' | 'Q1_58_SUB1BIT' | 'Q4_K_M' | 'Q8_0' | 'FP16';

export interface WorkstationUnitDef {
  readonly id: UnitId;
  readonly tier: number;
  readonly parent: UnitId | null;
  readonly rebootRequired: boolean;
  readonly summary: string;
  readonly sourceRef: string;
  readonly components: readonly string[];
}

export interface WorkstationUnitsManifest {
  readonly schema: 'awesome-os-workstation-units-v2';
  readonly abiMagic: '0x33564742';
  readonly casLayout: 'v11';
  readonly mirrorPolicy: 'every-node-mirrors-lower-tiers';
  readonly supportedArches: readonly SupportedArch[];
  readonly units: readonly WorkstationUnitDef[];
}

export interface ComposedUnitLayer {
  readonly id: UnitId;
  readonly tier: number;
  readonly arch: SupportedArch;
  readonly parentRoot: string | null;
  readonly b8pRootSha512: string;
  readonly casPath: string; // v11/files/<aa>/<sha512>
  readonly rebootRequired: boolean;
  readonly components: readonly string[];
}

export interface HardwareProfile {
  readonly ramGb: number;
  readonly vramOrUnifiedGb: number;
  readonly hasDisplayDevice: boolean; // /dev/dri/card0 or /dev/fb0
  readonly hasNpuOrGpu: boolean;
}

export interface HardwareRecommendation {
  readonly targetUnit: UnitId;
  readonly llmQuantTier: LlmQuantTier;
  readonly reason: string;
}

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_UNITS_MANIFEST_PATH = join(HERE, 'workstation-units.v2.manifest.json');

export function sha512Hex(input: string): string {
  return createHash('sha512').update(input, 'utf8').digest('hex');
}

export function loadWorkstationUnitsManifest(path = DEFAULT_UNITS_MANIFEST_PATH): WorkstationUnitsManifest {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as WorkstationUnitsManifest;
  if (parsed.schema !== 'awesome-os-workstation-units-v2' || parsed.abiMagic !== '0x33564742') {
    throw new Error(`Invalid workstation-units manifest schema/abiMagic in ${path}`);
  }
  return parsed;
}

/**
 * Resolves the strict additive DAG from `bootstrap` up to `targetUnit`, computing
 * forward-hashed SHA-512 `.b8p` roots (`root_i = sha512(root_{i-1} | arch | id | components)`).
 */
export function composeUnitChain(
  manifest: WorkstationUnitsManifest,
  targetUnit: UnitId,
  arch: SupportedArch = 'x86_64',
): ComposedUnitLayer[] {
  if (!manifest.supportedArches.includes(arch)) {
    throw new Error(`Unsupported arch: ${arch}`);
  }
  const byId = new Map(manifest.units.map((u) => [u.id, u]));
  const chainDefs: WorkstationUnitDef[] = [];
  let cur: UnitId | null = targetUnit;
  const seen = new Set<UnitId>();

  while (cur !== null) {
    if (seen.has(cur)) throw new Error(`Cycle detected at unit ${cur}`);
    seen.add(cur);
    const def = byId.get(cur);
    if (!def) throw new Error(`Unknown workstation unit: ${cur}`);
    chainDefs.push(def);
    cur = def.parent;
  }
  chainDefs.reverse();

  if (chainDefs[0]?.id !== 'bootstrap') {
    throw new Error(`Unit chain for ${targetUnit} does not root at bootstrap`);
  }

  const layers: ComposedUnitLayer[] = [];
  let prevRoot: string | null = null;
  for (const def of chainDefs) {
    const material = `${prevRoot ?? 'ROOT'}|${manifest.abiMagic}|${arch}|${def.id}|${def.sourceRef}|${def.components.join(',')}`;
    const b8pRootSha512 = sha512Hex(material);
    const casPath = `v11/files/${b8pRootSha512.slice(0, 2)}/${b8pRootSha512}`;
    layers.push({
      id: def.id,
      tier: def.tier,
      arch,
      parentRoot: prevRoot,
      b8pRootSha512,
      casPath,
      rebootRequired: def.rebootRequired,
      components: def.components,
    });
    prevRoot = b8pRootSha512;
  }
  return layers;
}

/**
 * Stateful zero-reboot incremental hydrator with O(1) rollback and v11 peer CAS mirror index.
 */
export class WorkstationNodeHydrator {
  readonly arch: SupportedArch;
  readonly manifest: WorkstationUnitsManifest;
  private activeLayers: ComposedUnitLayer[] = [];
  private readonly casMirror = new Map<string, ComposedUnitLayer>();

  constructor(manifest: WorkstationUnitsManifest, arch: SupportedArch = 'x86_64') {
    this.manifest = manifest;
    this.arch = arch;
  }

  hydrateTo(targetUnit: UnitId): { applied: UnitId[]; reboots: number; activeRoot: string } {
    const targetChain = composeUnitChain(this.manifest, targetUnit, this.arch);
    const alreadyIds = new Set(this.activeLayers.map((l) => l.id));
    const applied: UnitId[] = [];
    let reboots = 0;

    for (const layer of targetChain) {
      if (!alreadyIds.has(layer.id)) {
        applied.push(layer.id);
        if (layer.rebootRequired) reboots++;
        this.casMirror.set(layer.casPath, layer);
      }
    }
    this.activeLayers = targetChain;
    return {
      applied,
      reboots,
      activeRoot: targetChain[targetChain.length - 1].b8pRootSha512,
    };
  }

  rollbackTo(targetUnit: UnitId): { activeUnit: UnitId; activeRoot: string } {
    const idx = this.activeLayers.findIndex((l) => l.id === targetUnit);
    if (idx < 0) throw new Error(`Cannot rollback to non-hydrated unit: ${targetUnit}`);
    this.activeLayers = this.activeLayers.slice(0, idx + 1);
    const tip = this.activeLayers[this.activeLayers.length - 1];
    return { activeUnit: tip.id, activeRoot: tip.b8pRootSha512 };
  }

  /**
   * Every node running a higher tier serves verified v11 CAS blobs for all lower tiers.
   */
  listPeerMirrorEntries(): readonly ComposedUnitLayer[] {
    return Array.from(this.casMirror.values()).sort((a, b) => a.tier - b.tier);
  }
}

/**
 * Hardware capability auto-detection for selecting `unit/minimal`, `unit/minimal-graphics`,
 * or `unit/advanced-graphics` + local LLM quantization tier.
 */
export function detectHardwareTier(hw: HardwareProfile): HardwareRecommendation {
  if (!hw.hasDisplayDevice || hw.ramGb < 2) {
    return {
      targetUnit: 'unit/minimal',
      llmQuantTier: 'NONE',
      reason: 'Headless or < 2 GB RAM -> POSIX/Kitty-Ink TUI + Remote HIL',
    };
  }
  if (hw.ramGb >= 16 && hw.hasNpuOrGpu && hw.vramOrUnifiedGb >= 6) {
    let llmQuantTier: LlmQuantTier = 'Q1_58_SUB1BIT';
    if (hw.vramOrUnifiedGb >= 32) llmQuantTier = 'FP16';
    else if (hw.vramOrUnifiedGb >= 16) llmQuantTier = 'Q8_0';
    else if (hw.vramOrUnifiedGb >= 8) llmQuantTier = 'Q4_K_M';
    return {
      targetUnit: 'unit/advanced-graphics',
      llmQuantTier,
      reason: `${hw.ramGb} GB RAM + ${hw.vramOrUnifiedGb} GB VRAM/Unified GPU/NPU -> b8g-graphics + local LLM (${llmQuantTier})`,
    };
  }
  return {
    targetUnit: 'unit/minimal-graphics',
    llmQuantTier: hw.vramOrUnifiedGb >= 4 ? 'Q1_58_SUB1BIT' : 'NONE',
    reason: `${hw.ramGb} GB RAM + display device -> Layer-1 Sectium Display Appliance`,
  };
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  const m = loadWorkstationUnitsManifest();
  const chain = composeUnitChain(m, 'unit/advanced-graphics', 'x86_64');
  for (const l of chain) {
    console.log(`[tier ${l.tier}] ${l.id.padEnd(24)} ${l.casPath.slice(0, 36)}... (reboot=${l.rebootRequired})`);
  }
}

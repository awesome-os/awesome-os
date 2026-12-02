/* SPDX-License-Identifier: BSD-3-Clause */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  WorkstationNodeHydrator,
  composeUnitChain,
  detectHardwareTier,
  loadWorkstationUnitsManifest,
} from './workstation-units.mts';

describe('awesome-os/os/bootstrap — #41 Composable .b8p Workstation Units v2', () => {
  it('composes forward-hashed .b8p DAG from bootstrap -> unit/advanced-graphics across x86_64, aarch64, riscv64', () => {
    const manifest = loadWorkstationUnitsManifest();
    for (const arch of ['x86_64', 'aarch64', 'riscv64'] as const) {
      const chain = composeUnitChain(manifest, 'unit/advanced-graphics', arch);
      assert.deepEqual(
        chain.map((l) => l.id),
        ['bootstrap', 'unit/arch', 'unit/minimal', 'unit/minimal-graphics', 'unit/advanced-graphics'],
      );
      assert.equal(chain[0].parentRoot, null);
      for (let i = 1; i < chain.length; ++i) {
        assert.equal(chain[i].parentRoot, chain[i - 1].b8pRootSha512);
        assert.ok(chain[i].casPath.startsWith(`v11/files/${chain[i].b8pRootSha512.slice(0, 2)}/`));
      }
    }
  });

  it('hydrates incrementally from cold netboot with 0 reboots, O(1) rollback, and mirrors all lower tiers to peers', () => {
    const manifest = loadWorkstationUnitsManifest();
    const node = new WorkstationNodeHydrator(manifest, 'x86_64');

    const step0 = node.hydrateTo('bootstrap');
    assert.deepEqual(step0.applied, ['bootstrap']);
    assert.equal(step0.reboots, 0);

    const step1 = node.hydrateTo('unit/minimal');
    assert.deepEqual(step1.applied, ['unit/arch', 'unit/minimal']);
    assert.equal(step1.reboots, 0);

    const step2 = node.hydrateTo('unit/minimal-graphics');
    assert.deepEqual(step2.applied, ['unit/minimal-graphics']);
    assert.equal(step2.reboots, 0);

    const step3 = node.hydrateTo('unit/advanced-graphics');
    assert.deepEqual(step3.applied, ['unit/advanced-graphics']);
    assert.equal(step3.reboots, 0);

    // Every advanced-graphics node mirrors all 5 tiers (v11/files/00..ff/<sha512>) to peers
    const mirror = node.listPeerMirrorEntries();
    assert.equal(mirror.length, 5);
    assert.deepEqual(
      mirror.map((m) => m.id),
      ['bootstrap', 'unit/arch', 'unit/minimal', 'unit/minimal-graphics', 'unit/advanced-graphics'],
    );

    // O(1) rollback to unit/minimal-graphics restores exact prior forward-hashed root
    const rb = node.rollbackTo('unit/minimal-graphics');
    assert.equal(rb.activeUnit, 'unit/minimal-graphics');
    assert.equal(rb.activeRoot, step2.activeRoot);
  });

  it('auto-detects hardware capability tiers and local LLM quantization levels', () => {
    assert.equal(
      detectHardwareTier({ ramGb: 1, vramOrUnifiedGb: 0, hasDisplayDevice: false, hasNpuOrGpu: false }).targetUnit,
      'unit/minimal',
    );
    assert.equal(
      detectHardwareTier({ ramGb: 8, vramOrUnifiedGb: 2, hasDisplayDevice: true, hasNpuOrGpu: false }).targetUnit,
      'unit/minimal-graphics',
    );
    const workstation = detectHardwareTier({ ramGb: 32, vramOrUnifiedGb: 16, hasDisplayDevice: true, hasNpuOrGpu: true });
    assert.equal(workstation.targetUnit, 'unit/advanced-graphics');
    assert.equal(workstation.llmQuantTier, 'Q8_0');

    const edgeGpu = detectHardwareTier({ ramGb: 16, vramOrUnifiedGb: 6, hasDisplayDevice: true, hasNpuOrGpu: true });
    assert.equal(edgeGpu.targetUnit, 'unit/advanced-graphics');
    assert.equal(edgeGpu.llmQuantTier, 'Q1_58_SUB1BIT');
  });
});

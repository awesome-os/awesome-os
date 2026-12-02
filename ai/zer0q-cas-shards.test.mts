/* SPDX-License-Identifier: BSD-3-Clause */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  B8G_ABI_MAGIC_V3,
  B8G_ARENA_V1_MAGIC,
  CasShardStore,
  lumiBertRouteAndHandoffToArena,
  reassembleVerifiedArtifact,
  shardArtifactToCas,
  syncPeerDeltaShards,
  verifyShardManifest,
} from './zer0q-cas-shards.mts';

describe('awesome-os/ai — #36 Sovereign-AI zer0q LoRA CAS Shards & lumi-bert B8G_ARENA_V1 Handoff', () => {
  it('shards, signs with Ed25519, transfers only missing delta chunks on LoRA switch, and hands off zero-copy arena', () => {
    const peerStore = new CasShardStore();
    const localStore = new CasShardStore();

    // Create 16 KB LoRA v1 (4 distinct 4 KB chunks) and LoRA v2 (3 shared chunks + 1 delta chunk)
    const loraV1 = new Uint8Array(16384);
    for (let i = 0; i < loraV1.length; ++i) loraV1[i] = ((i * 17) ^ (i >> 8) ^ 3) & 0xff;

    const loraV2 = Uint8Array.from(loraV1);
    for (let i = 12288; i < 16384; ++i) loraV2[i] = ((i * 31) ^ (i >> 8) ^ 9) & 0xff; // only final 4 KB chunk differs

    const m1 = shardArtifactToCas('lumi-code-lora-v1', 'lora-adapter', loraV1, peerStore, 4096);
    const m2 = shardArtifactToCas('lumi-code-lora-v2', 'lora-adapter', loraV2, peerStore, 4096);

    assert.equal(verifyShardManifest(m1), true);
    assert.equal(verifyShardManifest(m2), true);
    assert.equal(peerStore.size(), 5); // 4 base + 1 delta = 5 unique CAS blobs (3 deduplicated!)

    // Initial sync pulls all 4 chunks of LoRA v1
    const sync1 = syncPeerDeltaShards(m1, localStore, peerStore);
    assert.equal(sync1.transferredShards, 4);
    assert.equal(sync1.reusedLocalShards, 0);

    // Switching to LoRA v2 transfers ONLY 1 missing delta chunk (3 reused locally!)
    const sync2 = syncPeerDeltaShards(m2, localStore, peerStore);
    assert.equal(sync2.transferredShards, 1);
    assert.equal(sync2.reusedLocalShards, 3);
    assert.equal(sync2.savedBytes, 12288);

    // Reassembled bytes match byte-for-byte
    const reassembled = reassembleVerifiedArtifact(m2, localStore);
    assert.deepEqual(reassembled, loraV2);

    // Tampered manifest is rejected before mmap
    const tampered = { ...m2, name: 'evil-lora' };
    assert.equal(verifyShardManifest(tampered), false);
    assert.throws(() => syncPeerDeltaShards(tampered, localStore, peerStore), /Refusing unsigned or tampered/);

    // lumi-bert routing + zero-copy B8G_ARENA_V1 SharedArrayBuffer handoff
    const handoff = lumiBertRouteAndHandoffToArena('fix c11 compile error in sectium-fb', m2, localStore);
    assert.equal(handoff.route, 'code-repair');
    assert.equal(handoff.headerMagic, B8G_ARENA_V1_MAGIC);
    assert.equal(handoff.abiMagic, B8G_ABI_MAGIC_V3);
    assert.equal(handoff.payloadBytes, 16384);
    assert.equal(handoff.arena.byteLength % 64, 0);
  });
});

/* SPDX-License-Identifier: BSD-3-Clause */
import assert from 'node:assert/strict';
import { createPublicKey, verify } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  TARGET_TRIPLES,
  runFormalAbiProofSuite,
} from './formal-abi-proof.mts';

describe('awesome-os/security/formal-abi — #38 Cross-Arch Formal ABI & Ring Model Proof Suite', () => {
  it('proves 64-byte B8G_ABI_MAGIC_V3/B8G_ARENA_V1 layout across 4 arches, checks all ring states, and signs Ed25519 receipt', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'awesome-formal-abi-'));
    try {
      const receipt = runFormalAbiProofSuite(join(tmp, 'receipt.json'));

      assert.equal(receipt.predicate.targets.length, TARGET_TRIPLES.length);
      for (const t of receipt.predicate.targets) {
        assert.equal(t.ok, true, `${t.target} failed: ${t.error}`);
      }

      assert.equal(receipt.predicate.ringModelCheck.ok, true);
      assert.deepEqual(receipt.predicate.ringModelCheck.violations, []);
      assert.equal(receipt.predicate.ringModelCheck.statesExplored, 560);
      assert.equal(receipt.predicate.ringModelCheck.wraparoundStatesVisited, 70);
      assert.equal(receipt.predicate.tsDataViewParity, true);

      const { signature, ...core } = receipt;
      const pub = createPublicKey(signature.publicKeyPem);
      assert.equal(
        verify(null, Buffer.from(JSON.stringify(core), 'utf8'), pub, Buffer.from(signature.signatureBase64, 'base64')),
        true,
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

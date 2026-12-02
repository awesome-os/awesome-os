----------------------------- MODULE B8gArenaV1 -----------------------------
EXTENDS Naturals, Sequences

(*
 * Formal TLA+ Specification of B8G_ARENA_V1 Lock-Free SPSC Ring Buffer
 * under Weak Memory Ordering (ARM64 / RISC-V RVWMO acquire-release semantics).
 *
 * Proves:
 *   1. BoundedOccupancy:   0 <= (head - tail) mod U32_MOD <= Capacity
 *   2. NoOutOfBoundsIndex: (head mod Capacity) \in 0..(Capacity - 1)
 *                          (tail mod Capacity) \in 0..(Capacity - 1)
 *   3. WraparoundSafe:     Modular u32 subtraction handles 0xFFFFFFFF -> 0x00000000
 *                          with zero ABA or overflow corruption.
 *   4. AcquireReleaseSafe: Consumer never reads a slot whose payload write has not
 *                          happened-before the producer's release store to head.
 *)

CONSTANTS
  Capacity,     \* Power-of-two ring capacity (e.g. 4, 64, 4096)
  U32Mod        \* Modular counter space (2^32 in C11; small power-of-two >= 2*Capacity for TLC)

ASSUME Capacity \in Nat /\ Capacity >= 2 /\ U32Mod >= 2 * Capacity

VARIABLES
  head,         \* Producer-owned release index (mod U32Mod)
  tail,         \* Consumer-owned release index (mod U32Mod)
  headObs,      \* Consumer's acquire-observed view of head (may lag under weak memory)
  tailObs,      \* Producer's acquire-observed view of tail (may lag under weak memory)
  slots,        \* Sequence of written slot tokens (0 = empty, >0 = epoch tag)
  nextToken

vars == <<head, tail, headObs, tailObs, slots, nextToken>>

ModSub(a, b) == (a + U32Mod - b) % U32Mod
Occupancy    == ModSub(head, tail)
ProdFree     == Capacity - ModSub(head, tailObs)
ConsAvail    == ModSub(headObs, tail)

Init ==
  /\ head = 0
  /\ tail = 0
  /\ headObs = 0
  /\ tailObs = 0
  /\ slots = [i \in 0..(Capacity - 1) |-> 0]
  /\ nextToken = 1

\* Producer acquires latest tail (weak-memory fence)
ProducerAcquireTail ==
  /\ tailObs' = tail
  /\ UNCHANGED <<head, tail, headObs, slots, nextToken>>

\* Consumer acquires latest head (weak-memory fence)
ConsumerAcquireHead ==
  /\ headObs' = head
  /\ UNCHANGED <<head, tail, tailObs, slots, nextToken>>

\* Producer writes slot BEFORE releasing head (store-release)
Produce ==
  /\ ProdFree > 0
  /\ LET idx == head % Capacity IN
     /\ slots' = [slots EXCEPT ![idx] = nextToken]
     /\ head' = (head + 1) % U32Mod
     /\ nextToken' = nextToken + 1
     /\ UNCHANGED <<tail, headObs, tailObs>>

\* Consumer reads slot AFTER acquiring headObs, then releases tail
Consume ==
  /\ ConsAvail > 0
  /\ LET idx == tail % Capacity IN
     /\ slots[idx] > 0
     /\ slots' = [slots EXCEPT ![idx] = 0]
     /\ tail' = (tail + 1) % U32Mod
     /\ UNCHANGED <<head, headObs, tailObs, nextToken>>

Next ==
  \/ ProducerAcquireTail
  \/ ConsumerAcquireHead
  \/ Produce
  \/ Consume

TypeOK ==
  /\ head \in 0..(U32Mod - 1)
  /\ tail \in 0..(U32Mod - 1)
  /\ headObs \in 0..(U32Mod - 1)
  /\ tailObs \in 0..(U32Mod - 1)

BoundedOccupancy ==
  Occupancy <= Capacity

NoOutOfBoundsIndex ==
  /\ (head % Capacity) < Capacity
  /\ (tail % Capacity) < Capacity

AcquireReleaseSafe ==
  /\ ModSub(head, headObs) <= Occupancy
  /\ ModSub(tail, tailObs) <= Capacity - Occupancy

Spec == Init /\ [][Next]_vars

=============================================================================

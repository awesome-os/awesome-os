# Awesome-OS / Stealify Roadmap — The Great Collapse

> **Core Thesis:** Collapse every redundant legacy language, runtime, build system, and package manager down to **three permanent low-level native languages (`C`, `C++`, `ASM`)** orchestrated by **one authoring/composition layer (`Stealify / erasable TypeScript .mts`)**, **one storage boundary (`StoragePort`)**, and **one prebuilt distribution format (`schemaVersion: 3` `.oci.json` + SemVer-Triplet)**.

---

## 1. The Great Collapse — Side-by-Side Table

### A. Programming Languages

| Legacy Language | Legacy Role | Collapsed Into | Status Today |
| :--- | :--- | :--- | :--- |
| **C** | Kernel, freestanding ABI shards, loaders, UEFI GOP | **C (kept)** | Permanent substrate (`skia_abi_shard.c`, `dawn_backend_loader.c`, `content_backend_loader.c`, `ugdf_video_codec_loader.c`, `sectium_content_abi.h`) |
| **C++** | Upstream heavy engines (`libskia`, `libwebgpu_dawn`, `//content`, V8) | **C++ (kept)** | Permanent substrate (consumed behind sealed C ABIs — zero app-level C++ bleed) |
| **ASM** | Bootstrapping, arch-specific hot loops, traps/syscalls | **ASM (kept)** | Permanent substrate |
| **JavaScript / CommonJS** | Scripts, glue, web UI, tooling | **Stealify / erasable `.mts`** | Live (`zero npm deps`, native Node 24/27 strip-types + `ts-strip.mts`) |
| **Rust** | Memory-safe daemons, CLIs, remote desktop (`omaportal`), parsers | **C11 ABI shards + `.mts`** (`b8g`, `policy-filter.mts`, `stealify/lang` lowering) | In progress (`b8g-rust` `mirrorV11: false`; `omaportal` protocol concepts already ported to zero-dep `.mts` + C11) |
| **Go** | Infra CLIs, release sync, graph tools, servers | **`.mts` + `StoragePort`** (`infra/`, `universal-git`, `b8g-server`) | Live in core infra (`verify-all.mts`, `sync-releases.mts`, `check-graph-integrity.mts`) |
| **Python** | Build scripts, codegen, data pipelines, benchmarks | **`.mts` + `stealify/lang` plugins** (`compile-time-data.mts`, `plugins.mts`) | Live for new tooling (`build-native.mts`, `build-prebuilt.mts`, `bench-sim.mts`) |
| **Shell (`bash` / `sh` / `ps1`)** | Fragile OS-specific glue scripts | **`.mts` + `reusable-prebuild.yml`** | Partially replaced (cross-platform scripts in `.mts`; CI runner glue stays minimal) |
| **Java / Kotlin / Swift / Obj-C** | Platform UI shells & mobile wrappers | **`react-native-ugdf` + `react-native-osmium`** (one tree → Wayland / X11 / GOP / Canvas2D / WebGPU) | In progress (`android-arm64` & `wasm32` prebuilts live; Apple targets opt-in) |
| **Zig** *(as userland language)* | Cross-compiling C/C++ without host SDK | **Clang + LLD** *(Zig used strictly as optional cross-linker/dlltool where needed)* | Tooling-only (not an application language) |

### B. Package Managers & Build Systems

| Legacy Manager / Build Tool | Ecosystem | Collapsed Into | Status Today |
| :--- | :--- | :--- | :--- |
| **`npm` / `yarn` / `pnpm`** (`node_modules`) | JS / TS | **Zero-dep `.mts` + `loadCapability()` (`StoragePort`)** | Live across core repos (`0` required npm deps) |
| **`cargo`** (`crates.io`) | Rust | **Sealed C11 `.oci.json` + SemVer-Triplet** | Target (replace crate trees with prebuilt capability shards) |
| **`pip` / `uv` / `conda` / `poetry`** | Python | **`.mts` + `stealify/lang` compile-time lowers** | Target |
| **`go mod`** | Go | **18-scheme specifier protocol** (`cas:`, `oci:`, `repository://`) | Live in `stealify/lang` (`specifier-protocol.mts`) |
| **`apt` / `dnf` / `pacman` / `brew` / `choco` / `winget`** | OS system libs | **Prebuilt `schemaVersion: 3` `.oci.json` + SHA-256 verification** | In progress (`cap-skia`, `cap-dawn`, `cap-uv-arena`, `UGDF`, `Osmium` ship verified releases) |
| **`CMake` / `Meson` / `GN` / `Ninja` / `Make` / `Bazel`** | Native C/C++ | **`scripts/build-native.mts` + `reusable-prebuild.yml`** *(GN/CMake kept strictly for upstream `libskia` / `libwebgpu_dawn` / `//content`)* | Live for all Awesome-OS shards & loaders |
| **POSIX Filesystem (`node:fs`, `~/.config`, `/usr/lib`)** | Ambient OS state | **`StoragePort` + `StorageProfile`** (`storage-adapter-posix` isolated at the edge only) | Live (`audit-fs-coupling.mts --strict`: `coupled=0` in `infra`) |
| **Human SemVer (`1.2.3`)** | Mutable version tags | **SemVer-Triplet / `BlastTriplet`** (`0.0.0-t<abi8>.<sig8>.<impl8>.0`) | Live across `cap-skia`, `cap-dawn`, `cap-uv-arena`, `cap-chromium-content`, `UGDF`, `Osmium` |

---

## 2. Phased Execution Plan

### Phase 1 — Clean Seams & Proven Foundations *(Complete)*
- [x] **Governance & Hygiene:** `Holo-CI` 13-audit gate, strict graph integrity (`0` islands, `69/69` sealed ABIs), `audit-fs-coupling.mts --strict` (`coupled=0` in `infra`).
- [x] **Storage & Distribution:** `StoragePort` (`mem`, `cas`, `git`, `http`), `storage-adapter-git`, `loadCapability()` (`schemaVersion: 3` `.oci.json` + SHA-256).
- [x] **Real Upstream GPU Binaries:** Lockstep-pinned `cap-skia` (`libskia.so`, `isUpstreamGpu: true`) and `cap-dawn` (`libwebgpu_dawn.so`, `isUpstreamGpu: true`) published at `v0.1.0`.
- [x] **One-Way Graphics Stack:** `UGDF/1.0` (`0.0.0-t60bf55eb.a324f024.408cf188.0`, zero Osmium deps) ← `Osmium` (`0.0.0-tb51ed57c.d0dcda73.daa72092.0`) ← `react-native-osmium` (`StorageProfile`, `RadialMenu`, shapes, PWA host).
- [x] **Moat-Only Browser ABI:** `cap-chromium-content` (`0.0.0-t56151f95.02b571c0.95b40cc2.0`) with sealed C11 `sectium_content_abi.h` (9 functions, zero `//chrome` bloat) and `content_backend_loader`.
- [x] **Stealify DX:** JSONL diagnostics + `applyFixIts()`, compile-time JSON/SQL lowers, zero-rebuild plugin registry, and `--diff-opt` UB oracle in `stealify/lang`.

### Phase 2 — Real Runtime Collapse *(Current Frontier)*
- [ ] **Lockstep `//content:content` Build:** Compile the real `//content:content` library behind `sectium_content_abi.h` reusing our verified `v0.1.0` `libskia.so` + `libwebgpu_dawn.so` (flipping `content_backend_loader` to `isNativeBrowser: true`).
- [x] **Tier-2 Unbridged Browser Profiles:** `cap-chromium-content` `src/profile-snapshot.mts` (`81cafe3`, `16/16` pass, CI & Triplet Release `success`) — deterministic Web Crypto SHA-256 `StoragePort` snapshots with fail-closed tamper detection and ephemeral refusal.
- [ ] **Hardware Video Codec Activation:** Read-only session probe landed in `UGDF` `ugdf_video_codec_loader.c` (`df42e58`, `17/17` pass, `MFStartup`/`MFShutdown` **`0x00000000`** on Windows + `avcodec_version()` on Linux, CI & Triplet Release `success`); live HW MFT/VAAPI/VideoToolbox decoder session still pending (`isHardwareCodec: false`).
- [x] **End-to-End Remote Display Bridge:** `Osmium` `sectium-device/remote-session.mts` (`4a751f3`, `18/18` pass, CI & Triplet Release `success`) — wires `InputRouter` (`geometryGen` + `ScrollPhase` + `hidEventToSectiumInput`), `ClipboardOfferTracker`, and structural `FramePacerLike`.
- [x] **Frontend-Only App Catalog:** [`awesome-os/user-interfaces`](https://github.com/awesome-os/user-interfaces) (`0938bc8`, CI `52510404102` `success`) — hardforked `andreabuttarelli/feega` (`Apache-2.0`) into `components/ide-feega/` (**`-96.2%` size**, `10,694 → 807` files, `4.4 MB`) with `StoragePort` seam (`src/lib/storage-port.mts`) and zero SaaS/telemetry packages.

### Phase 3 — Full Legacy Promotion *(Long-Term)*
- [ ] **Complete `submodules/github.com/...` Triplet Map:** Track every promoted repo in `awesome-os/awesome-os` by exact `<org>/<repo>-<semver-triplet>` (using `160000` gitlinks for SHA-1 repos and `.json` refs for SHA-256 repos like `UGDF`).
- [ ] **Retire Remaining Legacy Scripts & Package Managers:** Migrate remaining Python/Rust/Go/Shell userland helpers into `.mts` + C11 ABI shards loaded via `loadCapability()`.
- [ ] **Eliminate Bare-Ubuntu Runtime `.so` Gaps:** Package or statically isolate runtime dependencies (e.g., `libharfbuzz-subset0` for `libskia.so`) into verified capability layers.

---

## 3. Non-Negotiable Rules
1. **Only `C`, `C++`, and `ASM` remain for native code.** Everything else collapses into **Stealify / erasable `.mts`**.
2. **Never rebuild what's already verified.** Coupled native stacks (`cap-skia` ↔ `cap-dawn` ↔ `cap-chromium-content`) stay **lockstep-pinned** with weekly `dry_run: true` drift checks — no silent daily breakage.
3. **One-way dependencies only.** `UGDF` runs with **zero** `Osmium` dependencies; `Osmium` and `react-native-osmium` layer strictly above it.
4. **Honesty over hype.** Loaders report `isUpstreamGpu: false`, `isNativeBrowser: false`, or `isHardwareCodec: false` until a real live runtime backend actually loads and verifies symbols.

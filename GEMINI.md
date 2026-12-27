# GEMINI.md - Project Context & Guidance for `Pred`

## 1. Project Overview

`Pred` is an audio asset management repository and sound library designed for a custom **Predator**-themed pinball machine. The project is an extensive custom re-theme and software modernization of a classic **PinballBrothers** pinball machine.

The sound library targets deployment onto the pinball machine's embedded Linux operating system at the standard runtime path:
```
/opt/game/audio/
```

The repository maintains two primary trees representing the asset evolution:
1. `original/opt/game/audio/`: The full baseline library of 753 OGG Vorbis audio assets, comprising music tracks, voice callouts from the 1987 film *Predator*, mechanical sound effects, mode loops, multiballs, and diagnostic audio.
2. `new/opt/game/audio/`: An active update tier containing 67 remastered, high-bitrate (~500 kbps) audio tracks that overwrite/supersede their counterparts in `original/`.

---

## 2. Directory Structure & Key Components

```
/workspace/
├── README.md                     # Minimal project marker ("# Pred")
├── docker-compose.agent.yml      # Local Docker container definition (node:22-bookworm)
├── .gitignore / .geminiignore    # Ignore patterns (.agent.env, etc.)
├── new/                          # Remastered & updated audio assets (67 files)
│   └── opt/game/audio/
│       ├── Audio_test/           # High-fidelity test tracks
│       ├── Base SFX/             # High-bitrate sound effects & loops
│       ├── Modes/                # Remastered mission mode background loops & stings
│       ├── Multiballs/           # High-fidelity multiball music & sequence audio
│       └── OOM/                  # Remastered Out-Of-Mode themes, loops & awards
└── original/                     # Complete baseline audio library (753 files)
    └── opt/game/audio/
        ├── LeftRightTest.ogg     # Stereo balance test track
        ├── Service_*.ogg         # Coin-door diagnostic service buttons (Confirm, Down, Escape, Up)
        ├── Audio_test/           # Audio engine benchmarks & prototype loops
        ├── Base SFX/             # 130 playfield switch & mechanical sound effects
        ├── Combos/               # Playfield shot combination audio (Close_Call, Scorpio_Combo)
        ├── development/          # Audio pacing test counts (count_1.ogg .. count_10.ogg)
        ├── Modes/                # Five core story missions + undefined loop tracks
        ├── Multiballs/           # Seven multiball events
        └── OOM/                  # Out-Of-Mode base gameplay, objectives, and 174 callout clips
```

---

## 3. Audio Taxonomy & Subsystem Mapping

In pinball rule programming (e.g., Mission Pinball Framework / custom C++/Python pinball engines), audio is partitioned into distinct states:

### 3.1. Base SFX (`Base SFX/`)
Interactive sound effects triggered by mechanical playfield switches, coils, and sensors:
- **Playfield Switches:** Bumpers, slingshots, drop targets (`RAVEN_SFX_Pred_DropDownTargets`), standup targets (`RAVEN_SFX_predStandUp`), standup banks, spinners, inlanes, outlanes, orbits.
- **Ramps & Diverters:** Ramp entry sounds, right ramp mission enters, first exits.
- **Mechanical Devices:** Ball trough plunge (`RAVEN_SFX_PlungeBall`, `RAVEN_SFX_PlungeHold_Loop`), magnet captures (`RAVEN_SFX_Magnet_Capture_*`), scoop ejects, VUK (Vertical Up-Kicker) to MiniGun feeds (`RAVEN_SFX_VUKToMiniGun*`), knocker, helicopter rotor sounds (`Raven_Prop_Heli_*`), minigun bursts (`RAVEN_SFX_MiniGunShoot_*`), tilt warnings, and tilt slams (`RAVEN_SFX_Tilt`, `RAVEN_TILT_MU`).

### 3.2. Story / Game Modes (`Modes/`)
Five themed gameplay modes based on key sequences from *Predator*:
1. **Green Berets (`Green_Berets/`):** Investigation of Jim Hopper's slaughtered squad. Features Dillon dialogue quotes, instruction callouts, and intro/complete tracks.
2. **Hunter and Prey (`Hunter_and_Prey/`):** Stalking sequence with multi-stage audio progression (`HP_MODE_MU_Stage_Prog_*`) and specific shot hits (`HP_MODE_P1_SHOT_Rand_*`).
3. **Setting Traps (`Setting_Traps/`):** Building defensive perimeter; dialogue from Anna, Mac, Poncho, and Dillon with trap-laying cues.
4. **The Assignment (`The_Assignment/`):** Mission deployment and helicopter transport build sequence (`TA_Mode_BuildHeli_SFX_*`).
5. **The Hostage (`The_Hostage/`):** Guerrilla camp rescue mission, tracking caught/escaped status (`HO_MODE_CAUGHT_ALL_MU`, `HO_MODE_ESCAPED_ALL_MU`).

### 3.3. Multiballs (`Multiballs/`)
Seven distinct multiball modes with intro stings, background loops, lock cues, and jackpot fanfare:
- **Camp Attack:** Assault on the guerrilla base.
- **Final Combat:** Multi-phase wizard multiball against the Predator (Phase 1, Phase 2, Phase 3, Victory loop).
- **Get to the chopper:** Escape sequence multiball featuring thermal vision sound cues (`PREDATOR_THERMAL_VISION_LOOP.ogg`).
- **Hunter:** Predator hunting multiball with progressive kill stings (`MB_HMB_KILL_1_MU` .. `6`).
- **Jungle Blast:** Heavy firepower multiball with ball lock notifications (`MB_JB_Lock_BALL_*`).
- **Mission Commander:** Major wizard mode multiball.
- **Trophy:** Predator skull/spine trophy collection multiball (`OOM_LOOT_*`).

### 3.4. Out-Of-Mode (`OOM/`)
General gameplay audio active when no timed mission or multiball is controlling the playfield:
- **Primary Loops:** `Raven_OOM_General_MU_Loop_1..3`, `Raven_OOM_General_MU_New_Loop`, `Raven_OOM_SL_General_MU_New_Loop`.
- **Objectives:**
  - `Ambush`: Sudden enemy attack audio.
  - `Collect soldiers`: Rescuing/assembling the squad (Dutch, Dillon, Mac, Blain, Billy, Poncho, Hawkins).
  - `Guns and ammo`: Weapon collection sweeps and clip replenishment.
  - `Jungle Encounters` & `Jungle Hunt`: Ambient wilderness audio and encounter progressions.
  - `Predator Attacks`: Cloaked predator movements (`Move_Rand_*`), scream sounds, thermal laser red-shot FX, shield deflections, and player death cues (`MU_DEATH_*`).
- **Rewards & Milestones:** Extra Ball, Mystery Award, Skill Shot, End of Ball bonus countdown (`OOM_EOB_*`), Game Over, Grand Champion, and High Score loops.
- **OOM Callouts (`OOM/OOM Callouts/`):** 174 speech clips containing iconic voice lines from Arnold Schwarzenegger (Major Dutch Schaefer), Carl Weathers (Dillon), Jesse Ventura (Blain), Bill Duke (Mac), Sonny Landham (Billy), and system prompts (Jackpot, Super Jackpot, Mega Jackpot, Lock Lit, Ball Save).

### 3.5. System Diagnostics & Cabinet Service
- Root directory files:
  - `LeftRightTest.ogg`: Stereo channel alignment.
  - `Service_Confirm.ogg`, `Service_Down.ogg`, `Service_Escape.ogg`, `Service_Up.ogg`: Audio feedback for the standard 4-button service door inside the pinball coin door.

---

## 4. Audio Specifications & Naming Conventions

### 4.1. File & Codec Specifications
- **Format:** Ogg Vorbis (`.ogg`)
- **Channels:** 2 (Stereo)
- **Sample Rate:** 44,100 Hz
- **Original Asset Profile:** Encoded via `Lavf60` / `libvorbis` at nominal bitrate ~112 kbps.
- **New/Remastered Profile:** Encoded via `Xiph.Org libVorbis (Reducing Environment)` at nominal bitrate ~500 kbps (uncompressed audio quality tailored for high-end arcade cabinet sound systems).

### 4.2. Token Nomenclature
File naming follows strict semantic patterns:

| Token | Meaning | Description |
|---|---|---|
| `MU` | Music | Musical tracks, loops, stingers, or fanfares |
| `SFX` | Sound Effect | Mechanical, impact, weapon, or environmental effect |
| `CO` | Callout | Character spoken line or machine voice prompt |
| `Rand_<N>` | Random Selection | One of $N$ alternative variations picked at runtime to prevent repetitive playback fatigue |
| `Loop` | Seamless Loop | Audio file edited with seamless loop boundaries for continuous play |
| `<N>_ms` / `<N>ms` | Explicit Duration | Track duration in milliseconds (e.g., `HP_MODE_BG_MU_11266_ms.ogg`). Critical for pinball audio engines to sync mode timers, light shows, and tempo-matched transitions |
| `SJP` | Super Jackpot | Sound/callout for pinball Super Jackpot achievements |
| `EOB` | End of Ball | Audio played during end-of-ball bonus reckoning |
| `P1`, `P2`, `P3` | Phase / Player | Denotes game phase (e.g. `FB_Phase1_*`) or player number (`P1_Add`) |

---

## 5. Operations & Workflows

### 5.1. Target Deployment Overlay Strategy
To assemble the complete runtime sound package for the pinball machine:
1. Start with the baseline files from `original/opt/game/audio/`.
2. Overlay the updated files from `new/opt/game/audio/` so that remastered versions overwrite originals.

**Deployment Command (Rsync):**
```bash
# Sync baseline assets
rsync -av original/opt/game/audio/ /opt/game/audio/

# Overlay updated/remastered assets
rsync -av new/opt/game/audio/ /opt/game/audio/
```

### 5.2. Comparing Asset Sets
To list which files in `original` have been updated in `new` or calculate file differences:
```bash
python3 -c "
import os

orig = {os.path.relpath(os.path.join(r, f), 'original/opt/game/audio') for r, _, fs in os.walk('original/opt/game/audio') for f in fs}
new = {os.path.relpath(os.path.join(r, f), 'new/opt/game/audio') for r, _, fs in os.walk('new/opt/game/audio') for f in fs}

print(f'Total Original: {len(orig)}')
print(f'Total Remastered in New: {len(new)}')
print(f'Updated overlay coverage: {len(orig & new)}/{len(orig)} ({(len(orig & new)/len(orig))*100:.1f}%)')
"
```

### 5.3. Vorbis Header Integrity Check
Use Python to inspect OGG Vorbis headers and confirm 44.1 kHz stereo configuration across files:
```python
import struct, sys

def check_ogg(path):
    with open(path, 'rb') as f:
        header = f.read(27)
        if len(header) < 27 or header[:4] != b'OggS':
            return False, "Not an Ogg file"
        _, _, _, _, _, _, segments = struct.unpack('<BBQIIIB', header[4:])
        table = f.read(segments)
        body = f.read(sum(table))
        if len(body) >= 29 and body[1:7] == b'vorbis':
            channels = body[11]
            rate = struct.unpack('<I', body[12:16])[0]
            nom_br = struct.unpack('<I', body[20:24])[0]
            return True, f"{channels}ch, {rate}Hz, ~{nom_br//1000}kbps"
        return False, "Not Vorbis"
```

### 5.4. Working with Git & Binary Audio Files
- All audio assets are stored as binary Ogg files.
- When committing changes, avoid unnecessary git churn by only staging files that were intentionally modified or added.
- Never recompress or alter sample rates without explicit instruction, as pinball playback engines expect 44.1 kHz stereo Vorbis streams.

### 5.5. Audio Remastering Catalog & Web Application Terminology
- Baseline audio tracks that do not require remastering (original file is retained) are designated as **`Excluded`**.
- Exclusions are managed via GitHub Issues with the label **`audio-exclude`** (title `Exclude: [track]`), which a GitHub Action compiles into `data/exclusions.json`. Closing the issue reopens the track for remastering.
- The user action in the web UI to mark a track as not needing remastering is **`Exclude`** (which opens a pre-filled `audio-exclude` GitHub issue), and **`Undo`** links directly to close the issue.
- Audio notes and feedback are managed via GitHub Issues with the `audio-feedback` label, compiled into `data/issues.json`.
- The application targets deployment on the `github-app` branch.

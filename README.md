# KRISHNA: THE JOURNEY — From a School Student to a Full-Stack, Android, Game and AI Developer

A playable **continuous 3D open-world Nashik city** autobiographical adventure & driving game built with **Three.js (WebGL2)**, **React 19**, **TypeScript**, and **Tailwind CSS**, chronicling the real-life journey of **Krishna Patil Rajput** (*Formal name: Krishna Ajaysing Patil*, brand: **KRISHNACODERS**) across **8 connected Nashik, Maharashtra institutions** and **10 chronological chapters**.

> **Original Profile Backup**: The original GitHub profile README and banner HTML from `Krishna67890/krishna67890` are preserved in `/backup/` and `/public/assets/`.
> **Engine Note**: This browser edition runs on Three.js / WebGL2. Native Unreal Engine 5 (`Nanite`, `Lumen`, `World Partition`) builds require a local UE5 C++/Blueprint project packaged on Windows/macOS/Linux for Desktop, Android (APK/AAB via Android SDK/NDK), or iOS (Xcode).

---

## Controls (On-Foot & Driving)

| Action | Keyboard / Mouse | Touch / Gamepad |
|---|---|---|
| Walk / Drive & Steer | `W` `A` `S` `D` or Arrow Keys | Analog Left Thumbstick |
| Enter / Exit Personal Car | `V` (or `E` near car) | Touch `DRIVE CAR` / `EXIT CAR` |
| Handbrake / Jump | `Space` | Touch `BRAKE` / `JUMP` |
| Switch Camera (Chase / Cockpit) | `C` (while driving) | HUD Camera button |
| Headlights / Car Horn | `L` (lights) · `F` (horn) | HUD Driving Dashboard buttons |
| Orbit Camera | Click & Drag Mouse (or `Q` / `R`) | Right-Side Drag Look Pad |
| Interact | `E` (friends, orbs, fuel stations, terminals) | Touch `INTERACT` button |
| City GPS Map | `M` | HUD `City GPS (M)` button |
| Mission Tracker | `Tab` | HUD `Missions (Tab)` button |
| Collapse / Show HUD Dock | `H` | Dock toggle button |
| Pause Menu | `Esc` | HUD `Pause` button |

---

## One Continuous 3D Nashik Open World (8 Institutions · 6 Campus Districts)

All campuses coexist inside one continuous drivable city connected by arterial Nashik highways (`Jail Rd`, `Wadala Rd`, `College Rd`, `NH-60`, `Nashik–Aurangabad Hwy`), **Dwarka Circle**, and **two navigable Godavari River bridges**, with animated AI highway traffic, district chunk streaming, 3 Fuel/EV stations, and a dynamic Day/Night cycle:

1. **Holy Flower English Medium School** *(Chapter 1 · Jail Road, Lokhande Mala, Nashik Road · `19.9745° N, 73.8324° E`)* — Friend **Praful Rawale**.
2. **K.K. Wagh English Medium School** *(Chapter 2 · Wadala Shivar, DGP Nagar-1 · `19.9760° N, 73.8000° E`)* — Class 10 (`61%`), Post-10th HTML & CSS, friends **Malhar Gund** & **Tejas Gholap**.
3. **Spectrum Classes** *(Chapter 3 · 11th Standard `75%`)* — Multi-story coaching building with walkable upper gallery stairs and branch selector (`Nashik Road` / `Gangapur Road` / `Canada Corner` / custom address).
4. **HAL Ozar Junior College** *(Chapter 4 · Ozar Township · `20.1050° N, 73.9490° E`)* — Class 12 (`57%`), CET Prep, React & Next.js websites, friends **Aniket Kardile** & **Keshav**.
5. **CET & BCS College** *(Chapter 5 · 4-Month Turning Point)* — Editable Nashik college name/address, friend **Vivaan Rautela**.
6. **Matoshri Education Campus (Eklahareshivar · `19.9917° N, 73.9107° E`)** *(Chapters 6–10)* — Features **3 separated campus buildings**:
   - **Matoshri College of Nursing**
   - **Matoshri College of Pharmacy**
   - **Matoshri College of Engineering & Research Centre (MCOERC)** — `6.68` / `6.28 SGPA`, friends **Aniket Kardile** & **Tanmay Patil**, IT Lab, Android Studio Wing (`10+` apps), Game Studio Sandbox (`20+` games, BlockQuest 3D Builder, playable arcade), 3rd-Year IT AI Research Wing (`10` AI projects), and **4 Verified Hackathon Medals**.

---

## Persistence & Developer Skill Tree

- **52-Skill Developer Tree** across 6 domains: Web Full-Stack, Android, Game Dev, AI & Agents, Cybersecurity & Linux, and Core Engineering, auto-unlocked by chronological chapters or manually upgraded with earned Skill Points (`SP`).
- **Save System**: `localStorage` 3-slot persistence (`krishna_journey_v4_slot_*`) saving player position, parked car coordinates, fuel level, active GPS target, discovered campuses, and stats (`distanceWalked` & `distanceDriven`).

---

## Installation & Development

```bash
npm install
npm run dev
npm run lint
npm run build
npm start
```

# Crown of Ashes

**Crown of Ashes** is an action-packed, top-down roguelite / bullet hell dungeon crawler built entirely in Vanilla JavaScript and HTML5 Canvas. 
Dive into a procedurally generated dungeon, discover powerful items, and defeat massive bosses in your endless descent.

## 🚀 Features

- **Massive Roster**: Choose from nearly **30 unique characters**, each with distinct stats, passives, and bullet behaviors.
- **Endless Depth**: Explore **30 distinct floors/biomes** (from the classic Dungeon and Volcano to the surreal Dream, Nightmare, and the Core), followed by an Endless Mode.
- **Epic Boss Fights**: Face off against **10 unique bosses** featuring custom AI, bullet-hell patterns, and dash mechanics.
- **Deep Item System**: Collect and stack tons of items across different rarities (Common, Rare, Legendary, Cursed) that drastically alter your gameplay.
- **Procedural Generation**: Every run features a newly generated map with regular rooms, shops, and a trapdoor leading to the next floor.
- **Local Co-op**: Plug in another set of controls and play with a friend on the same screen!

## 📂 Project Structure

The codebase has been refactored into a clean, modular architecture:
- `index.html`: The main entry point containing the canvas and script includes.
- `css/style.css`: Minimal styling for the canvas and fonts.
- `js/main.js`: Initialization and resize handling.
- `js/globals.js`: Global state variables and configuration.
- `js/data.js`: Core data definitions (Characters, Enemies, Items, Floors, Bosses).
- `js/entities.js`: Player factory functions, passive skill hooks, and item applying logic.
- `js/map.js`: Procedural map generation algorithms.
- `js/logic.js`: The core game loop, collision detection, physics, and AI logic.
- `js/input.js`: Keyboard and mouse event listeners.
- `js/render.js`: All Canvas rendering functions (HUD, Menus, Inventory, Game Scene).
- `js/utils.js`: Helper functions (math, distances, messages).

## 🛠️ How to Run

The game requires a web server to serve the modular script files correctly (due to CORS/module restrictions). A ready-to-use Docker environment is provided!

### Using Docker (Recommended)
1. Ensure you have Docker installed.
2. Open a terminal in the project directory.
3. Run the following command:
   ```bash
   docker compose up -d --build
   ```
4. Open your browser and navigate to: **[http://localhost:8080](http://localhost:8080)**

## 🎮 Controls

### Player 1 (Mouse & Keyboard)
- **W, A, S, D**: Move
- **Mouse**: Aim
- **Left Click**: Shoot (Hold for continuous fire)
- **Shift**: Dash
- **E**: Interact / Buy from Shop
- **TAB**: Open/Close Inventory
- **P / Esc**: Pause Game
- **R**: Quick Restart

### UI Navigation
- **Menus**: Point and click to navigate the UI, guide, and character selection.
- **Inventory**: Use the mouse wheel to scroll through your collected items and hover over them to read their stats.

## 🗺️ Roadmap (Upcoming Features)

This is just the **v1.0 Release**! We have ambitious plans for the future of *Crown of Ashes*:

- **💾 Save System (Local Storage)**: Save your progress, unlocked characters, and run history between sessions.
- **🌐 Online Co-op**: Play with your friends over the internet using WebSockets or WebRTC instead of just local shared screen.
- **🔊 Sound & Music**: Addition of an original chiptune/retro soundtrack and satisfying sound effects for shooting, dashing, and defeating bosses.
- **🏆 Achievements & Unlocks**: Meta-progression system where you complete specific challenges to unlock the rarest characters and items.
- **🎮 Gamepad Support**: Full controller integration for twin-stick shooter mechanics.
- **🧩 Advanced Room Generation**: More complex dungeon layouts with puzzle rooms, hazards, and interactive elements.

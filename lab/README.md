# Pramāṇa: live 3D concrete lab

The demo site for the M-Sand self-driving lab project. Scrolling walks through one full test:
weigh, batch, mix, slump, cast, cure, crush. "Design your order" calls the project's real pipeline API.

- `src/lab` the 3D lab (three.js), `src/site` loader, scroll wheelbarrow and footer
- `public/lab` the lab model, its timeline and baked light, exported from Blender
- Run: `npm install`, then `npm run dev`
- Deploy: a Vercel project with root directory `lab` (Vite preset)

Textures and light: Poly Haven (CC0). The first demo page is still in `docs/`.

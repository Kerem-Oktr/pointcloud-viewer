# PointCloud Viewer

A lightweight desktop viewer for `.pcd` (PCL Point Cloud Data) files. Drag, drop, and inspect 3D point cloud maps — no setup required.

![PointCloud Viewer](icon.svg)

## Download

Grab the latest **AppImage** from the [Releases](../../releases) page. Make it executable and run:

```bash
chmod +x PointCloud-Viewer-*.AppImage
./PointCloud-Viewer-*.AppImage
```

That's it — no install, no dependencies. Works on most modern Linux distros (x86_64).

## Features

- Open ASCII or binary PCD files (PCL v0.7)
- Drag & drop, file dialog, or open via CLI / file manager
- Color modes: RGB, height gradient, intensity, single
- Adjustable point size, dark / grid / light backgrounds
- Z-up orbit camera with frame-to-fit and reset
- Single-instance: opening another `.pcd` reuses the running window

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Ctrl+O` | Open file |
| `R` | Reset camera |
| `F` | Frame current cloud |
| `G` | Toggle grid |
| `A` | Toggle axes |

## Mouse

- Left button: rotate
- Right button: pan
- Wheel: zoom

## Build from source

```bash
git clone https://github.com/Kerem-Oktr/pointcloud-viewer.git
cd pointcloud-viewer
npm install
npm start            # run in dev
npm run dist         # build AppImage into ./dist
```

Requires Node.js 18+ (a portable copy is downloaded into `./node` if you used the bundled `launch.sh`).

## Tech

Electron + Three.js. PCD parsing via `three/examples/jsm/loaders/PCDLoader.js`.

## License

MIT

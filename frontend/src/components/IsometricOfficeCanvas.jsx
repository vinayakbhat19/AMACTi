import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Eye, Shield, Terminal, Sparkles, RefreshCw, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';

export const AGENT_DEFS = [
  { id: 1, deskId: "ws1", name: "Domain Inspector", shortLabel: "Domain", codeName: "RECON", role: "DNS & WHOIS History", score: 0, badge: "🌐" },
  { id: 2, deskId: "ws2", name: "Network Scanner", shortLabel: "Network", codeName: "SCAN", role: "Ports & Exposed Services", score: 0, badge: "🔍" },
  { id: 3, deskId: "ws3", name: "SSL Verifier", shortLabel: "SSL/TLS", codeName: "CERTZ", role: "HTTPS & Cert Security", score: 0, badge: "🔒" },
  { id: 4, deskId: "ws4", name: "Phishing Detector", shortLabel: "Phishing", codeName: "LURE", role: "Fake Forms & Brand Lures", score: 0, badge: "🎣" },
  { id: 5, deskId: "ws5", name: "Malware Analyzer", shortLabel: "Malware", codeName: "VENOM", role: "Payloads & Injections", score: 0, badge: "🧪" },
  { id: 6, deskId: "ws6", name: "Reputation Checker", shortLabel: "Reputation", codeName: "TRUST", role: "Global Blocklist Feeds", score: 0, badge: "🛡️" },
  { id: 7, deskId: "ws7", name: "Redirect Tracer", shortLabel: "Redirect", codeName: "TRACE", role: "Cloaking & Stealth Hops", score: 0, badge: "🧭" },
  { id: 8, deskId: "ws8", name: "Report Compiler", shortLabel: "Compiler", codeName: "SCRIBE", role: "Threat Score Synthesis", score: 0, badge: "📝" }
];

const ROOM_COMPONENTS = [
  {
    id: "holo",
    label: "Holo Desk",
    name: "Central Hologram Desk",
    tag: "CORE HUB",
    desc: "Slate command console (#7c8798 / #687384) with glowing cyan side panels, world map projection, volumetric light cone, animated pie chart card, and rising 3D bar panels.",
    specs: [
      ["Footprint", "2.6m × 1.45m × 0.86m"],
      ["Projection", "3D Volumetric Cyan HUD"],
      ["Console Finish", "Slate Steel (#7c8798 / #687384)"]
    ]
  },
  {
    id: "ws1",
    label: "Desk 01",
    name: "Workstation 01 (Top-Left) — RECON",
    tag: "DOMAIN INSPECTOR",
    desc: "North-west perimeter workstation with solid oak tabletop, drawer pedestal, CRT monitor, keyboard, mouse pad, document tray, and tucked swivel chair.",
    specs: [
      ["Grid Zone", "North-West Corner (WS-01)"],
      ["Assigned Specialist", "Domain Inspector (RECON)"],
      ["Desktop Rig", "CRT Terminal + WHOIS Logger"]
    ]
  },
  {
    id: "ws2",
    label: "Desk 02",
    name: "Workstation 02 (North-Center) — SCAN",
    tag: "NETWORK SCANNER",
    desc: "North-wall workstation aligned below the Brainstorm whiteboard, equipped with CRT monitor on riser stand, mechanical keyboard, mouse, and tucked chair.",
    specs: [
      ["Grid Zone", "North-Center Wall (WS-02)"],
      ["Assigned Specialist", "Network Scanner (SCAN)"],
      ["Desktop Rig", "CRT Terminal + Socket Prober"]
    ]
  },
  {
    id: "ws3",
    label: "Desk 03",
    name: "Workstation 03 (Top-Right) — CERTZ",
    tag: "SSL VERIFIER",
    desc: "North-east workstation beside the skyline window, featuring wooden tabletop, side storage drawers, CRT display, peripherals, and empty swivel chair.",
    specs: [
      ["Grid Zone", "North-East Corner (WS-03)"],
      ["Assigned Specialist", "SSL Verifier (CERTZ)"],
      ["Desktop Rig", "CRT Terminal + Cipher Validator"]
    ]
  },
  {
    id: "ws4",
    label: "Desk 04",
    name: "Workstation 04 (Mid-Left) — LURE",
    tag: "PHISHING DETECTOR",
    desc: "West-wall workstation beneath the sticky-note corkboard with full computer terminal, mouse pad, paper tray, and clear aisle access.",
    specs: [
      ["Grid Zone", "West Perimeter (WS-04)"],
      ["Assigned Specialist", "Phishing Detector (LURE)"],
      ["Desktop Rig", "CRT Monitor + Lure Scanner"]
    ]
  },
  {
    id: "ws5",
    label: "Desk 05",
    name: "Workstation 05 (Mid-Right) — VENOM",
    tag: "MALWARE ANALYZER",
    desc: "East-side workstation aligned adjacent to the network printer and server rack, featuring slate-teal top finish, CRT monitor, and tucked swivel chair.",
    specs: [
      ["Grid Zone", "East Perimeter (WS-05)"],
      ["Assigned Specialist", "Malware Analyzer (VENOM)"],
      ["Desktop Rig", "CRT Terminal + Sandbox Dissector"]
    ]
  },
  {
    id: "ws6",
    label: "Desk 06",
    name: "Workstation 06 (Bottom-Left) — TRUST",
    tag: "REPUTATION CHECKER",
    desc: "South-west foreground workstation with floor-routed cable conduit, mini potted succulent, CRT display, keyboard, mouse, and tucked swivel chair.",
    specs: [
      ["Grid Zone", "South-West Corner (WS-06)"],
      ["Assigned Specialist", "Reputation Checker (TRUST)"],
      ["Desktop Rig", "CRT + Threat Feed Collector"]
    ]
  },
  {
    id: "ws7",
    label: "Desk 07",
    name: "Workstation 07 (South-Center) — TRACE",
    tag: "REDIRECT TRACER",
    desc: "South-center foreground workstation facing inward toward the holographic command hub, complete with drawer pedestal, CRT monitor, and swivel chair.",
    specs: [
      ["Grid Zone", "South-Center Aisle (WS-07)"],
      ["Assigned Specialist", "Redirect Tracer (TRACE)"],
      ["Desktop Rig", "CRT Terminal + Hop Tracer"]
    ]
  },
  {
    id: "ws8",
    label: "Desk 08",
    name: "Workstation 08 (Bottom-Right) — SCRIBE",
    tag: "REPORT COMPILER",
    desc: "South-east foreground workstation positioned beside the cyan AR floor pad, outfitted with full CRT terminal, peripherals, and tucked swivel chair.",
    specs: [
      ["Grid Zone", "South-East Corner (WS-08)"],
      ["Assigned Specialist", "Report Compiler (SCRIBE)"],
      ["Desktop Rig", "CRT Terminal + STIX 2.1 Bundler"]
    ]
  },
  {
    id: "rack",
    label: "Printer & Rack",
    name: "Network Printer & Server Rack",
    tag: "INFRASTRUCTURE",
    desc: "Dedicated east-corner infrastructure bay with shared network laser printer, mobile paper cart, and 42U server tower with blinking green/cyan status LEDs.",
    specs: [
      ["Server Tower", "42U Rack + Live Status LEDs"],
      ["Printer Bay", "Shared Laser Printer + Cart"],
      ["System State", "Online • High Availability"]
    ]
  },
  {
    id: "walls",
    label: "Wall Boards",
    name: "Brick Walls, Windows & Boards",
    tag: "ARCHITECTURE",
    desc: "Cutaway back walls with terracotta brick trim, 5 skyline windows, sticky-note corkboard, framed chart, and Brainstorm whiteboard (auto-hides in Side/Back views).",
    specs: [
      ["Left Wall", "Brick Trim + 3 Windows + Corkboard"],
      ["Right Wall", "2 Windows + Chart + Whiteboard"],
      ["Floor Grid", "9×9 Ceramic Tiles (#ede4d3 / #e5dac7)"]
    ]
  }
];

export default function IsometricOfficeCanvas({
  url = '',
  phase = 'IDLE',
  progress = 0,
  speed = 1,
  activeIdx = 0,
  agents = AGENT_DEFS,
  currentReport = null,
  onOpenReport,
  completedCount = 0,
  threatScore = 0,
  verdict = 'safe'
}) {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const animRef = useRef(null);

  // 3D Engine State
  const [selectedId, setSelectedId] = useState('holo');
  const [activePreset, setActivePreset] = useState('iso');
  const [holoPower, setHoloPower] = useState(true);
  const [screensOn, setScreensOn] = useState(true);
  const [showLabels, setShowLabels] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [angleReadout, setAngleReadout] = useState('Yaw 45° • Pitch 35°');

  // Mutable math state stored in ref for 60fps render loop
  const sRef = useRef({
    yaw: Math.PI / 4,
    pitch: 0.615,
    targetYaw: Math.PI / 4,
    targetPitch: 0.615,
    zoom: 0.96,
    targetZoom: 0.96,
    panX: -36,
    panY: 18,
    targetPanX: -36,
    targetPanY: 18,
    dragging: false,
    dragMoved: false,
    lastX: 0,
    lastY: 0,
    hitZones: [],
    calloutAnchors: [],
    selectedId: 'holo',
    holoPower: true,
    screensOn: true,
    showLabels: true,
    autoOrbit: false,
    width: 1280,
    height: 800,
    phase: 'IDLE',
    progress: 0,
    speed: 1,
    activeIdx: 0
  });

  // Keep ref synchronized with state toggles
  useEffect(() => {
    sRef.current.selectedId = selectedId;
    sRef.current.holoPower = holoPower;
    sRef.current.screensOn = screensOn;
    sRef.current.showLabels = showLabels;
    sRef.current.autoOrbit = autoOrbit;
    sRef.current.phase = phase;
    sRef.current.progress = progress;
    sRef.current.speed = speed;
    sRef.current.activeIdx = activeIdx;
  }, [selectedId, holoPower, screensOn, showLabels, autoOrbit, phase, progress, speed, activeIdx]);

  const selectComponent = useCallback((id) => {
    setSelectedId(id);
    sRef.current.selectedId = id;
  }, []);

  const setCameraPreset = useCallback((preset) => {
    setActivePreset(preset);
    setAutoOrbit(false);
    sRef.current.autoOrbit = false;

    const offsetPanX = 0;

    if (preset === 'iso') {
      sRef.current.targetYaw = Math.PI / 4;
      sRef.current.targetPitch = 0.615;
      sRef.current.targetZoom = 0.96;
      sRef.current.targetPanX = offsetPanX;
      sRef.current.targetPanY = 18;
    } else if (preset === 'top') {
      sRef.current.targetYaw = 0;
      sRef.current.targetPitch = 1.48;
      sRef.current.targetZoom = 0.90;
      sRef.current.targetPanX = offsetPanX;
      sRef.current.targetPanY = 10;
    } else if (preset === 'side') {
      sRef.current.targetYaw = 0;
      sRef.current.targetPitch = 0.14;
      sRef.current.targetZoom = 1.02;
      sRef.current.targetPanX = offsetPanX;
      sRef.current.targetPanY = 64;
    } else if (preset === 'low') {
      sRef.current.targetYaw = Math.PI / 4 + 0.18;
      sRef.current.targetPitch = 0.34;
      sRef.current.targetZoom = 1.06;
      sRef.current.targetPanX = offsetPanX;
      sRef.current.targetPanY = 40;
    } else if (preset === 'holo') {
      sRef.current.targetYaw = Math.PI / 4 - 0.12;
      sRef.current.targetPitch = 0.50;
      sRef.current.targetZoom = 1.58;
      sRef.current.targetPanX = offsetPanX;
      sRef.current.targetPanY = 42;
      selectComponent('holo');
    }
  }, [selectComponent]);

  const adjustZoom = useCallback((delta) => {
    sRef.current.targetZoom = Math.min(2.4, Math.max(0.60, sRef.current.targetZoom + delta));
  }, []);

  const resetCamera = useCallback(() => {
    setCameraPreset('iso');
  }, [setCameraPreset]);

  // Main 3D Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const INK = '#232024';

    const getCameraBasis = () => {
      const cosY = Math.cos(sRef.current.yaw);
      const sinY = Math.sin(sRef.current.yaw);
      const cosP = Math.cos(sRef.current.pitch);
      const sinP = Math.sin(sRef.current.pitch);
      return {
        cosY, sinY, cosP, sinP,
        toEye: {
          x: sinY * cosP,
          y: sinP,
          z: cosY * cosP
        }
      };
    };

    const project3D = (x, y, z) => {
      const { cosY, sinY, cosP, sinP } = getCameraBasis();
      const rx = x * cosY - z * sinY;
      const rz = x * sinY + z * cosY;
      const ry = y * cosP - rz * sinP;
      const depth = -(y * sinP + rz * cosP);
      const scale = Math.min(sRef.current.width, sRef.current.height) * 0.088 * sRef.current.zoom;
      return {
        sx: sRef.current.width * 0.5 + sRef.current.panX + rx * scale,
        sy: sRef.current.height * 0.54 + sRef.current.panY - ry * scale,
        depth,
        scale
      };
    };

    const buildPrismFaces = (cx, cy, cz, sx, sy, sz, rotY, colors, outlineWidth = 2.0, highlight = false, layerBias = 0) => {
      const hx = sx * 0.5;
      const hy = sy * 0.5;
      const hz = sz * 0.5;
      const cosR = Math.cos(rotY);
      const sinR = Math.sin(rotY);
      const { toEye } = getCameraBasis();

      const localCorners = [
        [-hx, -hy, -hz],
        [ hx, -hy, -hz],
        [ hx, -hy,  hz],
        [-hx, -hy,  hz],
        [-hx,  hy, -hz],
        [ hx,  hy, -hz],
        [ hx,  hy,  hz],
        [-hx,  hy,  hz]
      ];

      const verts = localCorners.map(([lx, ly, lz]) => project3D(
        cx + lx * cosR - lz * sinR,
        cy + ly,
        cz + lx * sinR + lz * cosR
      ));

      const faceDefs = [
        { idx: [4, 7, 6, 5], nx: 0,     ny:  1, nz: 0,     color: colors.top,   bias: -0.015 },
        { idx: [0, 1, 2, 3], nx: 0,     ny: -1, nz: 0,     color: colors.bottom || colors.front, bias: 0.015 },
        { idx: [3, 2, 6, 7], nx: sinR,  ny:  0, nz: cosR,  color: colors.front, bias: 0 },
        { idx: [1, 0, 4, 5], nx: -sinR, ny:  0, nz: -cosR, color: colors.back || colors.front, bias: 0 },
        { idx: [2, 1, 5, 6], nx: cosR,  ny:  0, nz: -sinR, color: colors.right, bias: 0 },
        { idx: [0, 3, 7, 4], nx: -cosR, ny:  0, nz: sinR,  color: colors.left || colors.right, bias: 0 }
      ];

      const visible = [];
      for (const f of faceDefs) {
        const dot = f.nx * toEye.x + f.ny * toEye.y + f.nz * toEye.z;
        if (dot > 0.001) {
          const depth = (f.idx.reduce((acc, i) => acc + verts[i].depth, 0) / 4) + f.bias + layerBias;
          visible.push({
            poly: f.idx.map(i => verts[i]),
            color: f.color,
            depth,
            outlineWidth,
            highlight
          });
        }
      }
      return visible;
    };

    const drawPolyFace = (face) => {
      ctx.beginPath();
      face.poly.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      ctx.fillStyle = face.color;
      ctx.fill();

      if (face.highlight) {
        ctx.fillStyle = "rgba(71, 230, 232, 0.28)";
        ctx.fill();
      }

      if (face.outlineWidth > 0) {
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.lineWidth = face.outlineWidth;
        ctx.strokeStyle = face.highlight ? "#47e6e8" : INK;
        ctx.stroke();
      }
    };

    const drawWorldQuad = (corners3D, fillStyle, strokeStyle = INK, lineWidth = 1.8) => {
      const pts = corners3D.map(([x, y, z]) => project3D(x, y, z));
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
      ctx.closePath();
      if (fillStyle) {
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }
      if (strokeStyle && lineWidth > 0) {
        ctx.lineJoin = "round";
        ctx.lineWidth = lineWidth;
        ctx.strokeStyle = strokeStyle;
        ctx.stroke();
      }
      return pts;
    };

    // Render Architecture
    const renderArchitecture = (nowSec) => {
      const hlWalls = sRef.current.selectedId === "walls";
      const { toEye } = getCameraBasis();

      // Slate foundation slab
      buildPrismFaces(0, -0.24, 0, 9.6, 0.48, 9.6, 0, {
        top: "#ede4d3",
        front: "#3f434c",
        back: "#3f434c",
        right: "#2f3239",
        left: "#2f3239"
      }, 2.6, false)
        .sort((a, b) => b.depth - a.depth)
        .forEach(drawPolyFace);

      // Alternating warm cream 9x9 ceramic tiles
      const half = 4.8;
      const gridCount = 9;
      const tileSize = 9.6 / gridCount;
      for (let gx = 0; gx < gridCount; gx++) {
        for (let gz = 0; gz < gridCount; gz++) {
          const x0 = -half + gx * tileSize;
          const z0 = -half + gz * tileSize;
          const isAlt = (gx + gz) % 2 === 1;
          drawWorldQuad(
            [
              [x0, 0.001, z0],
              [x0 + tileSize, 0.001, z0],
              [x0 + tileSize, 0.001, z0 + tileSize],
              [x0, 0.001, z0 + tileSize]
            ],
            isAlt ? "#e5dac7" : "#ede4d3",
            "rgba(145, 132, 110, 0.42)",
            1.0
          );
        }
      }

      // Hide cutaway walls when viewing from Side Elevation or from behind
      const isSideView = sRef.current.pitch < 0.22;
      const showLeftWall = !isSideView && toEye.x > 0.15;
      const showRightWall = !isSideView && toEye.z > 0.15;

      if (showLeftWall) {
        buildPrismFaces(-4.92, 1.40, 0, 0.24, 2.8, 9.6, 0, {
          top: "#a95b4a",
          front: "#d8ceb8",
          back: "#50535b",
          right: "#ede4d3",
          left: "#50535b"
        }, 2.5, hlWalls)
          .sort((a, b) => b.depth - a.depth)
          .forEach(drawPolyFace);

        const brickCols = { top: "#a95b4a", front: "#874436", right: "#b86452", left: "#874436" };
        buildPrismFaces(-4.91, 1.40, 4.58, 0.27, 2.8, 0.44, 0, brickCols, 2.0, hlWalls)
          .sort((a, b) => b.depth - a.depth).forEach(drawPolyFace);
        buildPrismFaces(-4.91, 1.40, -4.58, 0.27, 2.8, 0.44, 0, brickCols, 2.0, hlWalls)
          .sort((a, b) => b.depth - a.depth).forEach(drawPolyFace);

        // 3 Windows on Left Wall
        [2.95, -0.15, -2.95].forEach(wz => {
          const xf = -4.795;
          drawWorldQuad([
            [xf, 1.12, wz - 0.64],
            [xf, 1.12, wz + 0.64],
            [xf, 2.34, wz + 0.64],
            [xf, 2.34, wz - 0.64]
          ], "#9b6435", INK, 2.2);

          drawWorldQuad([
            [xf + 0.01, 1.21, wz - 0.55],
            [xf + 0.01, 1.21, wz + 0.55],
            [xf + 0.01, 2.25, wz + 0.55],
            [xf + 0.01, 2.25, wz - 0.55]
          ], "#bfe3f2", INK, 1.5);
        });

        // Corkboard
        const cbX = -4.785;
        drawWorldQuad([
          [cbX, 1.18, 0.72],
          [cbX, 1.18, 2.08],
          [cbX, 2.20, 2.08],
          [cbX, 2.20, 0.72]
        ], "#b97d44", INK, 2.2);
        drawWorldQuad([
          [cbX + 0.01, 1.26, 0.80],
          [cbX + 0.01, 1.26, 2.00],
          [cbX + 0.01, 2.12, 2.00],
          [cbX + 0.01, 2.12, 0.80]
        ], "#d9a973", INK, 1.4);
      }

      if (showRightWall) {
        buildPrismFaces(0, 1.40, -4.92, 9.6, 2.8, 0.24, 0, {
          top: "#a95b4a",
          front: "#e5dac7",
          back: "#50535b",
          right: "#d8ceb8",
          left: "#d8ceb8"
        }, 2.5, hlWalls)
          .sort((a, b) => b.depth - a.depth)
          .forEach(drawPolyFace);

        // 2 Windows on Right Wall
        [-2.85, 3.15].forEach(wx => {
          const zf = -4.795;
          drawWorldQuad([
            [wx - 0.64, 1.12, zf],
            [wx + 0.64, 1.12, zf],
            [wx + 0.64, 2.34, zf],
            [wx - 0.64, 2.34, zf]
          ], "#9b6435", INK, 2.2);
          drawWorldQuad([
            [wx - 0.55, 1.21, zf + 0.01],
            [wx + 0.55, 1.21, zf + 0.01],
            [wx + 0.55, 2.25, zf + 0.01],
            [wx - 0.55, 2.25, zf + 0.01]
          ], "#bfe3f2", INK, 1.5);
        });

        // Brainstorm Whiteboard
        const zf = -4.785;
        drawWorldQuad([
          [-1.22, 1.10, zf],
          [2.12, 1.10, zf],
          [2.12, 2.34, zf],
          [-1.22, 2.34, zf]
        ], "#7c8798", INK, 2.4);
        drawWorldQuad([
          [-1.12, 1.18, zf + 0.01],
          [2.02, 1.18, zf + 0.01],
          [2.02, 2.26, zf + 0.01],
          [-1.12, 2.26, zf + 0.01]
        ], "#f8fafc", INK, 1.5);
      }

      // AR Floor Projection Pad in south-east aisle
      const padPulse = 0.72 + 0.28 * Math.sin(nowSec * 3.2);
      drawWorldQuad([
        [1.10, 0.01, 2.35],
        [2.05, 0.01, 2.35],
        [2.05, 0.01, 3.05],
        [1.10, 0.01, 3.05]
      ], `rgba(71, 230, 232, ${0.26 * padPulse})`, "#237b84", 1.8);
    };

    // Render Interior Furniture & 8 Desks
    const renderInterior = (nowSec) => {
      const allFaces = [];
      const overlays = [];
      sRef.current.hitZones = [];
      sRef.current.calloutAnchors = [];

      const registerHit = (id, label, wx, wy, wz, rPx) => {
        const p = project3D(wx, wy, wz);
        sRef.current.hitZones.push({ id, sx: p.sx, sy: p.sy, r: rPx * sRef.current.zoom });
        sRef.current.calloutAnchors.push({ id, label, sx: p.sx, sy: p.sy });
      };

      const addPrism = (cx, cy, cz, sx, sy, sz, rotY, colors, lw = 2.0, hl = false, tier = 0) => {
        const faces = buildPrismFaces(cx, cy, cz, sx, sy, sz, rotY, colors, lw, hl, -tier * 0.025);
        for (const f of faces) allFaces.push(f);
      };

      // 1. Central Hologram Table
      const hlHolo = sRef.current.selectedId === "holo";
      registerHit("holo", "HOLO DESK", 0, 1.05, 0, 62);

      addPrism(0, 0.07, 0, 2.10, 0.14, 1.12, 0, {
        top: "#4a5362", front: "#363d49", back: "#363d49", right: "#2b313b", left: "#2b313b"
      }, 2.1, hlHolo, 0);

      addPrism(0, 0.43, 0, 2.34, 0.58, 1.28, 0, {
        top: "#687384", front: "#586273", back: "#505a6a", right: "#485160", left: "#485160"
      }, 2.3, hlHolo, 1);

      addPrism(0, 0.79, 0, 2.66, 0.14, 1.52, 0, {
        top: "#8692a4", front: "#687384", back: "#606b7c", right: "#555f6e", left: "#555f6e"
      }, 2.4, hlHolo, 2);

      addPrism(0, 0.88, 0, 1.72, 0.04, 0.98, 0, {
        top: sRef.current.holoPower ? "#63f0f2" : "#354954",
        front: "#237b84", back: "#237b84", right: "#1b6269", left: "#1b6269"
      }, 1.8, hlHolo, 3);

      [-1.08, 1.08].forEach(tx => {
        addPrism(tx, 0.88, 0, 0.28, 0.04, 0.74, 0, {
          top: sRef.current.holoPower ? "#47e6e8" : "#364a54",
          front: "#237b84", back: "#237b84", right: "#1b6269", left: "#1b6269"
        }, 1.6, hlHolo, 3);
      });

      // World map on table deck
      overlays.push({
        depth: project3D(0, 0.91, 0).depth - 0.12,
        draw: () => {
          if (!sRef.current.holoPower) return;
          drawWorldQuad([
            [-0.64, 0.905, -0.26],
            [-0.14, 0.905, -0.30],
            [-0.10, 0.905,  0.18],
            [-0.56, 0.905,  0.22]
          ], "rgba(215, 255, 254, 0.72)", "#237b84", 1.1);
          drawWorldQuad([
            [0.14, 0.905, -0.28],
            [0.68, 0.905, -0.16],
            [0.60, 0.905,  0.26],
            [0.18, 0.905,  0.20]
          ], "rgba(215, 255, 254, 0.72)", "#237b84", 1.1);
        }
      });

      // 2. The 8 Empty Workstations
      const desks = [
        { id: "ws1", code: "DESK 01", x: -3.20, z: -2.95, rot: 0,              wood: "#c98b52" },
        { id: "ws2", code: "DESK 02", x:  0.00, z: -3.25, rot: 0,              wood: "#c98b52" },
        { id: "ws3", code: "DESK 03", x:  3.15, z: -2.95, rot: 0,              wood: "#c98b52" },
        { id: "ws4", code: "DESK 04", x: -3.35, z:  0.00, rot:  Math.PI * 0.5, wood: "#c98b52" },
        { id: "ws5", code: "DESK 05", x:  3.10, z: -0.20, rot: -Math.PI * 0.5, wood: "#74929e" },
        { id: "ws6", code: "DESK 06", x: -3.20, z:  2.95, rot:  Math.PI,       wood: "#c98b52" },
        { id: "ws7", code: "DESK 07", x:  0.00, z:  3.25, rot:  Math.PI,       wood: "#c98b52" },
        { id: "ws8", code: "DESK 08", x:  3.15, z:  2.95, rot:  Math.PI,       wood: "#74929e" }
      ];

      desks.forEach((d, idx) => {
        const hl = sRef.current.selectedId === d.id;
        const ag = agents[idx] || AGENT_DEFS[idx];
        const isWorking = phase === 'AGENT_WORK' && activeIdx === idx;
        const isDone = ag.done || ag.score > 0;

        registerHit(d.id, d.code, d.x, 1.35, d.z - 0.25, 36);

        const cosR = Math.cos(d.rot);
        const sinR = Math.sin(d.rot);
        const toWorld = (lx, ly, lz) => ({
          x: d.x + lx * cosR + lz * sinR,
          y: ly,
          z: d.z - lx * sinR + lz * cosR
        });

        // Pedestal
        const ped = toWorld(0.44, 0.34, 0);
        addPrism(ped.x, ped.y, ped.z, 0.44, 0.68, 0.74, d.rot, {
          top: "#9b6435", front: "#8a562b", back: "#7c4c24", right: "#734621", left: "#734621"
        }, 1.9, hl, 1);

        // Legs
        const legF = toWorld(-0.56, 0.34, 0.28);
        const legB = toWorld(-0.56, 0.34, -0.28);
        [legF, legB].forEach(lg => {
          addPrism(lg.x, lg.y, lg.z, 0.10, 0.68, 0.10, d.rot, {
            top: "#6b7280", front: "#4b5563", back: "#374151", right: "#374151", left: "#4b5563"
          }, 1.6, hl, 1);
        });

        // Tabletop slab
        const topCol = isWorking ? "#237b84" : isDone ? "#3b7a57" : d.wood;
        addPrism(d.x, 0.72, d.z, 1.44, 0.10, 0.84, d.rot, {
          top: topCol, front: "#a66e3c", back: "#966132", right: "#8f5c30", left: "#9b6435"
        }, 2.1, hl || isWorking, 2);

        // Monitor stand & housing
        const stand = toWorld(-0.08, 0.81, -0.16);
        addPrism(stand.x, stand.y, stand.z, 0.22, 0.08, 0.20, d.rot, {
          top: "#9ca3af", front: "#6b7280", back: "#4b5563", right: "#4b5563", left: "#6b7280"
        }, 1.6, hl, 3);

        const mon = toWorld(-0.08, 1.03, -0.16);
        addPrism(mon.x, mon.y, mon.z, 0.60, 0.38, 0.34, d.rot, {
          top: "#e6dec8", front: "#cfc6b0", back: "#b8ae96", right: "#afa58e", left: "#c4bba4"
        }, 2.0, hl, 4);

        // CRT Screen Glow
        overlays.push({
          depth: project3D(mon.x, mon.y, mon.z).depth - 0.16,
          draw: () => {
            const p1 = toWorld(-0.32, 0.89, 0.015);
            const p2 = toWorld( 0.16, 0.89, 0.015);
            const p3 = toWorld( 0.16, 1.17, 0.015);
            const p4 = toWorld(-0.32, 1.17, 0.015);

            let scrFill = "#2b343b";
            if (sRef.current.screensOn) {
              const pulse = isWorking
                ? (0.8 + 0.2 * Math.sin(nowSec * 10))
                : (0.86 + 0.14 * Math.sin(nowSec * 5.0 + idx * 1.4));
              scrFill = isWorking
                ? `rgba(71, 230, 232, ${pulse})`
                : isDone
                ? `rgba(74, 222, 128, ${pulse})`
                : (idx % 2 === 0 ? `rgba(125, 249, 255, ${pulse})` : `rgba(167, 243, 208, ${pulse})`);
            }

            drawWorldQuad(
              [[p1.x, p1.y, p1.z], [p2.x, p2.y, p2.z], [p3.x, p3.y, p3.z], [p4.x, p4.y, p4.z]],
              scrFill,
              INK,
              1.4
            );
          }
        });

        // Keyboard & Peripherals
        const kb = toWorld(-0.08, 0.79, 0.16);
        addPrism(kb.x, kb.y, kb.z, 0.46, 0.035, 0.16, d.rot, {
          top: "#e5e7eb", front: "#9ca3af", back: "#9ca3af", right: "#6b7280", left: "#6b7280"
        }, 1.4, hl, 3);

        const pad = toWorld(0.28, 0.78, 0.18);
        addPrism(pad.x, pad.y, pad.z, 0.18, 0.015, 0.20, d.rot, {
          top: "#237b84", front: "#18585e", back: "#18585e", right: "#18585e", left: "#18585e"
        }, 1.1, hl, 3);

        const ms = toWorld(0.28, 0.80, 0.18);
        addPrism(ms.x, ms.y, ms.z, 0.09, 0.03, 0.12, d.rot, {
          top: "#f9fafb", front: "#9ca3af", back: "#9ca3af", right: "#6b7280", left: "#6b7280"
        }, 1.2, hl, 4);

        // Empty Swivel Chair
        const chBase = toWorld(-0.06, 0.06, 0.62);
        const chStem = toWorld(-0.06, 0.24, 0.62);
        const chSeat = toWorld(-0.06, 0.42, 0.62);
        const chBack = toWorld(-0.06, 0.70, 0.80);
        addPrism(chBase.x, chBase.y, chBase.z, 0.36, 0.08, 0.36, d.rot, {
          top: "#374151", front: "#1f2937", back: "#1f2937", right: "#111827", left: "#111827"
        }, 1.5, hl, 0);
        addPrism(chStem.x, chStem.y, chStem.z, 0.10, 0.28, 0.10, d.rot, {
          top: "#374151", front: "#1f2937", back: "#1f2937", right: "#111827", left: "#111827"
        }, 1.4, hl, 1);
        addPrism(chSeat.x, chSeat.y, chSeat.z, 0.46, 0.10, 0.44, d.rot, {
          top: "#4b5563", front: "#374151", back: "#374151", right: "#1f2937", left: "#1f2937"
        }, 1.8, hl, 2);
        addPrism(chBack.x, chBack.y, chBack.z, 0.42, 0.46, 0.10, d.rot, {
          top: "#4b5563", front: "#374151", back: "#374151", right: "#1f2937", left: "#1f2937"
        }, 1.8, hl, 3);
      });

      // 3. Printer & Server Rack
      const hlRack = sRef.current.selectedId === "rack";
      registerHit("rack", "PRINTER & SERVER", 3.65, 1.25, 1.35, 50);

      addPrism(2.55, 0.30, 1.35, 0.50, 0.56, 0.44, 0, {
        top: "#e5dec9", front: "#c4bba6", back: "#c4bba6", right: "#a89f8b", left: "#a89f8b"
      }, 1.8, hlRack, 1);

      addPrism(3.35, 0.42, 1.25, 0.72, 0.84, 0.68, 0, {
        top: "#8da4b5", front: "#6e8596", back: "#6e8596", right: "#586d7d", left: "#586d7d"
      }, 2.0, hlRack, 1);
      addPrism(3.35, 0.96, 1.25, 0.62, 0.24, 0.54, 0, {
        top: "#e2e8f0", front: "#cbd5e1", back: "#cbd5e1", right: "#94a3b8", left: "#94a3b8"
      }, 1.9, hlRack, 2);

      // 42U Server Rack
      addPrism(4.15, 0.92, 1.65, 0.68, 1.84, 0.74, 0, {
        top: "#4b5563", front: "#374151", back: "#374151", right: "#1f2937", left: "#1f2937"
      }, 2.2, hlRack, 1);

      overlays.push({
        depth: project3D(3.80, 1.2, 1.65).depth - 0.14,
        draw: () => {
          ["#47e6e8", "#4ade80", "#47e6e8", "#4ade80"].forEach((col, i) => {
            const ly = 1.48 - i * 0.26;
            const on = Math.sin(nowSec * (4.2 + i * 1.4) + i) > -0.25;
            drawWorldQuad([
              [3.805, ly, 1.40],
              [3.805, ly, 1.90],
              [3.805, ly + 0.08, 1.90],
              [3.805, ly + 0.08, 1.40]
            ], on ? col : "#1e293b", INK, 1.1);
          });
        }
      });

      // Potted plants & bins
      const addPlant = (px, pz) => {
        addPrism(px, 0.22, pz, 0.36, 0.44, 0.36, 0, {
          top: "#b97d44", front: "#a95b4a", back: "#a95b4a", right: "#874436", left: "#874436"
        }, 1.8, false, 1);
        addPrism(px, 0.62, pz, 0.48, 0.38, 0.48, 0.35, {
          top: "#5db360", front: "#469449", back: "#469449", right: "#357538", left: "#357538"
        }, 1.8, false, 2);
      };
      addPlant(-4.25, -1.45);
      addPlant(4.25, -4.15);

      // Helper math for smooth 3D interpolation
      const lerp = (a, b, t) => a + (b - a) * t;
      const easeInOut = (t) => {
        const ct = Math.max(0, Math.min(1, t));
        return ct < 0.5 ? 2 * ct * ct : -1 + (4 - 2 * ct) * ct;
      };

      // 3D Physical Investigation Dossier Folder
      const drawFileFolder = (sx, sy, sc, isHeld = false, angle = 0) => {
        ctx.save();
        ctx.translate(sx, sy);
        if (angle) ctx.rotate(angle);

        const fw = sc * 0.16;
        const fh = sc * 0.11;

        // Subtle drop shadow
        ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
        ctx.fillRect(-fw * 0.5 + 2, -fh * 0.5 + 2, fw, fh);

        // Manila Folder Back Card
        ctx.fillStyle = "#d97706";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(-fw * 0.5, -fh * 0.5, fw, fh, 2);
        ctx.fill();
        ctx.stroke();

        // Top Index Tab
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.roundRect(-fw * 0.5, -fh * 0.5 - 3, fw * 0.44, 4, [2, 2, 0, 0]);
        ctx.fill();
        ctx.stroke();

        // White Investigation Document Sheets
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(-fw * 0.44, -fh * 0.44, fw * 0.88, fh * 0.82);

        // Manila Front Flap
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath();
        ctx.moveTo(-fw * 0.5, -fh * 0.15);
        ctx.lineTo(fw * 0.5, -fh * 0.15);
        ctx.lineTo(fw * 0.5, fh * 0.5);
        ctx.lineTo(-fw * 0.5, fh * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Red "AMACTI TOP SECRET" Dossier Stamp
        ctx.fillStyle = "#ef4444";
        ctx.fillRect(-fw * 0.38, fh * 0.05, fw * 0.76, fh * 0.32);
        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${Math.max(6, Math.round(sc * 0.034))}px monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("AMACTI DOSSIER", 0, fh * 0.21);

        ctx.restore();
      };

      // 4. Render 3D Chibi Characters: 1 AMACTI Manager & 8 Specialist Agents (4 Male, 4 Female)
      const draw3DChibiCharacter = (char) => {
        const {
          x, y, z,
          isManager,
          gender,
          capColor,
          hairColor,
          codeName,
          isWorking,
          isDone,
          isWalking,
          hasFile,
          isHandingOver,
          isReceiving,
          mgrHandingOver,
          mgrReceiving,
          mgrHasFile,
          animTime = 0
        } = char;

        const base = project3D(x, y, z);
        const sc = base.scale;

        ctx.save();

        // Floor Drop Shadow
        ctx.fillStyle = "rgba(20, 24, 33, 0.32)";
        ctx.beginPath();
        ctx.ellipse(base.sx, base.sy, sc * 0.28, sc * 0.12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Walking / breathing cadence
        const walkPhase = animTime * 14;
        const legSwing = isWalking ? Math.sin(walkPhase) * sc * 0.08 : 0;
        const walkBob = isWalking ? Math.abs(Math.sin(walkPhase)) * sc * 0.025 : 0;
        const bounce = isWalking ? walkBob : Math.sin(animTime * 3.2 + (x * 2 + z * 3)) * 0.015;
        const typeMotion = isWorking ? Math.sin(animTime * 14) * 0.012 : 0;

        const headCenter = project3D(x, y + 0.90 + bounce, z);
        const hx = headCenter.sx;
        const hy = headCenter.sy;

        // Legs & Pants
        const pantsCol = isManager ? "#1e293b" : "#334155";
        const shoeCol = "#18181b";

        const leftLegBase = project3D(x - 0.07, y + 0.04, z);
        const rightLegBase = project3D(x + 0.07, y + 0.04, z);
        if (isWalking) {
          leftLegBase.sy += legSwing * 0.45;
          leftLegBase.sx -= legSwing * 0.70;
          rightLegBase.sy -= legSwing * 0.45;
          rightLegBase.sx += legSwing * 0.70;
        }

        const hipPt = project3D(x, y + 0.38 + bounce * 0.4, z);

        // Shoes
        [leftLegBase, rightLegBase].forEach(leg => {
          ctx.fillStyle = shoeCol;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(leg.sx, leg.sy, sc * 0.09, sc * 0.05, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });

        // Pants Legs
        ctx.fillStyle = pantsCol;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(leftLegBase.sx - sc * 0.06, leftLegBase.sy - sc * 0.02);
        ctx.lineTo(hipPt.sx - sc * 0.12, hipPt.sy);
        ctx.lineTo(hipPt.sx, hipPt.sy + sc * 0.04);
        ctx.lineTo(leftLegBase.sx + sc * 0.04, leftLegBase.sy - sc * 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(hipPt.sx, hipPt.sy + sc * 0.04);
        ctx.lineTo(hipPt.sx + sc * 0.12, hipPt.sy);
        ctx.lineTo(rightLegBase.sx + sc * 0.06, rightLegBase.sy - sc * 0.02);
        ctx.lineTo(rightLegBase.sx - sc * 0.04, rightLegBase.sy - sc * 0.02);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Belt & Buckle
        const beltY = hipPt.sy - sc * 0.02;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(hipPt.sx - sc * 0.14, beltY, sc * 0.28, sc * 0.04);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(hipPt.sx - sc * 0.14, beltY, sc * 0.28, sc * 0.04);
        ctx.fillStyle = isManager ? "#f59e0b" : "#cbd5e1";
        ctx.fillRect(hipPt.sx - sc * 0.03, beltY, sc * 0.06, sc * 0.04);

        // Torso & Upper Body
        const neckPt = project3D(x, y + 0.68 + bounce * 0.8, z);
        const shoulderL = { x: neckPt.sx - sc * 0.18, y: neckPt.sy + sc * 0.06 };
        const shoulderR = { x: neckPt.sx + sc * 0.18, y: neckPt.sy + sc * 0.06 };

        if (isManager) {
          // AMACTI Manager Navy Suit Jacket (Image 2)
          ctx.fillStyle = "#1e293b";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(shoulderL.x, shoulderL.y);
          ctx.lineTo(neckPt.sx, neckPt.sy);
          ctx.lineTo(shoulderR.x, shoulderR.y);
          ctx.lineTo(hipPt.sx + sc * 0.15, hipPt.sy - sc * 0.01);
          ctx.lineTo(hipPt.sx - sc * 0.15, hipPt.sy - sc * 0.01);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // White Dress Shirt Inset
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.moveTo(neckPt.sx - sc * 0.06, neckPt.sy);
          ctx.lineTo(neckPt.sx + sc * 0.06, neckPt.sy);
          ctx.lineTo(neckPt.sx, neckPt.sy + sc * 0.14);
          ctx.closePath();
          ctx.fill();

          // Dark Blue Tie
          ctx.fillStyle = "#0284c7";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.moveTo(neckPt.sx - sc * 0.02, neckPt.sy + sc * 0.02);
          ctx.lineTo(neckPt.sx + sc * 0.02, neckPt.sy + sc * 0.02);
          ctx.lineTo(neckPt.sx + sc * 0.025, neckPt.sy + sc * 0.20);
          ctx.lineTo(neckPt.sx, neckPt.sy + sc * 0.24);
          ctx.lineTo(neckPt.sx - sc * 0.025, neckPt.sy + sc * 0.20);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Gold Blazer Buttons
          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.arc(neckPt.sx + sc * 0.04, neckPt.sy + sc * 0.18, sc * 0.018, 0, Math.PI * 2);
          ctx.arc(neckPt.sx + sc * 0.04, neckPt.sy + sc * 0.24, sc * 0.018, 0, Math.PI * 2);
          ctx.fill();

          // Manager Arm Poses: Handing over to Agent 1, Receiving from Agent 8, or Hands on hips
          if (mgrHandingOver) {
            // Right arm extended forward holding the dossier towards Agent 1!
            const handR = { x: shoulderR.x + sc * 0.20, y: shoulderR.y + sc * 0.08 };
            const elbowL = { x: shoulderL.x - sc * 0.12, y: shoulderL.y + sc * 0.14 };
            const handL = { x: hipPt.sx - sc * 0.13, y: hipPt.sy - sc * 0.02 };

            ctx.strokeStyle = "#1e293b";
            ctx.lineWidth = sc * 0.09;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(elbowL.x, elbowL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.stroke();

            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(elbowL.x, elbowL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.stroke();

            ctx.fillStyle = "#fed7aa";
            ctx.beginPath();
            ctx.arc(handL.x, handL.y, sc * 0.045, 0, Math.PI * 2);
            ctx.arc(handR.x, handR.y, sc * 0.045, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            drawFileFolder(handR.x + sc * 0.06, handR.y, sc, true, 0.22);
          } else if (mgrReceiving) {
            // Both hands extended forward to receive dossier from Agent 8
            const handL = { x: shoulderL.x - sc * 0.16, y: shoulderL.y + sc * 0.08 };
            const handR = { x: shoulderR.x + sc * 0.16, y: shoulderR.y + sc * 0.08 };

            ctx.strokeStyle = "#1e293b";
            ctx.lineWidth = sc * 0.09;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.stroke();

            ctx.fillStyle = "#fed7aa";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(handL.x, handL.y, sc * 0.045, 0, Math.PI * 2);
            ctx.arc(handR.x, handR.y, sc * 0.045, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            // Hands firmly on hips (Image 2 signature commander posture)
            const elbowL = { x: shoulderL.x - sc * 0.13, y: shoulderL.y + sc * 0.13 };
            const elbowR = { x: shoulderR.x + sc * 0.13, y: shoulderR.y + sc * 0.13 };
            const handL = { x: hipPt.sx - sc * 0.13, y: hipPt.sy - sc * 0.02 };
            const handR = { x: hipPt.sx + sc * 0.13, y: hipPt.sy - sc * 0.02 };

            ctx.strokeStyle = "#1e293b";
            ctx.lineWidth = sc * 0.09;
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(elbowL.x, elbowL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(elbowR.x, elbowR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.stroke();

            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(elbowL.x, elbowL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(elbowR.x, elbowR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.stroke();

            ctx.fillStyle = "#fed7aa";
            ctx.beginPath();
            ctx.arc(handL.x, handL.y, sc * 0.045, 0, Math.PI * 2);
            ctx.arc(handR.x, handR.y, sc * 0.045, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

        } else {
          // Agent Teal / Cyan Polo Shirt (Image 1 & 3)
          const poloCol = "#0891b2";
          const poloDark = "#0e7490";
          ctx.fillStyle = poloCol;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(shoulderL.x, shoulderL.y);
          ctx.lineTo(neckPt.sx, neckPt.sy);
          ctx.lineTo(shoulderR.x, shoulderR.y);
          ctx.lineTo(hipPt.sx + sc * 0.14, hipPt.sy - sc * 0.01);
          ctx.lineTo(hipPt.sx - sc * 0.14, hipPt.sy - sc * 0.01);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Folded Collar
          ctx.fillStyle = poloDark;
          ctx.beginPath();
          ctx.moveTo(neckPt.sx - sc * 0.06, neckPt.sy);
          ctx.lineTo(neckPt.sx, neckPt.sy + sc * 0.07);
          ctx.lineTo(neckPt.sx - sc * 0.03, neckPt.sy + sc * 0.09);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(neckPt.sx + sc * 0.06, neckPt.sy);
          ctx.lineTo(neckPt.sx, neckPt.sy + sc * 0.07);
          ctx.lineTo(neckPt.sx + sc * 0.03, neckPt.sy + sc * 0.09);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // White Name Badge (#AMACTI)
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.0;
          ctx.fillRect(shoulderL.x + sc * 0.05, neckPt.sy + sc * 0.11, sc * 0.09, sc * 0.04);
          ctx.strokeRect(shoulderL.x + sc * 0.05, neckPt.sy + sc * 0.11, sc * 0.09, sc * 0.04);

          // Agent Arms & Handover / Typing / Walking Poses
          if (isHandingOver) {
            // Handing over dossier to next agent!
            const handR = { x: shoulderR.x + sc * 0.20, y: shoulderR.y + sc * 0.08 };
            const handL = { x: shoulderL.x - sc * 0.05, y: shoulderL.y + sc * 0.14 };

            ctx.strokeStyle = poloCol;
            ctx.lineWidth = sc * 0.08;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.stroke();

            ctx.fillStyle = "#fed7aa";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(handL.x, handL.y, sc * 0.04, 0, Math.PI * 2);
            ctx.arc(handR.x, handR.y, sc * 0.04, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            drawFileFolder(handR.x + sc * 0.06, handR.y, sc, true, 0.24);

          } else if (isReceiving) {
            // Arms reaching forward to receive dossier
            const handL = { x: shoulderL.x - sc * 0.14, y: shoulderL.y + sc * 0.08 };
            const handR = { x: shoulderR.x + sc * 0.14, y: shoulderR.y + sc * 0.08 };

            ctx.strokeStyle = poloCol;
            ctx.lineWidth = sc * 0.08;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.stroke();

            ctx.fillStyle = "#fed7aa";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(handL.x, handL.y, sc * 0.04, 0, Math.PI * 2);
            ctx.arc(handR.x, handR.y, sc * 0.04, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

          } else if (hasFile && isWalking) {
            // Walking while holding dossier under arm
            const handR = { x: shoulderR.x + sc * 0.08, y: neckPt.sy + sc * 0.15 };
            const handL = { x: shoulderL.x - sc * 0.08, y: shoulderL.y + sc * 0.14 };

            ctx.strokeStyle = poloCol;
            ctx.lineWidth = sc * 0.08;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.stroke();

            ctx.fillStyle = "#fed7aa";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(handL.x, handL.y, sc * 0.04, 0, Math.PI * 2);
            ctx.arc(handR.x, handR.y, sc * 0.04, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            drawFileFolder(handR.x + sc * 0.02, handR.y, sc, true, -0.15);

          } else if (isWorking) {
            // Typing at workstation keyboard with active bounce
            const handY = neckPt.sy + sc * 0.25 + typeMotion;
            ctx.strokeStyle = poloCol;
            ctx.lineWidth = sc * 0.08;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(neckPt.sx - sc * 0.12, handY);
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(neckPt.sx + sc * 0.12, handY);
            ctx.stroke();

            ctx.fillStyle = "#fed7aa";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(neckPt.sx - sc * 0.12, handY, sc * 0.04, 0, Math.PI * 2);
            ctx.arc(neckPt.sx + sc * 0.12, handY, sc * 0.04, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Sparkle pulse from typing
            ctx.fillStyle = "#38bdf8";
            ctx.beginPath();
            ctx.arc(neckPt.sx + (Math.sin(animTime * 20) * sc * 0.08), handY - sc * 0.03, 2, 0, Math.PI * 2);
            ctx.fill();

          } else if (gender === "female") {
            // Female Pose (Image 1): Hand on hip + other arm cheerful wave/up
            const elbowR = { x: shoulderR.x + sc * 0.11, y: shoulderR.y + sc * 0.12 };
            const handR = { x: hipPt.sx + sc * 0.12, y: hipPt.sy - sc * 0.02 };
            const handL = { x: shoulderL.x - sc * 0.08, y: shoulderL.y + sc * 0.12 };

            ctx.strokeStyle = poloCol;
            ctx.lineWidth = sc * 0.08;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(shoulderR.x, shoulderR.y);
            ctx.lineTo(elbowR.x, elbowR.y);
            ctx.lineTo(handR.x, handR.y);
            ctx.moveTo(shoulderL.x, shoulderL.y);
            ctx.lineTo(handL.x, handL.y);
            ctx.stroke();

            ctx.fillStyle = "#fed7aa";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(handR.x, handR.y, sc * 0.04, 0, Math.PI * 2);
            ctx.arc(handL.x, handL.y, sc * 0.04, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

          } else {
            // Male Pose (Image 3): Cheering arms raised in excitement if done, else energetic stance
            if (isDone) {
              const handL = { x: shoulderL.x - sc * 0.09, y: shoulderL.y - sc * 0.14 };
              const handR = { x: shoulderR.x + sc * 0.09, y: shoulderR.y - sc * 0.14 };

              ctx.strokeStyle = poloCol;
              ctx.lineWidth = sc * 0.08;
              ctx.lineCap = "round";
              ctx.beginPath();
              ctx.moveTo(shoulderL.x, shoulderL.y);
              ctx.lineTo(handL.x, handL.y);
              ctx.moveTo(shoulderR.x, shoulderR.y);
              ctx.lineTo(handR.x, handR.y);
              ctx.stroke();

              ctx.fillStyle = "#fed7aa";
              ctx.strokeStyle = INK;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(handL.x, handL.y, sc * 0.045, 0, Math.PI * 2);
              ctx.arc(handR.x, handR.y, sc * 0.045, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            } else {
              const elbowL = { x: shoulderL.x - sc * 0.08, y: shoulderL.y + sc * 0.14 };
              const elbowR = { x: shoulderR.x + sc * 0.08, y: shoulderR.y + sc * 0.14 };
              const handL = { x: shoulderL.x - sc * 0.03, y: shoulderL.y + sc * 0.24 };
              const handR = { x: shoulderR.x + sc * 0.03, y: shoulderR.y + sc * 0.24 };

              ctx.strokeStyle = poloCol;
              ctx.lineWidth = sc * 0.08;
              ctx.lineCap = "round";
              ctx.beginPath();
              ctx.moveTo(shoulderL.x, shoulderL.y);
              ctx.lineTo(elbowL.x, elbowL.y);
              ctx.lineTo(handL.x, handL.y);
              ctx.moveTo(shoulderR.x, shoulderR.y);
              ctx.lineTo(elbowR.x, elbowR.y);
              ctx.lineTo(handR.x, handR.y);
              ctx.stroke();

              ctx.fillStyle = "#fed7aa";
              ctx.strokeStyle = INK;
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.arc(handL.x, handL.y, sc * 0.04, 0, Math.PI * 2);
              ctx.arc(handR.x, handR.y, sc * 0.04, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          }
        }

        // Head & Face
        const headR = sc * 0.21;
        const faceY = hy - sc * 0.06;

        // Female Ponytail behind head (Image 1)
        if (gender === "female") {
          ctx.fillStyle = hairColor || "#f472b6";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(hx + headR * 0.90, faceY - headR * 0.45, headR * 0.50, headR * 0.75, Math.PI * 0.28, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Ponytail Dark Hair Tie
          ctx.fillStyle = "#334155";
          ctx.beginPath();
          ctx.ellipse(hx + headR * 0.55, faceY - headR * 0.24, headR * 0.14, headR * 0.18, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Face Base Circle
        ctx.fillStyle = "#fed7aa";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.arc(hx, faceY, headR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Hair Bangs & Sideburns (Drawn above eyebrows, not covering eyes)
        ctx.fillStyle = hairColor || "#3e2723";
        ctx.beginPath();
        ctx.arc(hx, faceY, headR, Math.PI * 0.88, Math.PI * 2.12);
        ctx.fill();

        // Sideburns
        ctx.beginPath();
        ctx.moveTo(hx - headR * 0.96, faceY - headR * 0.10);
        ctx.lineTo(hx - headR * 0.90, faceY + headR * 0.25);
        ctx.lineTo(hx - headR * 0.65, faceY);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(hx + headR * 0.96, faceY - headR * 0.10);
        ctx.lineTo(hx + headR * 0.90, faceY + headR * 0.25);
        ctx.lineTo(hx + headR * 0.65, faceY);
        ctx.closePath();
        ctx.fill();

        // Forehead Bangs peeking out neatly
        ctx.beginPath();
        if (gender === "female") {
          // Swept side fringe (Image 1)
          ctx.moveTo(hx - headR * 0.80, faceY - headR * 0.30);
          ctx.quadraticCurveTo(hx - headR * 0.20, faceY - headR * 0.05, hx + headR * 0.70, faceY - headR * 0.35);
          ctx.lineTo(hx + headR * 0.70, faceY - headR * 0.40);
          ctx.lineTo(hx - headR * 0.80, faceY - headR * 0.40);
        } else if (isManager) {
          // Manager neat side fringe (Image 2)
          ctx.moveTo(hx - headR * 0.75, faceY - headR * 0.35);
          ctx.lineTo(hx - headR * 0.15, faceY - headR * 0.12);
          ctx.lineTo(hx + headR * 0.10, faceY - headR * 0.28);
          ctx.lineTo(hx + headR * 0.55, faceY - headR * 0.14);
          ctx.lineTo(hx + headR * 0.75, faceY - headR * 0.35);
        } else {
          // Male anime fringe (Image 3)
          ctx.moveTo(hx - headR * 0.75, faceY - headR * 0.35);
          ctx.lineTo(hx - headR * 0.35, faceY - headR * 0.10);
          ctx.lineTo(hx - headR * 0.15, faceY - headR * 0.25);
          ctx.lineTo(hx + headR * 0.25, faceY - headR * 0.10);
          ctx.lineTo(hx + headR * 0.75, faceY - headR * 0.35);
        }
        ctx.closePath();
        ctx.fill();

        // Eyebrows (Clearly visible below bangs)
        ctx.strokeStyle = hairColor || "#3e2723";
        ctx.lineWidth = 1.6;
        const eyeL = hx - headR * 0.36;
        const eyeR = hx + headR * 0.36;
        const browY = faceY - headR * 0.06;

        ctx.beginPath();
        ctx.moveTo(eyeL - headR * 0.15, browY - headR * 0.04);
        ctx.quadraticCurveTo(eyeL, browY - headR * 0.12, eyeL + headR * 0.16, browY);
        ctx.moveTo(eyeR - headR * 0.16, browY);
        ctx.quadraticCurveTo(eyeR, browY - headR * 0.12, eyeR + headR * 0.15, browY - headR * 0.04);
        ctx.stroke();

        // Anime Expressive Eyes (Centered and bright)
        const eyeY = faceY + headR * 0.16;
        const eyeRadiusX = headR * 0.12;
        const eyeRadiusY = headR * 0.17;

        [eyeL, eyeR].forEach((ex) => {
          // Dark Base
          ctx.fillStyle = "#0f172a";
          ctx.beginPath();
          ctx.ellipse(ex, eyeY, eyeRadiusX, eyeRadiusY, 0, 0, Math.PI * 2);
          ctx.fill();

          // Iris Tint
          ctx.fillStyle = gender === "female" ? "#06b6d4" : isManager ? "#38bdf8" : "#0d9488";
          ctx.beginPath();
          ctx.arc(ex, eyeY + eyeRadiusY * 0.25, eyeRadiusX * 0.82, 0, Math.PI);
          ctx.fill();

          // Sparkle Highlights
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(ex + eyeRadiusX * 0.35, eyeY - eyeRadiusY * 0.35, eyeRadiusX * 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(ex - eyeRadiusX * 0.25, eyeY + eyeRadiusY * 0.25, eyeRadiusX * 0.22, 0, Math.PI * 2);
          ctx.fill();

          // Female Eyelashes
          if (gender === "female") {
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(ex - eyeRadiusX * 0.8, eyeY - eyeRadiusY * 0.85);
            ctx.lineTo(ex + eyeRadiusX * 1.15, eyeY - eyeRadiusY * 0.95);
            ctx.stroke();
          }
        });

        // Cute Rosy Blush Marks
        ctx.fillStyle = "rgba(244, 114, 182, 0.55)";
        ctx.beginPath();
        ctx.ellipse(eyeL - headR * 0.10, eyeY + headR * 0.22, headR * 0.16, headR * 0.08, 0, 0, Math.PI * 2);
        ctx.ellipse(eyeR + headR * 0.10, eyeY + headR * 0.22, headR * 0.16, headR * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();

        // Mouth Expressions
        if (isManager) {
          // Confident smile (Image 2)
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(hx, eyeY + headR * 0.28, headR * 0.16, 0.2, Math.PI - 0.2);
          ctx.stroke();
        } else {
          // Cheerful open smile with tongue (Images 1 & 3)
          ctx.fillStyle = "#991b1b";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(hx, eyeY + headR * 0.28, headR * 0.17, 0.1, Math.PI - 0.1);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Tongue
          ctx.fillStyle = "#f472b6";
          ctx.beginPath();
          ctx.arc(hx, eyeY + headR * 0.37, headR * 0.10, 0, Math.PI);
          ctx.fill();
        }

        // Headgear (Positioned cleanly on top of head, never obscuring eyes!)
        if (isManager) {
          // Manager's Navy Peaked Pilot/Captain Cap with Gold Wings (Image 2)
          const capBaseY = faceY - headR * 0.38;

          // Visor Brim (Sleek dark glossy brim arching upwards, well above eyebrows)
          ctx.fillStyle = "#0f172a";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.ellipse(hx, capBaseY + headR * 0.06, headR * 1.15, headR * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Visor Gloss Sheen
          ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
          ctx.beginPath();
          ctx.ellipse(hx - headR * 0.25, capBaseY + headR * 0.04, headR * 0.50, headR * 0.08, -0.15, 0, Math.PI * 2);
          ctx.fill();

          // Peaked Navy Crown
          ctx.fillStyle = "#1e293b";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(hx - headR * 1.05, capBaseY);
          ctx.quadraticCurveTo(hx - headR * 1.35, capBaseY - headR * 0.70, hx, capBaseY - headR * 0.88);
          ctx.quadraticCurveTo(hx + headR * 1.35, capBaseY - headR * 0.70, hx + headR * 1.05, capBaseY);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Gold Visor Trim Band
          ctx.fillStyle = "#fbbf24";
          ctx.strokeStyle = "#d97706";
          ctx.lineWidth = 1.4;
          ctx.fillRect(hx - headR * 0.95, capBaseY - headR * 0.08, headR * 1.90, headR * 0.10);
          ctx.strokeRect(hx - headR * 0.95, capBaseY - headR * 0.08, headR * 1.90, headR * 0.10);

          // Golden Winged Emblem (Wings + Central Circle from Image 2)
          const badgeY = capBaseY - headR * 0.42;
          ctx.fillStyle = "#f59e0b";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.4;
          // Left Wing
          ctx.beginPath();
          ctx.moveTo(hx, badgeY);
          ctx.lineTo(hx - headR * 0.42, badgeY - headR * 0.15);
          ctx.lineTo(hx - headR * 0.18, badgeY + headR * 0.10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Right Wing
          ctx.beginPath();
          ctx.moveTo(hx, badgeY);
          ctx.lineTo(hx + headR * 0.42, badgeY - headR * 0.15);
          ctx.lineTo(hx + headR * 0.18, badgeY + headR * 0.10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Center Gold Circle
          ctx.fillStyle = "#fbbf24";
          ctx.beginPath();
          ctx.arc(hx, badgeY, headR * 0.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

        } else {
          // Agent Baseball Cap in custom assigned color (Images 1 & 3)
          const capBaseY = faceY - headR * 0.34;
          const color = capColor || "#ef4444";

          // Curved Visor Brim
          ctx.fillStyle = color;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.ellipse(hx, capBaseY + headR * 0.04, headR * 1.12, headR * 0.20, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Subtle Visor Under-shadow
          ctx.fillStyle = "rgba(0,0,0,0.18)";
          ctx.beginPath();
          ctx.ellipse(hx, capBaseY + headR * 0.06, headR * 0.90, headR * 0.12, 0, 0, Math.PI);
          ctx.fill();

          // Rounded Cap Dome
          ctx.fillStyle = color;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.arc(hx, capBaseY - headR * 0.05, headR * 0.90, Math.PI * 0.92, Math.PI * 2.08);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Center Seam
          ctx.strokeStyle = "rgba(0, 0, 0, 0.25)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(hx, capBaseY - headR * 0.95);
          ctx.lineTo(hx, capBaseY + headR * 0.04);
          ctx.stroke();

          // Top Squatchee Button
          ctx.fillStyle = "#ffffff";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(hx, capBaseY - headR * 0.94, sc * 0.022, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Female Cyber Headset with Microphone (Image 1)
          if (gender === "female") {
            ctx.strokeStyle = "#1e293b";
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(hx, faceY - headR * 0.18, headR * 1.06, Math.PI * 0.98, Math.PI * 1.85);
            ctx.stroke();

            const earX = hx + headR * 0.95;
            const earY = faceY + headR * 0.08;
            ctx.fillStyle = "#334155";
            ctx.strokeStyle = INK;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.ellipse(earX, earY, sc * 0.065, sc * 0.095, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Microphone Boom Arm curving to mouth
            ctx.strokeStyle = "#0f172a";
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(earX, earY + sc * 0.03);
            ctx.quadraticCurveTo(hx + headR * 0.60, eyeY + headR * 0.35, hx + headR * 0.15, eyeY + headR * 0.32);
            ctx.stroke();

            // Microphone Tip
            ctx.fillStyle = "#0f172a";
            ctx.beginPath();
            ctx.arc(hx + headR * 0.15, eyeY + headR * 0.32, sc * 0.028, 0, Math.PI * 2);
            ctx.fill();

            // Subtle Status LED on mic tip
            ctx.fillStyle = "#38bdf8";
            ctx.beginPath();
            ctx.arc(hx + headR * 0.13, eyeY + headR * 0.32, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Overhead Name Badge Pill
        const badgeY = faceY - headR * 1.48;
        const labelText = isManager ? "👑 AMACTI Manager" : codeName;
        ctx.font = '900 9px "Inter", monospace, sans-serif';
        const tw = ctx.measureText(labelText).width;
        const bw = tw + 10;
        const bh = 15;

        ctx.fillStyle = isManager ? "#1e293b" : isWorking ? "#0891b2" : isDone ? "#059669" : "rgba(255, 255, 255, 0.92)";
        ctx.strokeStyle = isManager ? "#fbbf24" : INK;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(hx - bw * 0.5, badgeY - bh * 0.5, bw, bh, 4);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isManager ? "#fbbf24" : (isWorking || isDone) ? "#ffffff" : INK;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(labelText, hx, badgeY + 0.5);

        // Animated Question Mark "?" above head when active/working (Image 1)
        if (isWorking) {
          const qmY = badgeY - 14 + Math.sin(animTime * 6) * 3;
          ctx.font = '900 16px "Inter", sans-serif';
          ctx.fillStyle = "#c084fc";
          ctx.strokeStyle = INK;
          ctx.lineWidth = 2.5;
          ctx.strokeText("?", hx, qmY);
          ctx.fillText("?", hx, qmY);
        }

        ctx.restore();
      };

      // ── Physical Coordinates for Simulation Walk Relay ──
      const WS_DESKS = [
        { x: -3.20, z: -2.35 }, // WS-1: Desk 01
        { x:  0.00, z: -2.65 }, // WS-2: Desk 02
        { x:  3.15, z: -2.35 }, // WS-3: Desk 03
        { x: -2.75, z:  0.00 }, // WS-4: Desk 04
        { x:  2.50, z: -0.20 }, // WS-5: Desk 05
        { x: -3.20, z:  3.55 }, // WS-6: Desk 06
        { x:  0.00, z:  3.85 }, // WS-7: Desk 07
        { x:  3.15, z:  3.55 }  // WS-8: Desk 08
      ];

      // Gathering assembly spots circling around central hologram desk
      const GATHER_POS = [
        { x: -1.35, z: -0.90 }, // WS-1 (in front of manager across table)
        { x: -0.50, z: -1.10 }, // WS-2
        { x:  0.50, z: -1.10 }, // WS-3
        { x:  1.35, z: -0.90 }, // WS-4
        { x:  1.60, z:  0.20 }, // WS-5
        { x: -1.60, z:  0.20 }, // WS-6
        { x: -1.05, z:  0.90 }, // WS-7
        { x:  1.05, z:  0.90 }  // WS-8
      ];

      // Visitor standing spots next to desks during handover
      const HANDOFF_SPOTS = [
        { x: -2.55, z: -2.35 }, // at Desk 01
        { x: -0.65, z: -2.65 }, // at Desk 02
        { x:  2.55, z: -2.35 }, // at Desk 03
        { x: -2.75, z:  0.65 }, // at Desk 04
        { x:  2.50, z:  0.45 }, // at Desk 05
        { x: -2.55, z:  3.55 }, // at Desk 06
        { x: -0.65, z:  3.85 }, // at Desk 07
        { x:  2.55, z:  3.55 }  // at Desk 08
      ];

      const curPhase = sRef.current.phase || phase;
      const curProg = sRef.current.progress !== undefined ? sRef.current.progress : progress;
      const curActiveIdx = sRef.current.activeIdx !== undefined ? sRef.current.activeIdx : activeIdx;

      // Compute dynamic character positions and relay states
      const characterDefs = [
        // 1 AMACTI Manager at Central Hologram Desk
        {
          id: "mgr",
          name: "AMACTI Manager",
          codeName: "AMACTI",
          isManager: true,
          gender: "male",
          capColor: "#1e293b",
          x: 0.00,
          y: 0.00,
          z: 1.15,
          isWorking: curPhase === 'DASHBOARD_READY',
          isDone: curPhase === 'DASHBOARD_READY',
          mgrHandingOver: curPhase === 'CALL_MEETING' && curProg >= 0.70,
          mgrReceiving: curPhase === 'RETURN_TO_MANAGER' && curProg >= 0.70,
          mgrHasFile: (curPhase === 'FLY_TO_DESK') || (curPhase === 'CALL_MEETING' && curProg < 0.85) || (curPhase === 'RETURN_TO_MANAGER' && curProg >= 0.85)
        }
      ];

      // Static agent metadata
      const AGENT_METAS = [
        { id: "ws1", name: "Domain Inspector", codeName: "RECON",  gender: "male",   capColor: "#2563eb", hairColor: "#3e2723" },
        { id: "ws2", name: "Network Scanner",  codeName: "SCAN",   gender: "female", capColor: "#ec4899", hairColor: "#f472b6" },
        { id: "ws3", name: "SSL Verifier",     codeName: "CERTZ",  gender: "male",   capColor: "#f59e0b", hairColor: "#271c19" },
        { id: "ws4", name: "Phishing Detector",codeName: "LURE",   gender: "female", capColor: "#8b5cf6", hairColor: "#a78bfa" },
        { id: "ws5", name: "Malware Analyzer", codeName: "VENOM",  gender: "male",   capColor: "#10b981", hairColor: "#3e2723" },
        { id: "ws6", name: "Reputation Checker",codeName: "TRUST",  gender: "female", capColor: "#ef4444", hairColor: "#fb7185" },
        { id: "ws7", name: "Redirect Tracer",  codeName: "TRACE",  gender: "male",   capColor: "#f97316", hairColor: "#271c19" },
        { id: "ws8", name: "Report Compiler",  codeName: "SCRIBE", gender: "female", capColor: "#06b6d4", hairColor: "#38bdf8" }
      ];

      // Calculate dynamic positions & animation states for all 8 agents
      AGENT_METAS.forEach((meta, i) => {
        let cx = WS_DESKS[i].x;
        let cz = WS_DESKS[i].z;
        let isWalking = false;
        let hasFile = false;
        let isHandingOver = false;
        let isReceiving = false;
        let isWorking = false;
        let isDone = Boolean(agents[i]?.done || agents[i]?.score > 0);

        if (curPhase === 'IDLE') {
          cx = WS_DESKS[i].x;
          cz = WS_DESKS[i].z;
        } else if (curPhase === 'FLY_TO_DESK') {
          // Project arrives at middle desk; agents start moving to assemble
          const t = Math.min(1, curProg * 0.45);
          cx = lerp(WS_DESKS[i].x, GATHER_POS[i].x, easeInOut(t));
          cz = lerp(WS_DESKS[i].z, GATHER_POS[i].z, easeInOut(t));
          isWalking = t > 0.05;
        } else if (curPhase === 'CALL_MEETING') {
          // All 8 agents gather around central table, manager hands over to Agent 1
          if (curProg < 0.70) {
            const t = curProg / 0.70;
            cx = lerp(WS_DESKS[i].x, GATHER_POS[i].x, easeInOut(t));
            cz = lerp(WS_DESKS[i].z, GATHER_POS[i].z, easeInOut(t));
            isWalking = true;
          } else {
            cx = GATHER_POS[i].x;
            cz = GATHER_POS[i].z;
            isWalking = false;
            if (i === 0 && curProg >= 0.70) {
              isReceiving = true;
              if (curProg >= 0.85) hasFile = true;
            }
          }
        } else if (curPhase === 'AGENT_WORK') {
          if (curActiveIdx === 0) {
            // Agent 1 walks with file to Desk 01; others return to their desks
            if (curProg < 0.35) {
              const t = curProg / 0.35;
              cx = lerp(GATHER_POS[i].x, WS_DESKS[i].x, easeInOut(t));
              cz = lerp(GATHER_POS[i].z, WS_DESKS[i].z, easeInOut(t));
              isWalking = true;
              if (i === 0) hasFile = true;
            } else {
              cx = WS_DESKS[i].x;
              cz = WS_DESKS[i].z;
              isWalking = false;
              if (i === 0) {
                isWorking = true;
                hasFile = false; // file rests on desk!
              }
            }
          } else {
            cx = WS_DESKS[i].x;
            cz = WS_DESKS[i].z;
            isWalking = false;
            if (i === curActiveIdx) {
              isWorking = true;
              hasFile = false; // file rests on desk!
            }
          }
        } else if (curPhase === 'PASS_TO_RIGHT') {
          const senderIdx = curActiveIdx;
          const receiverIdx = curActiveIdx + 1;
          if (i === senderIdx) {
            // Current agent leaves workplace, walks to next agent's desk holding file
            const targetSpot = HANDOFF_SPOTS[receiverIdx];
            const t = easeInOut(curProg);
            cx = lerp(WS_DESKS[senderIdx].x, targetSpot.x, t);
            cz = lerp(WS_DESKS[senderIdx].z, targetSpot.z, t);
            isWalking = true;
            hasFile = true;
            if (curProg >= 0.75) isHandingOver = true;
          } else if (i === receiverIdx) {
            cx = WS_DESKS[receiverIdx].x;
            cz = WS_DESKS[receiverIdx].z;
            if (curProg >= 0.75) isReceiving = true;
          } else {
            cx = WS_DESKS[i].x;
            cz = WS_DESKS[i].z;
          }
        } else if (curPhase === 'RETURN_TO_DESK') {
          // First agent walks back to his own desk ("come back to his place")
          // Second agent sits down with file and starts working!
          const returningIdx = curActiveIdx;
          const nextWorkerIdx = curActiveIdx + 1;
          if (i === returningIdx) {
            const fromSpot = HANDOFF_SPOTS[nextWorkerIdx];
            const t = easeInOut(curProg);
            cx = lerp(fromSpot.x, WS_DESKS[returningIdx].x, t);
            cz = lerp(fromSpot.z, WS_DESKS[returningIdx].z, t);
            isWalking = true;
            hasFile = false;
          } else if (i === nextWorkerIdx) {
            cx = WS_DESKS[nextWorkerIdx].x;
            cz = WS_DESKS[nextWorkerIdx].z;
            isWorking = true; // starts working!
            hasFile = false;
          } else {
            cx = WS_DESKS[i].x;
            cz = WS_DESKS[i].z;
          }
        } else if (curPhase === 'RETURN_TO_MANAGER') {
          // Final agent (WS-8 SCRIBE) walks to middle desk and hands over to AMACTI Manager
          if (i === 7) {
            const t = easeInOut(curProg);
            cx = lerp(WS_DESKS[7].x, 0.45, t);
            cz = lerp(WS_DESKS[7].z, 1.15, t);
            isWalking = true;
            hasFile = true;
            if (curProg >= 0.70) isHandingOver = true;
          } else {
            cx = WS_DESKS[i].x;
            cz = WS_DESKS[i].z;
          }
        } else if (curPhase === 'DASHBOARD_READY') {
          cx = WS_DESKS[i].x;
          cz = WS_DESKS[i].z;
          isDone = true;
        }

        characterDefs.push({
          ...meta,
          x: cx,
          y: 0.00,
          z: cz,
          isWalking,
          hasFile,
          isHandingOver,
          isReceiving,
          isWorking,
          isDone
        });
      });

      // Render Tabletop Dossier on active desk or central table
      if (curPhase === 'AGENT_WORK' && (curActiveIdx > 0 || curProg >= 0.35)) {
        const d = desks[curActiveIdx];
        if (d) {
          overlays.push({
            depth: project3D(d.x, 0.78, d.z).depth,
            draw: () => {
              const pt = project3D(d.x + 0.16, 0.77, d.z + 0.12);
              drawFileFolder(pt.sx, pt.sy, pt.scale, false, d.rot);
            }
          });
        }
      } else if (curPhase === 'FLY_TO_DESK' || (curPhase === 'CALL_MEETING' && curProg < 0.75) || curPhase === 'DASHBOARD_READY') {
        overlays.push({
          depth: project3D(0, 0.90, 0).depth,
          draw: () => {
            const pt = project3D(0.00, 0.92, 0.18);
            drawFileFolder(pt.sx, pt.sy, pt.scale, false, 0);
          }
        });
      }

      characterDefs.forEach((char) => {
        const p = project3D(char.x, 0.90, char.z);
        sRef.current.hitZones.push({ id: char.id, sx: p.sx, sy: p.sy, r: 35 * sRef.current.zoom });

        overlays.push({
          depth: project3D(char.x, 0.65, char.z).depth,
          draw: () => {
            draw3DChibiCharacter({ ...char, animTime: nowSec });
          }
        });
      });
      // Depth Sort & Draw
      allFaces.sort((a, b) => b.depth - a.depth);
      for (const f of allFaces) drawPolyFace(f);

      overlays.sort((a, b) => b.depth - a.depth);
      for (const ov of overlays) ov.draw();
    };

    // Render Volumetric 3D Hologram
    const renderHologram = (nowSec) => {
      if (!sRef.current.holoPower) return;

      const base = project3D(0, 0.90, 0);
      const topCenter = project3D(0, 1.98 + Math.sin(nowSec * 2.4) * 0.05, 0);
      const sc = base.scale;
      const pulse = 0.84 + 0.16 * Math.sin(nowSec * 4.5);

      ctx.save();

      // Cyan light cone
      const coneGrad = ctx.createLinearGradient(base.sx, base.sy, topCenter.sx, topCenter.sy - sc * 0.42);
      coneGrad.addColorStop(0, `rgba(71, 230, 232, ${0.44 * pulse})`);
      coneGrad.addColorStop(0.65, `rgba(71, 230, 232, ${0.16 * pulse})`);
      coneGrad.addColorStop(1, "rgba(71, 230, 232, 0.0)");

      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(base.sx - sc * 0.68, base.sy);
      ctx.lineTo(base.sx + sc * 0.68, base.sy);
      ctx.lineTo(topCenter.sx + sc * 1.18, topCenter.sy - sc * 0.45);
      ctx.lineTo(topCenter.sx - sc * 1.18, topCenter.sy - sc * 0.45);
      ctx.closePath();
      ctx.fill();

      // Floating panel
      const pw = sc * 1.62;
      const ph = sc * 0.86;
      const px = topCenter.sx - pw * 0.5;
      const py = topCenter.sy - ph * 0.52;

      ctx.fillStyle = "rgba(38, 178, 190, 0.28)";
      ctx.strokeStyle = "#7df9ff";
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 10);
      ctx.fill();
      ctx.stroke();

      // Pie chart
      const pieX = px + pw * 0.24;
      const pieY = py + ph * 0.58;
      const pieR = Math.min(pw, ph) * 0.24;
      let curAng = nowSec * 0.9;

      [
        { ang: Math.PI * 0.85, col: "#f7dc6f" },
        { ang: Math.PI * 0.65, col: "#7df9ff" },
        { ang: Math.PI * 0.50, col: "#f48fb1" }
      ].forEach(sl => {
        ctx.beginPath();
        ctx.moveTo(pieX, pieY);
        ctx.arc(pieX, pieY, pieR, curAng, curAng + sl.ang);
        ctx.closePath();
        ctx.fillStyle = sl.col;
        ctx.fill();
        ctx.strokeStyle = "#164e63";
        ctx.lineWidth = 1.2;
        ctx.stroke();
        curAng += sl.ang;
      });

      // Rising 3D Bar Chart
      const barColors = ["#f7dc6f", "#86efac", "#7df9ff", "#f48fb1", "#fdba74"];
      const barBaseY = py + ph * 0.86;
      const barMaxH = ph * 0.52;
      const barStartX = px + pw * 0.46;
      const barW = (pw * 0.46) / barColors.length;

      barColors.forEach((bCol, i) => {
        const wave = 0.45 + 0.45 * Math.abs(Math.sin(nowSec * 2.2 + i * 0.85));
        const bh = barMaxH * wave;
        const bx = barStartX + i * barW + 2;
        const by = barBaseY - bh;

        ctx.fillStyle = bCol;
        ctx.strokeStyle = "#164e63";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(bx, by, Math.max(4, barW - 4), bh, 2);
        ctx.fill();
        ctx.stroke();
      });

      // Data particles
      for (let i = 0; i < 16; i++) {
        const t = (nowSec * 0.55 + i * 0.17) % 1;
        const angle = i * 1.25 + nowSec * 1.15;
        const radius = 0.24 + 0.50 * Math.sin(i * 2.1);
        const pt = project3D(Math.cos(angle) * radius, 0.96 + t * 1.48, Math.sin(angle) * radius);
        ctx.fillStyle = i % 3 === 0 ? "#f7dc6f" : "#a5f3fc";
        ctx.globalAlpha = (1 - t) * 0.9;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, 2.2 * sRef.current.zoom, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    // Render Floating Callouts
    const renderCallouts = () => {
      if (!sRef.current.showLabels) return;

      ctx.save();
      ctx.font = '800 10px "Inter", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const anchor of sRef.current.calloutAnchors) {
        const isSel = sRef.current.selectedId === anchor.id;
        const text = anchor.label;
        const padX = 8;
        const w = ctx.measureText(text).width + padX * 2;
        const h = 19;
        const x = anchor.sx - w * 0.5;
        const y = anchor.sy - 26;

        ctx.strokeStyle = isSel ? "#47e6e8" : INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(anchor.sx, y + h);
        ctx.lineTo(anchor.sx, anchor.sy - 8);
        ctx.stroke();

        ctx.fillStyle = isSel ? "#a95b4a" : "rgba(250, 245, 232, 0.94)";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = isSel ? "#faf5e8" : INK;
        ctx.fillText(text, anchor.sx, y + h * 0.5 + 0.5);
      }

      ctx.restore();
    };

    const render = (ts) => {
      const nowSec = ts * 0.001;

      if (sRef.current.autoOrbit && !sRef.current.dragging) {
        sRef.current.targetYaw += 0.0045;
      }

      sRef.current.yaw += (sRef.current.targetYaw - sRef.current.yaw) * 0.14;
      sRef.current.pitch += (sRef.current.targetPitch - sRef.current.pitch) * 0.14;
      sRef.current.zoom += (sRef.current.targetZoom - sRef.current.zoom) * 0.16;
      sRef.current.panX += (sRef.current.targetPanX - sRef.current.panX) * 0.16;
      sRef.current.panY += (sRef.current.targetPanY - sRef.current.panY) * 0.16;

      const yawDeg = Math.round(((sRef.current.yaw * 180) / Math.PI) % 360);
      const pitchDeg = Math.round((sRef.current.pitch * 180) / Math.PI);
      setAngleReadout(`Yaw ${yawDeg < 0 ? yawDeg + 360 : yawDeg}° • Pitch ${pitchDeg}°`);

      ctx.clearRect(0, 0, sRef.current.width, sRef.current.height);

      renderArchitecture(nowSec);
      renderInterior(nowSec);
      renderHologram(nowSec);
      renderCallouts();

      animRef.current = requestAnimationFrame(render);
    };

    animRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animRef.current);
  }, [phase, activeIdx, agents]);

  // Pointer & Wheel Interaction
  const handlePointerDown = (e) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    sRef.current.dragging = true;
    sRef.current.dragMoved = false;
    sRef.current.lastX = e.clientX;
    sRef.current.lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e) => {
    if (!sRef.current.dragging) return;
    const dx = e.clientX - sRef.current.lastX;
    const dy = e.clientY - sRef.current.lastY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) sRef.current.dragMoved = true;

    sRef.current.targetYaw += dx * 0.008;
    sRef.current.targetPitch = Math.min(1.50, Math.max(0.10, sRef.current.targetPitch + dy * 0.006));
    sRef.current.lastX = e.clientX;
    sRef.current.lastY = e.clientY;
    setActivePreset('custom');
  };

  const handlePointerUp = (e) => {
    sRef.current.dragging = false;
    if (!sRef.current.dragMoved) {
      const rect = canvasRef.current.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;

      let best = null;
      let bestDist = Infinity;
      for (const hz of sRef.current.hitZones) {
        const d = Math.hypot(cx - hz.sx, cy - hz.sy);
        if (d <= hz.r && d < bestDist) {
          best = hz;
          bestDist = d;
        }
      }
      if (best) selectComponent(best.id);
    }
  };

  const handleWheel = (e) => {
    e.preventDefault();
    adjustZoom(e.deltaY < 0 ? 0.1 : -0.1);
  };

  // Resize Observer
  useEffect(() => {
    const handleResize = () => {
      if (!containerRef.current || !canvasRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(480, Math.floor(rect.height || 640));
      sRef.current.width = w;
      sRef.current.height = h;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvasRef.current.width = Math.floor(w * dpr);
      canvasRef.current.height = Math.floor(h * dpr);
      const ctx = canvasRef.current.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    handleResize();
    const ro = new ResizeObserver(handleResize);
    if (containerRef.current) ro.observe(containerRef.current);
    window.addEventListener('resize', handleResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div className="panel-card w-full flex flex-col">
      {/* 3D Viewport Controls Top Bar */}
      <div className="p-3 bg-[var(--cream)] border-b-2 border-ink flex flex-wrap items-center justify-between gap-2.5 z-10">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-lg bg-[var(--teal)] text-[var(--cream-light)] border-2 border-ink font-black text-xs flex items-center justify-center shadow-[1px_1px_0_var(--ink)]">
            3D
          </span>
          <div>
            <h3 className="m-0 text-sm font-black text-ink tracking-tight flex items-center gap-1.5">
              <span>3D Animated Isometric Office Room</span>
              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-[var(--brick)] text-[var(--cream-light)] border border-ink">
                8 WORKSPACES • COMMAND HUB
              </span>
            </h3>
            <p className="m-0 text-[11px] font-semibold text-[var(--muted)]">
              Pure-Math Orthographic 3D Projection • Face-Normal Culling • Drag to Orbit • Scroll to Zoom
            </p>
          </div>
        </div>

        {/* Camera Preset Buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {[
            { id: 'iso', label: 'Isometric 3D' },
            { id: 'top', label: 'Top-Down Plan' },
            { id: 'side', label: 'Side Elevation' },
            { id: 'low', label: 'Low Angle 3D' },
            { id: 'holo', label: 'Hologram Focus' }
          ].map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setCameraPreset(preset.id)}
              className={`btn text-xs py-1 px-2.5 font-black border-2 border-ink shadow-[1px_1px_0_var(--ink)] ${activePreset === preset.id ? 'bg-[var(--teal)] text-[var(--cream-light)]' : 'bg-[var(--cream-light)] text-ink hover:bg-[var(--cream-dark)]'}`}
            >
              {preset.label}
            </button>
          ))}
          <div className="w-[1px] h-5 bg-ink/30 mx-1" />
          <button
            type="button"
            onClick={() => adjustZoom(0.14)}
            className="btn text-xs py-1 px-2 font-black bg-[var(--cream-light)] border-2 border-ink shadow-[1px_1px_0_var(--ink)]"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(-0.14)}
            className="btn text-xs py-1 px-2 font-black bg-[var(--cream-light)] border-2 border-ink shadow-[1px_1px_0_var(--ink)]"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetCamera}
            className="btn text-xs py-1 px-2.5 font-black bg-[var(--cream-light)] border-2 border-ink shadow-[1px_1px_0_var(--ink)]"
            title="Reset to Isometric 3D"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main 3D Canvas Stage with Side Inspector Drawer */}
      <div ref={containerRef} className="relative w-full h-[580px] bg-[#4F5358] overflow-hidden select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          className="w-full h-full block cursor-grab active:cursor-grabbing touch-none"
        />

        {/* Bottom Toggles Strip */}
        <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 z-20 pointer-events-none">
          <div className="p-2 rounded-xl border-2 border-ink bg-[var(--cream)]/95 shadow-[2px_2px_0_var(--ink)] flex items-center gap-1.5 flex-wrap pointer-events-auto">
            <button
              type="button"
              onClick={() => setHoloPower((p) => !p)}
              className={`btn text-xs py-1 px-2.5 font-black border-2 border-ink shadow-[1px_1px_0_var(--ink)] ${holoPower ? 'bg-[var(--cyan)] text-ink' : 'bg-[var(--cream-light)] text-ink'}`}
            >
              ✦ Hologram: {holoPower ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setScreensOn((p) => !p)}
              className={`btn text-xs py-1 px-2.5 font-black border-2 border-ink shadow-[1px_1px_0_var(--ink)] ${screensOn ? 'bg-[var(--cyan)] text-ink' : 'bg-[var(--cream-light)] text-ink'}`}
            >
              🖥 CRT Screens: {screensOn ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setShowLabels((p) => !p)}
              className={`btn text-xs py-1 px-2.5 font-black border-2 border-ink shadow-[1px_1px_0_var(--ink)] ${showLabels ? 'bg-[var(--gold)] text-ink' : 'bg-[var(--cream-light)] text-ink'}`}
            >
              🏷 Callouts: {showLabels ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() => setAutoOrbit((p) => !p)}
              className={`btn text-xs py-1 px-2.5 font-black border-2 border-ink shadow-[1px_1px_0_var(--ink)] ${autoOrbit ? 'bg-[var(--teal)] text-[var(--cream-light)]' : 'bg-[var(--cream-light)] text-ink'}`}
            >
              ↻ Auto-Orbit: {autoOrbit ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="p-2 px-3 rounded-xl border-2 border-ink bg-[var(--cream)]/95 shadow-[2px_2px_0_var(--ink)] flex items-center gap-2 text-xs font-black text-ink pointer-events-auto">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--cyan)] border border-ink animate-pulse" />
            <span>Drag to Rotate 3D • Scroll to Zoom • Click Any Desk or Hub</span>
          </div>
        </div>
      </div>
    </div>
  );
}

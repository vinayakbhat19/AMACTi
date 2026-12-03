import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { Eye, Shield, Terminal, Sparkles, RefreshCw, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { createOfficeCharacter, createDossierMesh } from './officeCharacters3D';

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
  const threeCanvasRef = useRef(null);
  const hudCanvasRef = useRef(null);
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
    activeIdx: 0,
    agents: AGENT_DEFS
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
    sRef.current.agents = agents;
  }, [selectedId, holoPower, screensOn, showLabels, autoOrbit, phase, progress, speed, activeIdx, agents]);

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

  // Main 3D Canvas + Three.js WebGL Character Loop (mounts once, reads mutable sRef)
  useEffect(() => {
    const canvas = canvasRef.current;
    const threeCanvas = threeCanvasRef.current;
    const hudCanvas = hudCanvasRef.current;
    if (!canvas || !threeCanvas || !hudCanvas) return;
    const ctx = canvas.getContext('2d');
    const hudCtx = hudCanvas.getContext('2d');
    const INK = '#232024';

    // Three.js WebGL scene for articulated 3D characters, dossier, and depth occluders
    const renderer = new THREE.WebGLRenderer({
      canvas: threeCanvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(sRef.current.width, sRef.current.height, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 1, 120);

    // Depth-only invisible occluder material so 3D characters naturally tuck behind desks & central table
    const occluderMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      side: THREE.DoubleSide
    });
    const occluderGeos = [];
    const addOccluder = (cx, cy, cz, sx, sy, sz, rotY = 0) => {
      const geo = new THREE.BoxGeometry(sx, sy, sz);
      occluderGeos.push(geo);
      const mesh = new THREE.Mesh(geo, occluderMat);
      mesh.position.set(cx, cy, cz);
      mesh.rotation.y = rotY;
      mesh.renderOrder = 0;
      scene.add(mesh);
      return mesh;
    };

    // Central Hologram Table Occluders
    addOccluder(0, 0.07, 0, 2.10, 0.14, 1.12, 0);
    addOccluder(0, 0.43, 0, 2.34, 0.58, 1.28, 0);
    addOccluder(0, 0.79, 0, 2.66, 0.14, 1.52, 0);

    // 8 Workstation Desk + Chair Backrest + Monitor Occluders
    const ROOM_DESKS = [
      { id: "ws1", code: "DESK 01", x: -3.20, z: -2.95, rot: 0,              wood: "#c98b52" },
      { id: "ws2", code: "DESK 02", x:  0.00, z: -3.25, rot: 0,              wood: "#c98b52" },
      { id: "ws3", code: "DESK 03", x:  3.15, z: -2.95, rot: 0,              wood: "#c98b52" },
      { id: "ws4", code: "DESK 04", x: -3.35, z:  0.00, rot:  Math.PI * 0.5, wood: "#c98b52" },
      { id: "ws5", code: "DESK 05", x:  3.10, z: -0.20, rot: -Math.PI * 0.5, wood: "#74929e" },
      { id: "ws6", code: "DESK 06", x: -3.20, z:  2.95, rot:  Math.PI,       wood: "#c98b52" },
      { id: "ws7", code: "DESK 07", x:  0.00, z:  3.25, rot:  Math.PI,       wood: "#c98b52" },
      { id: "ws8", code: "DESK 08", x:  3.15, z:  2.95, rot:  Math.PI,       wood: "#74929e" }
    ];

    const deskPositions = ROOM_DESKS.map((d) => {
      const cosR = Math.cos(d.rot);
      const sinR = Math.sin(d.rot);
      const toW = (lx, ly, lz) => ({
        x: d.x + lx * cosR + lz * sinR,
        y: ly,
        z: d.z - lx * sinR + lz * cosR
      });

      const ped = toW(0.44, 0.34, 0);
      addOccluder(ped.x, ped.y, ped.z, 0.44, 0.68, 0.74, d.rot);
      addOccluder(d.x, 0.72, d.z, 1.44, 0.10, 0.84, d.rot);
      const mon = toW(-0.08, 1.03, -0.16);
      addOccluder(mon.x, mon.y, mon.z, 0.60, 0.38, 0.34, d.rot);
      const chSeat = toW(-0.06, 0.42, 0.62);
      addOccluder(chSeat.x, chSeat.y, chSeat.z, 0.46, 0.10, 0.44, d.rot);
      const chBack = toW(-0.06, 0.70, 0.80);
      addOccluder(chBack.x, chBack.y, chBack.z, 0.42, 0.46, 0.10, d.rot);

      const seat = toW(-0.06, 0, 0.56);
      const side = toW(-0.56, 0, 0.58);
      const handoff = toW(-0.74, 0, 0.36);
      const fileSpot = toW(-0.36, 0.785, 0.18);
      return {
        ...d,
        seatPos: { x: seat.x, z: seat.z },
        seatYaw: Math.PI + d.rot,
        sidePos: { x: side.x, z: side.z },
        handoffPos: { x: handoff.x, z: handoff.z },
        fileSpot: { x: fileSpot.x, y: fileSpot.y, z: fileSpot.z }
      };
    });

    // Server rack, printer & plants occluders
    addOccluder(3.35, 0.55, 1.25, 0.72, 1.05, 0.68, 0);
    addOccluder(4.15, 0.92, 1.65, 0.68, 1.84, 0.74, 0);
    addOccluder(-4.25, 0.45, -1.45, 0.44, 0.86, 0.44, 0);
    addOccluder(4.25, 0.45, -4.15, 0.44, 0.86, 0.44, 0);
    const leftWallOcc = addOccluder(-4.92, 1.40, 0, 0.24, 2.8, 9.6, 0);
    const rightWallOcc = addOccluder(0, 1.40, -4.92, 9.6, 2.8, 0.24, 0);

    // Build all 9 3D Characters (1 AMACTI Manager + 8 Agents) + 3D Dossier
    const charModels = {
      mgr: createOfficeCharacter(THREE, 'manager')
    };
    for (let i = 0; i < 8; i++) {
      charModels[`ws${i + 1}`] = createOfficeCharacter(THREE, `agent-${i + 1}`);
    }
    Object.values(charModels).forEach((m) => {
      m.object.renderOrder = 2;
      scene.add(m.object);
    });

    const dossier3d = createDossierMesh(THREE);
    dossier3d.object.renderOrder = 3;
    scene.add(dossier3d.object);

    // Persistent kinematic state per character so motion, walking stride, facing yaw, seating & reaching blend smoothly
    const animMap = {
      mgr: {
        x: 0.55, z: 1.25, prevX: 0.55, prevZ: 1.25,
        yaw: -0.25, seat: 0, motion: 0, stride: 0, reach: 0, typing: 0,
        segKey: '', segFrom: { x: 0.55, z: 1.25 }
      }
    };
    deskPositions.forEach((d, i) => {
      animMap[`ws${i + 1}`] = {
        x: d.seatPos.x, z: d.seatPos.z, prevX: d.seatPos.x, prevZ: d.seatPos.z,
        yaw: d.seatYaw, seat: 1, motion: 0, stride: 0, reach: 0, typing: 0,
        segKey: '', segFrom: { x: d.seatPos.x, z: d.seatPos.z }
      };
    });

    let lastFrameMs = performance.now();
    let prevPhaseTracker = sRef.current.phase;
    let prevActiveTracker = sRef.current.activeIdx;
    let lastAngleStr = '';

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
      leftWallOcc.visible = showLeftWall;
      rightWallOcc.visible = showRightWall;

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

      const curAgents = sRef.current.agents || AGENT_DEFS;
      const curPhaseNow = sRef.current.phase;
      const curProgNow = sRef.current.progress ?? 0;
      const curActiveNow = sRef.current.activeIdx ?? 0;

      desks.forEach((d, idx) => {
        const hl = sRef.current.selectedId === d.id;
        const ag = curAgents[idx] || AGENT_DEFS[idx];
        const isWorking =
          (curPhaseNow === 'AGENT_WORK' && curActiveNow === idx && (idx > 0 || curProgNow >= 0.42)) ||
          (curPhaseNow === 'RETURN_TO_DESK' && curActiveNow + 1 === idx && curProgNow >= 0.28);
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

      // Depth Sort & Draw Furniture
      allFaces.sort((a, b) => b.depth - a.depth);
      for (const f of allFaces) drawPolyFace(f);

      overlays.sort((a, b) => b.depth - a.depth);
      for (const ov of overlays) ov.draw();
    };

    // ── Obstacle-Free Ring-Aisle Navigation & 3D Character Kinematics ─────────
    const lerp = (a, b, t) => a + (b - a) * t;
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const easeInOut = (t) => {
      const ct = clamp01(t);
      return ct < 0.5 ? 2 * ct * ct : -1 + (4 - 2 * ct) * ct;
    };
    const shortestAngleLerp = (cur, target, alpha) => {
      let diff = ((target - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      return cur + diff * alpha;
    };
    const damp = (cur, target, lambda, dt) => lerp(cur, target, 1 - Math.exp(-lambda * dt));

    // Gathering spots circling the Central Hologram Desk (agent-1 stands beside AMACTI Manager for crisp handover)
    const GATHER_POS = [
      { x: -0.96, z:  1.18 }, // WS-1 (front-left beside Manager)
      { x: -1.70, z:  0.42 }, // WS-2 (left of table)
      { x: -1.45, z: -0.98 }, // WS-3 (back-left)
      { x: -0.52, z: -1.14 }, // WS-4 (back-center-left)
      { x:  0.52, z: -1.14 }, // WS-5 (back-center-right)
      { x:  1.45, z: -0.98 }, // WS-6 (back-right)
      { x:  1.70, z:  0.42 }, // WS-7 (right of table)
      { x:  0.96, z:  1.18 }  // WS-8 (front-right)
    ];

    const RING_NODES = [
      { x: -1.80, z: -1.32 }, // 0: NW
      { x:  0.00, z: -1.42 }, // 1: N
      { x:  1.80, z: -1.32 }, // 2: NE
      { x:  1.80, z:  1.32 }, // 3: SE
      { x:  0.00, z:  1.42 }, // 4: S
      { x: -1.80, z:  1.32 }  // 5: SW
    ];

    // Segment vs Central Hologram Table AABB ([-1.50, 1.50] x [-0.94, 0.94]) intersection test
    const hitsCentralTable = (p1, p2) => {
      const minX = -1.50, maxX = 1.50, minZ = -0.94, maxZ = 0.94;
      let t0 = 0, t1 = 1;
      const dx = p2.x - p1.x, dz = p2.z - p1.z;
      const checks = [
        [-dx, p1.x - minX],
        [ dx, maxX - p1.x],
        [-dz, p1.z - minZ],
        [ dz, maxZ - p1.z]
      ];
      for (const [p, q] of checks) {
        if (Math.abs(p) < 1e-6) {
          if (q < 0) return false;
        } else {
          const r = q / p;
          if (p < 0) {
            if (r > t1) return false;
            if (r > t0) t0 = r;
          } else {
            if (r < t0) return false;
            if (r < t1) t1 = r;
          }
        }
      }
      return t0 <= t1;
    };

    const buildAislePath = (from, to) => {
      const dDirect = Math.hypot(to.x - from.x, to.z - from.z);
      if (dDirect < 0.05 || !hitsCentralTable(from, to)) {
        return [from, to];
      }
      const pts = [from, ...RING_NODES, to];
      const n = pts.length;
      const dist = new Array(n).fill(Infinity);
      const prev = new Array(n).fill(-1);
      const visited = new Array(n).fill(false);
      dist[0] = 0;

      for (let step = 0; step < n; step++) {
        let u = -1;
        for (let i = 0; i < n; i++) {
          if (!visited[i] && (u === -1 || dist[i] < dist[u])) u = i;
        }
        if (u === -1 || dist[u] === Infinity || u === n - 1) break;
        visited[u] = true;
        for (let v = 0; v < n; v++) {
          if (visited[v] || u === v) continue;
          if (!hitsCentralTable(pts[u], pts[v])) {
            const w = Math.hypot(pts[v].x - pts[u].x, pts[v].z - pts[u].z);
            if (dist[u] + w < dist[v]) {
              dist[v] = dist[u] + w;
              prev[v] = u;
            }
          }
        }
      }

      if (prev[n - 1] === -1) return [from, to];
      const path = [];
      for (let cur = n - 1; cur !== -1; cur = prev[cur]) path.push(pts[cur]);
      return path.reverse();
    };

    const samplePolyline = (pts, rawT) => {
      const t = easeInOut(rawT);
      if (pts.length < 2) return { x: pts[0].x, z: pts[0].z, tx: 0, tz: 0, moving: false };
      let total = 0;
      const segLens = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const l = Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
        segLens.push(l);
        total += l;
      }
      if (total < 1e-4) return { x: pts[pts.length - 1].x, z: pts[pts.length - 1].z, tx: 0, tz: 0, moving: false };

      let targetDist = t * total;
      for (let i = 0; i < segLens.length; i++) {
        const l = segLens[i];
        if (targetDist <= l || i === segLens.length - 1) {
          const st = l > 1e-5 ? targetDist / l : 1;
          const dx = pts[i + 1].x - pts[i].x;
          const dz = pts[i + 1].z - pts[i].z;
          return {
            x: pts[i].x + dx * st,
            z: pts[i].z + dz * st,
            tx: l > 1e-5 ? dx / l : 0,
            tz: l > 1e-5 ? dz / l : 0,
            moving: rawT > 0.01 && rawT < 0.99
          };
        }
        targetDist -= l;
      }
      return { x: pts[pts.length - 1].x, z: pts[pts.length - 1].z, tx: 0, tz: 0, moving: false };
    };

    const AGENT_METAS = [
      { id: "ws1", codeName: "RECON" },
      { id: "ws2", codeName: "SCAN" },
      { id: "ws3", codeName: "CERTZ" },
      { id: "ws4", codeName: "LURE" },
      { id: "ws5", codeName: "VENOM" },
      { id: "ws6", codeName: "TRUST" },
      { id: "ws7", codeName: "TRACE" },
      { id: "ws8", codeName: "SCRIBE" }
    ];

    const MGR_IDLE_POS = { x: 0.48, z: 1.24 };
    const MGR_BRIEF_POS = { x: -0.18, z: 1.18 };

    const updateCharactersAndThree = (nowSec, dt) => {
      const curPhase = sRef.current.phase || 'IDLE';
      const curProg = sRef.current.progress ?? 0;
      const curActiveIdx = sRef.current.activeIdx ?? 0;
      const curAgents = sRef.current.agents || AGENT_DEFS;

      // Snapshot current positions whenever phase or activeIdx changes so nobody ever teleports
      const phaseChanged = curPhase !== prevPhaseTracker || curActiveIdx !== prevActiveTracker;
      if (phaseChanged) {
        Object.keys(animMap).forEach((k) => {
          animMap[k].segFrom = { x: animMap[k].x, z: animMap[k].z };
        });
        prevPhaseTracker = curPhase;
        prevActiveTracker = curActiveIdx;
      }

      const badges = [];
      let dossierState = { mode: 'hidden', x: 0, y: 0.92, z: 0.25, yaw: 0 };

      // 1) AMACTI Manager Target & Pose
      const mgr = animMap.mgr;
      let mgrTarget = { ...MGR_IDLE_POS };
      let mgrDesiredYaw = -0.25;
      let mgrTargetReach = 0;
      let mgrWorking = false;
      let mgrDone = curPhase === 'DASHBOARD_READY';

      if (curPhase === 'IDLE') {
        mgrTarget = MGR_IDLE_POS;
        mgrDesiredYaw = Math.sin(nowSec * 0.5) * 0.18 - 0.15;
      } else if (curPhase === 'FLY_TO_DESK') {
        const s = samplePolyline(buildAislePath(mgr.segFrom, MGR_BRIEF_POS), curProg);
        mgrTarget = { x: s.x, z: s.z };
        mgrDesiredYaw = s.moving ? Math.atan2(s.tx, s.tz) : Math.PI;
        dossierState = { mode: 'table', x: -0.18, y: 0.92 + (1 - easeInOut(curProg)) * 0.55, z: 0.22, yaw: 0.1 };
      } else if (curPhase === 'CALL_MEETING') {
        mgrTarget = MGR_BRIEF_POS;
        if (curProg < 0.65) {
          mgrDesiredYaw = Math.PI * 0.92;
          dossierState = { mode: 'table', x: -0.18, y: 0.92, z: 0.22, yaw: 0.1 };
        } else {
          // Turn toward Agent 1 at GATHER_POS[0] and hand over the 3D dossier
          mgrDesiredYaw = Math.atan2(GATHER_POS[0].x - mgr.x, GATHER_POS[0].z - mgr.z);
          mgrTargetReach = 1;
          if (curProg < 0.86) {
            dossierState = { mode: 'carrier', charId: 'mgr' };
          } else {
            dossierState = { mode: 'carrier', charId: 'ws1' };
          }
        }
      } else if (curPhase === 'AGENT_WORK' || curPhase === 'PASS_TO_RIGHT' || curPhase === 'RETURN_TO_DESK') {
        mgrTarget = { x: 0.0, z: 1.22 };
        const watchDesk = deskPositions[Math.min(7, curActiveIdx)];
        mgrDesiredYaw = Math.atan2(watchDesk.x - mgr.x, watchDesk.z - mgr.z);
      } else if (curPhase === 'RETURN_TO_MANAGER') {
        mgrTarget = MGR_BRIEF_POS;
        const a8 = animMap.ws8;
        mgrDesiredYaw = Math.atan2(a8.x - mgr.x, a8.z - mgr.z);
        if (curProg >= 0.68) mgrTargetReach = 1;
      } else if (curPhase === 'DASHBOARD_READY') {
        mgrTarget = { x: -0.62, z: 1.22 };
        mgrDesiredYaw = 0.35;
        mgrWorking = true;
        mgrTargetReach = 0.22 + 0.06 * Math.sin(nowSec * 3.0);
        dossierState = { mode: 'table', x: 0.0, y: 0.92, z: 0.24, yaw: 0 };
      }

      const mDx = mgrTarget.x - mgr.x;
      const mDz = mgrTarget.z - mgr.z;
      mgr.x = curPhase === 'CALL_MEETING' || curPhase === 'RETURN_TO_MANAGER' ? damp(mgr.x, mgrTarget.x, 12, dt) : mgrTarget.x;
      mgr.z = curPhase === 'CALL_MEETING' || curPhase === 'RETURN_TO_MANAGER' ? damp(mgr.z, mgrTarget.z, 12, dt) : mgrTarget.z;
      const mgrStepDist = Math.hypot(mgr.x - mgr.prevX, mgr.z - mgr.prevZ);
      const mgrSpeed = dt > 1e-4 ? mgrStepDist / dt : 0;
      mgr.motion = damp(mgr.motion, clamp01(mgrSpeed / 1.5), 14, dt);
      mgr.stride += mgrStepDist * 5.2;
      mgr.reach = damp(mgr.reach, mgrTargetReach, 12, dt);
      mgr.yaw = shortestAngleLerp(mgr.yaw, mgrDesiredYaw, 1 - Math.exp(-10 * dt));
      mgr.prevX = mgr.x;
      mgr.prevZ = mgr.z;

      charModels.mgr.object.position.set(mgr.x, 0, mgr.z);
      charModels.mgr.object.rotation.y = mgr.yaw;
      charModels.mgr.setPose({
        seat: 0,
        motion: mgr.motion,
        stride: mgr.stride,
        reach: mgr.reach,
        typing: 0,
        time: nowSec
      });

      const mgrHead = project3D(mgr.x, 1.62, mgr.z);
      sRef.current.hitZones.push({ id: 'mgr', sx: mgrHead.sx, sy: project3D(mgr.x, 0.85, mgr.z).sy, r: 34 * sRef.current.zoom });
      badges.push({
        id: 'mgr',
        sx: mgrHead.sx,
        sy: mgrHead.sy,
        label: '👑 AMACTI Manager',
        isManager: true,
        isWorking: mgrWorking,
        isDone: mgrDone
      });

      // 2) All 8 Specialist Agents Kinematic Loop
      deskPositions.forEach((dp, i) => {
        const key = `ws${i + 1}`;
        const st = animMap[key];
        const ag = curAgents[i] || AGENT_DEFS[i];

        let tx = dp.seatPos.x;
        let tz = dp.seatPos.z;
        let desiredYaw = dp.seatYaw;
        let targetSeat = 1;
        let targetReach = 0;
        let targetTyping = 0;
        let isWorking = false;
        let isDone = Boolean(ag.done || ag.score > 0);

        if (curPhase === 'IDLE') {
          tx = dp.seatPos.x;
          tz = dp.seatPos.z;
          desiredYaw = dp.seatYaw;
          targetSeat = 1;
        } else if (curPhase === 'FLY_TO_DESK') {
          // Stand up from chair (0..0.25), then walk into ring aisle toward Central Hologram Desk
          targetSeat = curProg < 0.25 ? 1 - curProg / 0.25 : 0;
          const walkT = clamp01((curProg - 0.15) / 0.85) * 0.45;
          const path = [st.segFrom, dp.sidePos, ...buildAislePath(dp.sidePos, GATHER_POS[i]).slice(1)];
          const s = samplePolyline(path, walkT);
          tx = s.x;
          tz = s.z;
          desiredYaw = Math.hypot(s.tx, s.tz) > 0.01 ? Math.atan2(s.tx, s.tz) : Math.atan2(-tx, -tz);
        } else if (curPhase === 'CALL_MEETING') {
          targetSeat = 0;
          if (curProg < 0.68) {
            const path = buildAislePath(st.segFrom, GATHER_POS[i]);
            const s = samplePolyline(path, curProg / 0.68);
            tx = s.x;
            tz = s.z;
            desiredYaw = s.moving && Math.hypot(s.tx, s.tz) > 0.01 ? Math.atan2(s.tx, s.tz) : Math.atan2(-tx, -tz);
          } else {
            tx = GATHER_POS[i].x;
            tz = GATHER_POS[i].z;
            if (i === 0) {
              // Face AMACTI Manager and reach out to take the 3D dossier!
              desiredYaw = Math.atan2(mgr.x - tx, mgr.z - tz);
              targetReach = 1;
            } else {
              desiredYaw = Math.atan2(-tx, -tz);
            }
          }
        } else if (curPhase === 'AGENT_WORK') {
          if (curActiveIdx === 0) {
            if (curProg < 0.42) {
              // Everyone walks cleanly back around the ring aisle to their desk side, then chair
              const pT = curProg / 0.42;
              const path = [...buildAislePath(st.segFrom, dp.sidePos), dp.seatPos];
              const s = samplePolyline(path, pT);
              tx = s.x;
              tz = s.z;
              targetSeat = pT > 0.82 ? (pT - 0.82) / 0.18 : 0;
              desiredYaw = pT > 0.84 ? dp.seatYaw : Math.hypot(s.tx, s.tz) > 0.01 ? Math.atan2(s.tx, s.tz) : dp.seatYaw;
              if (i === 0) {
                targetReach = 0.45;
                dossierState = { mode: 'carrier', charId: 'ws1' };
              }
            } else {
              tx = dp.seatPos.x;
              tz = dp.seatPos.z;
              desiredYaw = dp.seatYaw;
              targetSeat = 1;
              if (i === 0) {
                isWorking = true;
                targetTyping = 1;
                dossierState = { mode: 'table', x: dp.fileSpot.x, y: dp.fileSpot.y, z: dp.fileSpot.z, yaw: dp.rot };
              }
            }
          } else {
            tx = dp.seatPos.x;
            tz = dp.seatPos.z;
            desiredYaw = dp.seatYaw;
            targetSeat = 1;
            if (i === curActiveIdx) {
              isWorking = true;
              targetTyping = 1;
              dossierState = { mode: 'table', x: dp.fileSpot.x, y: dp.fileSpot.y, z: dp.fileSpot.z, yaw: dp.rot };
            }
          }
        } else if (curPhase === 'PASS_TO_RIGHT') {
          const senderIdx = curActiveIdx;
          const receiverIdx = curActiveIdx + 1;
          const receiverSide = deskPositions[receiverIdx]?.sidePos || dp.sidePos;
          const handoffSpot = deskPositions[receiverIdx]?.handoffPos || dp.handoffPos;

          if (i === senderIdx) {
            // Stand up (0..0.14), walk around aisle to next agent's desk (0.14..0.78), turn & hand over (0.78..1)
            targetSeat = curProg < 0.14 ? 1 - curProg / 0.14 : 0;
            if (curProg < 0.14) {
              const s = samplePolyline([st.segFrom, dp.sidePos], curProg / 0.14);
              tx = s.x;
              tz = s.z;
              desiredYaw = Math.atan2(dp.sidePos.x - st.segFrom.x, dp.sidePos.z - st.segFrom.z);
            } else if (curProg < 0.80) {
              const path = buildAislePath(dp.sidePos, handoffSpot);
              const s = samplePolyline(path, (curProg - 0.14) / 0.66);
              tx = s.x;
              tz = s.z;
              desiredYaw = Math.hypot(s.tx, s.tz) > 0.01 ? Math.atan2(s.tx, s.tz) : dp.seatYaw;
              targetReach = 0.45;
            } else {
              tx = handoffSpot.x;
              tz = handoffSpot.z;
              desiredYaw = Math.atan2(receiverSide.x - tx, receiverSide.z - tz);
              targetReach = 1;
            }
            if (curProg < 0.90) {
              dossierState = { mode: 'carrier', charId: `ws${senderIdx + 1}` };
            } else {
              dossierState = { mode: 'carrier', charId: `ws${receiverIdx + 1}` };
            }
          } else if (i === receiverIdx) {
            // Receiver sits until sender nears (0..0.50), then steps beside chair & extends arms to receive!
            if (curProg < 0.50) {
              tx = dp.seatPos.x;
              tz = dp.seatPos.z;
              desiredYaw = dp.seatYaw;
              targetSeat = 1;
            } else {
              const s = samplePolyline([dp.seatPos, dp.sidePos], clamp01((curProg - 0.50) / 0.25));
              tx = s.x;
              tz = s.z;
              targetSeat = curProg < 0.68 ? 1 - (curProg - 0.50) / 0.18 : 0;
              desiredYaw = Math.atan2(handoffSpot.x - tx, handoffSpot.z - tz);
              if (curProg >= 0.72) targetReach = 1;
            }
          } else {
            tx = dp.seatPos.x;
            tz = dp.seatPos.z;
            desiredYaw = dp.seatYaw;
            targetSeat = 1;
          }
        } else if (curPhase === 'RETURN_TO_DESK') {
          const returningIdx = curActiveIdx;
          const nextWorkerIdx = curActiveIdx + 1;
          if (i === returningIdx) {
            // Walk back around aisle to own desk side, step onto chair, sit down!
            if (curProg < 0.82) {
              const path = buildAislePath(st.segFrom, dp.sidePos);
              const s = samplePolyline(path, curProg / 0.82);
              tx = s.x;
              tz = s.z;
              targetSeat = 0;
              desiredYaw = Math.hypot(s.tx, s.tz) > 0.01 ? Math.atan2(s.tx, s.tz) : dp.seatYaw;
            } else {
              const sub = (curProg - 0.82) / 0.18;
              const s = samplePolyline([dp.sidePos, dp.seatPos], sub);
              tx = s.x;
              tz = s.z;
              targetSeat = sub;
              desiredYaw = dp.seatYaw;
            }
          } else if (i === nextWorkerIdx) {
            // Receiver steps into chair, sits down (0..0.28), places file, starts typing!
            if (curProg < 0.28) {
              const sub = curProg / 0.28;
              const s = samplePolyline([st.segFrom, dp.seatPos], sub);
              tx = s.x;
              tz = s.z;
              targetSeat = sub;
              desiredYaw = dp.seatYaw;
              targetReach = 0.45 * (1 - sub);
              dossierState = { mode: 'carrier', charId: `ws${nextWorkerIdx + 1}` };
            } else {
              tx = dp.seatPos.x;
              tz = dp.seatPos.z;
              desiredYaw = dp.seatYaw;
              targetSeat = 1;
              isWorking = true;
              targetTyping = 1;
              dossierState = { mode: 'table', x: dp.fileSpot.x, y: dp.fileSpot.y, z: dp.fileSpot.z, yaw: dp.rot };
            }
          } else {
            tx = dp.seatPos.x;
            tz = dp.seatPos.z;
            desiredYaw = dp.seatYaw;
            targetSeat = 1;
          }
        } else if (curPhase === 'RETURN_TO_MANAGER') {
          if (i === 7) {
            // Agent 8 (SCRIBE) stands up, walks around aisle to central desk beside Manager, and hands over dossier
            const mgrMeetSpot = { x: 0.72, z: 1.18 };
            targetSeat = curProg < 0.14 ? 1 - curProg / 0.14 : 0;
            if (curProg < 0.14) {
              const s = samplePolyline([st.segFrom, dp.sidePos], curProg / 0.14);
              tx = s.x;
              tz = s.z;
              desiredYaw = Math.atan2(dp.sidePos.x - st.segFrom.x, dp.sidePos.z - st.segFrom.z);
            } else if (curProg < 0.76) {
              const path = buildAislePath(dp.sidePos, mgrMeetSpot);
              const s = samplePolyline(path, (curProg - 0.14) / 0.62);
              tx = s.x;
              tz = s.z;
              desiredYaw = Math.hypot(s.tx, s.tz) > 0.01 ? Math.atan2(s.tx, s.tz) : 0;
              targetReach = 0.45;
            } else {
              tx = mgrMeetSpot.x;
              tz = mgrMeetSpot.z;
              desiredYaw = Math.atan2(mgr.x - tx, mgr.z - tz);
              targetReach = 1;
            }
            if (curProg < 0.88) {
              dossierState = { mode: 'carrier', charId: 'ws8' };
            } else {
              dossierState = { mode: 'carrier', charId: 'mgr' };
            }
          } else {
            tx = dp.seatPos.x;
            tz = dp.seatPos.z;
            desiredYaw = dp.seatYaw;
            targetSeat = 1;
          }
        } else if (curPhase === 'DASHBOARD_READY') {
          isDone = true;
          // Smoothly walk back & sit down if Agent 8 is still near center desk
          const distHome = Math.hypot(dp.seatPos.x - st.x, dp.seatPos.z - st.z);
          if (distHome > 0.12) {
            const stepLen = Math.min(distHome, dt * 3.4);
            const path = buildAislePath({ x: st.x, z: st.z }, dp.seatPos);
            const nextWp = path[1] || dp.seatPos;
            const dWp = Math.hypot(nextWp.x - st.x, nextWp.z - st.z);
            tx = st.x + ((nextWp.x - st.x) / (dWp || 1)) * Math.min(dWp, stepLen);
            tz = st.z + ((nextWp.z - st.z) / (dWp || 1)) * Math.min(dWp, stepLen);
            targetSeat = distHome < 0.45 ? 1 - distHome / 0.45 : 0;
            desiredYaw = Math.atan2(nextWp.x - st.x, nextWp.z - st.z);
          } else {
            tx = dp.seatPos.x;
            tz = dp.seatPos.z;
            desiredYaw = dp.seatYaw;
            targetSeat = 1;
          }
        }

        // Apply smooth physics & kinematics
        st.x = curPhase === 'DASHBOARD_READY' ? tx : damp(st.x, tx, 26, dt);
        st.z = curPhase === 'DASHBOARD_READY' ? tz : damp(st.z, tz, 26, dt);
        const stepDist = Math.hypot(st.x - st.prevX, st.z - st.prevZ);
        const speed = dt > 1e-4 ? stepDist / dt : 0;
        st.motion = damp(st.motion, clamp01(speed / 1.5), 14, dt);
        st.stride += stepDist * 5.2;
        st.seat = damp(st.seat, targetSeat, 12, dt);
        st.reach = damp(st.reach, targetReach, 12, dt);
        st.typing = damp(st.typing, targetTyping, 14, dt);
        st.yaw = shortestAngleLerp(st.yaw, desiredYaw, 1 - Math.exp(-12 * dt));
        st.prevX = st.x;
        st.prevZ = st.z;

        const charObj = charModels[key];
        charObj.object.position.set(st.x, 0.14 * st.seat, st.z);
        charObj.object.rotation.y = st.yaw;
        charObj.setPose({
          seat: st.seat,
          motion: st.motion,
          stride: st.stride,
          reach: st.reach,
          typing: st.typing,
          time: nowSec
        });

        // Hit zone & Overhead Name Badge
        const headWorldY = 1.56 + 0.14 * st.seat + Math.abs(Math.sin(st.stride)) * 0.054 * st.motion;
        const headScreen = project3D(st.x, headWorldY, st.z);
        const bodyScreen = project3D(st.x, 0.80, st.z);
        sRef.current.hitZones.push({ id: key, sx: bodyScreen.sx, sy: bodyScreen.sy, r: 32 * sRef.current.zoom });

        badges.push({
          id: key,
          sx: headScreen.sx,
          sy: headScreen.sy,
          label: AGENT_METAS[i].codeName,
          isManager: false,
          isWorking,
          isDone
        });
      });

      // 3) Update 3D Dossier Mesh
      if (dossierState.mode === 'hidden') {
        dossier3d.object.visible = false;
      } else if (dossierState.mode === 'table') {
        dossier3d.object.visible = true;
        dossier3d.object.position.set(dossierState.x, dossierState.y, dossierState.z);
        dossier3d.object.rotation.set(0, dossierState.yaw, 0);
      } else if (dossierState.mode === 'carrier') {
        const carrier = animMap[dossierState.charId];
        if (carrier) {
          dossier3d.object.visible = true;
          const forwardDist = 0.28 + 0.20 * carrier.reach;
          const fx = carrier.x + Math.sin(carrier.yaw) * forwardDist;
          const fz = carrier.z + Math.cos(carrier.yaw) * forwardDist;
          const fy = 0.48 + 0.14 * carrier.seat + 0.15 * carrier.reach + Math.abs(Math.sin(carrier.stride)) * 0.03 * carrier.motion;
          dossier3d.object.position.set(fx, fy, fz);
          dossier3d.object.rotation.set(0.18 * carrier.reach, carrier.yaw, 0);
        } else {
          dossier3d.object.visible = false;
        }
      }

      // 4) Sync Three.js OrthographicCamera pixel-for-pixel with project3D(x, y, z)
      const { cosY, sinY, cosP, sinP, toEye } = getCameraBasis();
      const w = sRef.current.width;
      const h = sRef.current.height;
      const sc = Math.min(w, h) * 0.088 * sRef.current.zoom;
      camera.left = -w / (2 * sc) - sRef.current.panX / sc;
      camera.right = w / (2 * sc) - sRef.current.panX / sc;
      camera.top = (h * 0.54 + sRef.current.panY) / sc;
      camera.bottom = (-h * 0.46 + sRef.current.panY) / sc;
      camera.position.set(toEye.x * 50, toEye.y * 50, toEye.z * 50);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();

      renderer.render(scene, camera);
      return badges;
    };

    // Render Volumetric 3D Hologram on HUD Overlay Canvas
    const renderHologram = (nowSec) => {
      if (!sRef.current.holoPower) return;

      const base = project3D(0, 0.90, 0);
      const topCenter = project3D(0, 1.98 + Math.sin(nowSec * 2.4) * 0.05, 0);
      const sc = base.scale;
      const pulse = 0.84 + 0.16 * Math.sin(nowSec * 4.5);

      hudCtx.save();

      // Cyan light cone
      const coneGrad = hudCtx.createLinearGradient(base.sx, base.sy, topCenter.sx, topCenter.sy - sc * 0.42);
      coneGrad.addColorStop(0, `rgba(71, 230, 232, ${0.44 * pulse})`);
      coneGrad.addColorStop(0.65, `rgba(71, 230, 232, ${0.16 * pulse})`);
      coneGrad.addColorStop(1, "rgba(71, 230, 232, 0.0)");

      hudCtx.fillStyle = coneGrad;
      hudCtx.beginPath();
      hudCtx.moveTo(base.sx - sc * 0.68, base.sy);
      hudCtx.lineTo(base.sx + sc * 0.68, base.sy);
      hudCtx.lineTo(topCenter.sx + sc * 1.18, topCenter.sy - sc * 0.45);
      hudCtx.lineTo(topCenter.sx - sc * 1.18, topCenter.sy - sc * 0.45);
      hudCtx.closePath();
      hudCtx.fill();

      // Floating panel
      const pw = sc * 1.62;
      const ph = sc * 0.86;
      const px = topCenter.sx - pw * 0.5;
      const py = topCenter.sy - ph * 0.52;

      hudCtx.fillStyle = "rgba(38, 178, 190, 0.28)";
      hudCtx.strokeStyle = "#7df9ff";
      hudCtx.lineWidth = 2.0;
      hudCtx.beginPath();
      hudCtx.roundRect(px, py, pw, ph, 10);
      hudCtx.fill();
      hudCtx.stroke();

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
        hudCtx.beginPath();
        hudCtx.moveTo(pieX, pieY);
        hudCtx.arc(pieX, pieY, pieR, curAng, curAng + sl.ang);
        hudCtx.closePath();
        hudCtx.fillStyle = sl.col;
        hudCtx.fill();
        hudCtx.strokeStyle = "#164e63";
        hudCtx.lineWidth = 1.2;
        hudCtx.stroke();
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

        hudCtx.fillStyle = bCol;
        hudCtx.strokeStyle = "#164e63";
        hudCtx.lineWidth = 1.2;
        hudCtx.beginPath();
        hudCtx.roundRect(bx, by, Math.max(4, barW - 4), bh, 2);
        hudCtx.fill();
        hudCtx.stroke();
      });

      // Data particles
      for (let i = 0; i < 16; i++) {
        const t = (nowSec * 0.55 + i * 0.17) % 1;
        const angle = i * 1.25 + nowSec * 1.15;
        const radius = 0.24 + 0.50 * Math.sin(i * 2.1);
        const pt = project3D(Math.cos(angle) * radius, 0.96 + t * 1.48, Math.sin(angle) * radius);
        hudCtx.fillStyle = i % 3 === 0 ? "#f7dc6f" : "#a5f3fc";
        hudCtx.globalAlpha = (1 - t) * 0.9;
        hudCtx.beginPath();
        hudCtx.arc(pt.sx, pt.sy, 2.2 * sRef.current.zoom, 0, Math.PI * 2);
        hudCtx.fill();
      }

      hudCtx.restore();
    };

    // Render Overhead Name Badges Above 3D Characters
    const renderCharacterBadges = (badges, nowSec) => {
      hudCtx.save();
      hudCtx.font = '900 9px "Inter", monospace, sans-serif';
      hudCtx.textAlign = "center";
      hudCtx.textBaseline = "middle";

      for (const b of badges) {
        const badgeY = b.sy - 8;
        const tw = hudCtx.measureText(b.label).width;
        const bw = tw + 12;
        const bh = 16;

        hudCtx.fillStyle = b.isManager ? "#1e293b" : b.isWorking ? "#0891b2" : b.isDone ? "#059669" : "rgba(255, 255, 255, 0.92)";
        hudCtx.strokeStyle = b.isManager ? "#fbbf24" : INK;
        hudCtx.lineWidth = 1.5;
        hudCtx.beginPath();
        hudCtx.roundRect(b.sx - bw * 0.5, badgeY - bh * 0.5, bw, bh, 4);
        hudCtx.fill();
        hudCtx.stroke();

        hudCtx.fillStyle = b.isManager ? "#fbbf24" : (b.isWorking || b.isDone) ? "#ffffff" : INK;
        hudCtx.fillText(b.label, b.sx, badgeY + 0.5);

        if (b.isWorking) {
          const qmY = badgeY - 15 + Math.sin(nowSec * 6) * 3;
          hudCtx.font = '900 15px "Inter", sans-serif';
          hudCtx.fillStyle = "#c084fc";
          hudCtx.strokeStyle = INK;
          hudCtx.lineWidth = 2.5;
          hudCtx.strokeText("?", b.sx, qmY);
          hudCtx.fillText("?", b.sx, qmY);
          hudCtx.font = '900 9px "Inter", monospace, sans-serif';
        }
      }

      hudCtx.restore();
    };

    // Render Floating Room Callouts on HUD Overlay Canvas
    const renderCallouts = () => {
      if (!sRef.current.showLabels) return;

      hudCtx.save();
      hudCtx.font = '800 10px "Inter", system-ui, sans-serif';
      hudCtx.textAlign = "center";
      hudCtx.textBaseline = "middle";

      for (const anchor of sRef.current.calloutAnchors) {
        const isSel = sRef.current.selectedId === anchor.id;
        const text = anchor.label;
        const padX = 8;
        const w = hudCtx.measureText(text).width + padX * 2;
        const h = 19;
        const x = anchor.sx - w * 0.5;
        const y = anchor.sy - 26;

        hudCtx.strokeStyle = isSel ? "#47e6e8" : INK;
        hudCtx.lineWidth = 1.6;
        hudCtx.beginPath();
        hudCtx.moveTo(anchor.sx, y + h);
        hudCtx.lineTo(anchor.sx, anchor.sy - 8);
        hudCtx.stroke();

        hudCtx.fillStyle = isSel ? "#a95b4a" : "rgba(250, 245, 232, 0.94)";
        hudCtx.strokeStyle = INK;
        hudCtx.lineWidth = 1.6;
        hudCtx.beginPath();
        hudCtx.roundRect(x, y, w, h, 6);
        hudCtx.fill();
        hudCtx.stroke();

        hudCtx.fillStyle = isSel ? "#faf5e8" : INK;
        hudCtx.fillText(text, anchor.sx, y + h * 0.5 + 0.5);
      }

      hudCtx.restore();
    };

    const render = (ts) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameMs) / 1000));
      lastFrameMs = ts;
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
      const angleStr = `Yaw ${yawDeg < 0 ? yawDeg + 360 : yawDeg}° • Pitch ${pitchDeg}°`;
      if (angleStr !== lastAngleStr) {
        lastAngleStr = angleStr;
        setAngleReadout(angleStr);
      }

      ctx.clearRect(0, 0, sRef.current.width, sRef.current.height);
      hudCtx.clearRect(0, 0, sRef.current.width, sRef.current.height);

      renderArchitecture(nowSec);
      renderInterior(nowSec);
      const badges = updateCharactersAndThree(nowSec, dt);
      renderHologram(nowSec);
      renderCharacterBadges(badges, nowSec);
      renderCallouts();

      animRef.current = requestAnimationFrame(render);
    };

    sRef.current.renderer = renderer;
    animRef.current = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animRef.current);
      sRef.current.renderer = null;
      Object.values(charModels).forEach((m) => m.dispose());
      dossier3d.dispose();
      occluderGeos.forEach((g) => g.dispose());
      occluderMat.dispose();
      renderer.dispose();
    };
  }, []);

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

      if (hudCanvasRef.current) {
        hudCanvasRef.current.width = Math.floor(w * dpr);
        hudCanvasRef.current.height = Math.floor(h * dpr);
        const hCtx = hudCanvasRef.current.getContext('2d');
        hCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      if (sRef.current.renderer) {
        sRef.current.renderer.setPixelRatio(dpr);
        sRef.current.renderer.setSize(w, h, false);
      }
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
              Three.js 3D Crew &amp; Articulated Motion • Orthographic Depth Sync • Drag to Orbit • Scroll to Zoom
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

      {/* Main 3D Canvas Stage with Three.js Character Layer & HUD Overlay */}
      <div ref={containerRef} className="relative w-full h-[580px] bg-[#4F5358] overflow-hidden select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onWheel={handleWheel}
          className="w-full h-full block cursor-grab active:cursor-grabbing touch-none"
        />
        <canvas
          ref={threeCanvasRef}
          className="absolute inset-0 w-full h-full block pointer-events-none z-[5]"
        />
        <canvas
          ref={hudCanvasRef}
          className="absolute inset-0 w-full h-full block pointer-events-none z-[10]"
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

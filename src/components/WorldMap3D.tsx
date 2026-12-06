import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  MapPin,
  Navigation,
  AlertTriangle,
  CheckCircle2,
  X,
  Compass,
  Route,
  Car,
  Crosshair,
  Building2,
  Search,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Layers,
} from 'lucide-react';
import { INSTITUTION_ASSETS } from '../data/institutionAssets';
import { SPECTRUM_BRANCHES, WORLDS, getWorldConfig } from '../data/krishnaData';
import { audioEngine } from '../game/audioEngine';
import {
  CITY_HALF_EXTENT_X,
  CITY_HALF_EXTENT_Z,
  CITY_SERVICES,
  CITY_ZONE_REGIONS,
  cityUnitsToRealKm,
  FRIEND_HOUSES,
  getAllInstitutionAnchors,
  getFuelStationLocations,
  GODAVARI_RIVER_WIDTH,
  GODAVARI_RIVER_Z,
  NASHIK_JUNCTIONS,
  URBAN_COMMERCIAL_STRIPS,
  VILLAGE_LANDMARKS,
} from '../game/nashikCityCoords';
import { computeCityGpsRoute, getNashikRoadNetwork } from '../game/roadNetwork';
import { GameProgressState, SpectrumBranchId, WorldId } from '../types/game';

interface WorldMap3DProps {
  progress: GameProgressState;
  onSetGpsTarget: (worldId: WorldId) => void;
  onTravelToWorld: (worldId: WorldId) => void;
  onUpdateSpectrumBranch: (branchId: SpectrumBranchId, customAddress: string) => void;
  onUpdateBcsAddress: (address: string) => void;
  onClose: () => void;
}

type PlaceCategory =
  | 'institution'
  | 'hospital'
  | 'fuel'
  | 'police'
  | 'garage'
  | 'civic'
  | 'village'
  | 'friend_house';

type FilterTabId =
  | 'all'
  | 'institution'
  | 'hospital'
  | 'fuel'
  | 'police'
  | 'garage'
  | 'village'
  | 'friend_house';

interface MapPlaceItem {
  id: string;
  name: string;
  shortName: string;
  mapBadge: string;
  category: PlaceCategory;
  categoryLabel: string;
  cityX: number;
  cityZ: number;
  worldId: WorldId;
  address: string;
  lat: number;
  lon: number;
  accentColor: string;
  description: string;
  verificationStatus: 'verified_osm' | 'branch_confirmation_needed' | 'layout_confirmation_needed';
  verificationNote: string;
  institutionAssetId?: string;
}

const MAP_SCALE = 1 / 17;

function cityToMap(x: number, z: number): [number, number] {
  return [x * MAP_SCALE, z * MAP_SCALE];
}

function cityXYToApproxLatLon(cx: number, cz: number): { lat: number; lon: number } {
  const lat = 19.9923 - (cz - NASHIK_JUNCTIONS.dwarkaCircle[1]) * 0.000145;
  const lon = 73.8027 + (cx - NASHIK_JUNCTIONS.dwarkaCircle[0]) * 0.000155;
  return { lat, lon };
}

export const WorldMap3D: React.FC<WorldMap3DProps> = ({
  progress,
  onSetGpsTarget,
  onTravelToWorld,
  onUpdateSpectrumBranch,
  onUpdateBcsAddress,
  onClose,
}) => {
  const [mapMode, setMapMode] = useState<'2d' | '3d'>('2d');
  const [filterTab, setFilterTab] = useState<FilterTabId>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // 2D Interactive Pan/Zoom State
  const map2dCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const view2dRef = useRef<{ centerX: number; centerZ: number; pxPerUnit: number }>({
    centerX: 25,
    centerZ: 55,
    pxPerUnit: 0.56,
  });
  const [zoomVersion, setZoomVersion] = useState(0);
  const drag2dRef = useRef<{ active: boolean; moved: boolean; lastX: number; lastY: number }>({
    active: false,
    moved: false,
    lastX: 0,
    lastY: 0,
  });
  const hitTargets2dRef = useRef<Array<{ id: string; sx: number; sy: number; r: number }>>([]);

  // 3D Map Host Ref
  const canvasHost3dRef = useRef<HTMLDivElement | null>(null);
  const focusTarget3dRef = useRef<{ x: number; z: number } | null>(null);

  const activeBranch = useMemo(
    () =>
      SPECTRUM_BRANCHES.find((b) => b.id === progress.editableConfig.spectrumBranchId) ??
      SPECTRUM_BRANCHES[0],
    [progress.editableConfig.spectrumBranchId]
  );

  const anchors = useMemo(
    () => getAllInstitutionAnchors(progress.editableConfig.spectrumBranchId),
    [progress.editableConfig.spectrumBranchId]
  );

  const places: MapPlaceItem[] = useMemo(() => {
    const items: MapPlaceItem[] = [];

    const nearestWorldId = (sx: number, sz: number): WorldId => {
      let bestId: WorldId = 1;
      let bestDist = Infinity;
      for (const wd of WORLDS) {
        const anchor = anchors[wd.id];
        const d = Math.hypot(anchor.x - sx, anchor.z - sz);
        if (d < bestDist) {
          bestDist = d;
          bestId = wd.id;
        }
      }
      return bestId;
    };

    // 1. All 8 Schools & Colleges
    for (const inst of INSTITUTION_ASSETS) {
      const a = anchors[inst.worldId];
      const worldCfg = getWorldConfig(inst.worldId);
      const bx = a.x + inst.anchorOffset[0];
      const bz = a.z + inst.anchorOffset[1];
      let addr = inst.address;
      let lat = worldCfg.geo.lat;
      let lon = worldCfg.geo.lon;
      let verStatus = worldCfg.geo.verificationStatus;
      let verNote = worldCfg.geo.verificationNote;

      if (inst.id === 'spectrum') {
        lat = activeBranch.lat;
        lon = activeBranch.lon;
        addr = progress.editableConfig.spectrumCustomAddress.trim() || activeBranch.address;
        verStatus =
          progress.editableConfig.spectrumBranchId === 'pending' &&
          !progress.editableConfig.spectrumCustomAddress.trim()
            ? 'branch_confirmation_needed'
            : 'verified_osm';
        verNote = activeBranch.verifiedNote;
      } else if (inst.id === 'bcs-college') {
        const customBcs = progress.editableConfig.bcsCollegeNameAndAddress.trim();
        addr = customBcs || worldCfg.geo.address;
        verStatus = customBcs ? 'verified_osm' : 'branch_confirmation_needed';
      } else if (inst.id === 'matoshri-nursing') {
        lat = 20.0088;
        lon = 73.9082;
        verStatus = 'layout_confirmation_needed';
        verNote = 'Located on shared Matoshri Eklahareshivar Campus (West Wing).';
      } else if (inst.id === 'matoshri-pharmacy') {
        lat = 20.0088;
        lon = 73.9094;
        verStatus = 'layout_confirmation_needed';
        verNote = 'Located on shared Matoshri Eklahareshivar Campus (East Wing).';
      }

      items.push({
        id: `inst_${inst.id}`,
        name: inst.name,
        shortName: inst.shortName,
        mapBadge: 'SCHOOL',
        category: 'institution',
        categoryLabel: `${worldCfg.chapterLabel} · ${inst.eraLabel}`,
        cityX: bx,
        cityZ: bz,
        worldId: inst.worldId,
        address: addr,
        lat,
        lon,
        accentColor: inst.spec.accentHex,
        description: inst.architecturalBasis,
        verificationStatus: verStatus,
        verificationNote: verNote,
        institutionAssetId: inst.id,
      });
    }

    // 2. Hospitals
    for (const h of CITY_SERVICES.hospitals) {
      const approx = cityXYToApproxLatLon(h.x, h.z);
      items.push({
        id: `svc_${h.id}`,
        name: h.name,
        shortName: h.name.replace('Nashik City ', ''),
        mapBadge: 'HOSPITAL',
        category: 'hospital',
        categoryLabel: 'Hospital & Medical Recovery',
        cityX: h.x,
        cityZ: h.z,
        worldId: nearestWorldId(h.x, h.z),
        address: `${h.subtitle}, Nashik`,
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#ef4444',
        description: 'Open-world hospital that restores 100% health and stamina when visited.',
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Gameplay civic hospital facility.',
      });
    }

    // 3. Petrol Pumps & EV Stations
    const fuelNames = [
      'Dwarka Petrol & EV Pump',
      'NH-60 Ozar Petrol Pump',
      'Eklahareshivar Petrol Pump',
      'Jail Road Petrol Pump',
    ];
    getFuelStationLocations(progress.editableConfig.spectrumBranchId).forEach(([fx, fz], idx) => {
      const approx = cityXYToApproxLatLon(fx, fz);
      items.push({
        id: `svc_fuel_${idx}`,
        name: fuelNames[idx] ?? `Petrol Pump ${idx + 1}`,
        shortName: fuelNames[idx] ?? `Petrol ${idx + 1}`,
        mapBadge: 'PETROL',
        category: 'fuel',
        categoryLabel: 'Petrol Pump & EV Recharge',
        cityX: fx,
        cityZ: fz,
        worldId: idx === 1 ? 4 : idx === 2 ? 6 : 1,
        address: 'Nashik Highway Service Forecourt',
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#06b6d4',
        description: 'Drive onto the forecourt to automatically refill petrol and repair light scratches.',
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Gameplay roadside petrol pump.',
      });
    });

    // 4. Police Stations
    for (const p of CITY_SERVICES.policeStations) {
      const approx = cityXYToApproxLatLon(p.x, p.z);
      items.push({
        id: `svc_${p.id}`,
        name: p.name,
        shortName: p.name,
        mapBadge: 'POLICE',
        category: 'police',
        categoryLabel: 'Police Station & Traffic HQ',
        cityX: p.x,
        cityZ: p.z,
        worldId: nearestWorldId(p.x, p.z),
        address: `${p.subtitle}, Nashik`,
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#3b82f6',
        description: 'Traffic police station where fines and active wanted alerts can be cleared.',
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Gameplay police station.',
      });
    }

    // 5. Auto Garages
    for (const g of CITY_SERVICES.garages) {
      const approx = cityXYToApproxLatLon(g.x, g.z);
      items.push({
        id: `svc_${g.id}`,
        name: g.name,
        shortName: g.name.split(' &')[0],
        mapBadge: 'GARAGE',
        category: 'garage',
        categoryLabel: 'Vehicle Garage & Respray',
        cityX: g.x,
        cityZ: g.z,
        worldId: g.worldId,
        address: `${g.subtitle}, Nashik`,
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#f97316',
        description: 'Repair vehicle damage, repaint car, or switch between available city vehicles.',
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Gameplay automotive garage.',
      });
    }

    // 6. Bus Stops, Markets, Urban Commercial Strips, Parks & Dwarka Circle
    items.push({
      id: 'svc_dwarka_circle',
      name: 'Dwarka Circle Junction',
      shortName: 'Dwarka Circle',
      mapBadge: 'HUB',
      category: 'civic',
      categoryLabel: 'Central Nashik Roundabout',
      cityX: NASHIK_JUNCTIONS.dwarkaCircle[0],
      cityZ: NASHIK_JUNCTIONS.dwarkaCircle[1],
      worldId: 1,
      address: 'NH-60 & Nashik–Pune Hwy Intersection, Nashik',
      lat: 19.9923,
      lon: 73.8027,
      accentColor: '#f59e0b',
      description: 'Central Nashik roundabout connecting Jail Road, Wadala, Gangapur Rd, NH-60, and Eklahareshivar.',
      verificationStatus: 'verified_osm',
      verificationNote: 'Verified Nashik landmark hub.',
    });

    for (const b of CITY_SERVICES.busStops) {
      const approx = cityXYToApproxLatLon(b.x, b.z);
      items.push({
        id: `svc_${b.id}`,
        name: b.label,
        shortName: b.label.replace(' City Bus Stand', ' Bus').replace(' Bus & Auto Stop', ' Bus Stop'),
        mapBadge: 'BUS STOP',
        category: 'civic',
        categoryLabel: 'Bus Stand & Auto Rickshaw Hub',
        cityX: b.x,
        cityZ: b.z,
        worldId: b.worldId,
        address: 'Nashik City Transit Corridor',
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#eab308',
        description: 'Board a city bus for fast campus transit or meet auto rickshaws.',
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Gameplay transit bus stop.',
      });
    }

    for (const m of CITY_SERVICES.markets) {
      const approx = cityXYToApproxLatLon(m.x, m.z);
      items.push({
        id: `svc_${m.id}`,
        name: m.name,
        shortName: m.name.split(' &')[0],
        mapBadge: 'MARKET',
        category: 'civic',
        categoryLabel: 'Market, Dhaba & Refreshments',
        cityX: m.x,
        cityZ: m.z,
        worldId: nearestWorldId(m.x, m.z),
        address: `${m.subtitle}, Nashik`,
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#ec4899',
        description: 'Visit city markets and highway dhabas to restore health and stamina.',
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Gameplay commercial bazaar / dhaba.',
      });
    }

    for (const uc of URBAN_COMMERCIAL_STRIPS) {
      const approx = cityXYToApproxLatLon(uc.x, uc.z);
      items.push({
        id: `urban_${uc.id}`,
        name: uc.name,
        shortName: uc.name,
        mapBadge: 'SHOPS',
        category: 'civic',
        categoryLabel: 'Urban Commercial Arcade',
        cityX: uc.x,
        cityZ: uc.z,
        worldId: nearestWorldId(uc.x, uc.z),
        address: `${uc.shopA} & ${uc.shopB}`,
        lat: approx.lat,
        lon: approx.lon,
        accentColor: uc.accentHex,
        description: `Bustling urban Nashik shopfront complex featuring ${uc.shopA} and ${uc.shopB}.`,
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Representative urban Nashik commercial plaza.',
      });
    }

    for (const pk of CITY_SERVICES.parks) {
      const approx = cityXYToApproxLatLon(pk.x, pk.z);
      items.push({
        id: `svc_${pk.id}`,
        name: pk.name,
        shortName: pk.name.split(' &')[0],
        mapBadge: 'PARK',
        category: 'civic',
        categoryLabel: 'Public Park & Training Ground',
        cityX: pk.x,
        cityZ: pk.z,
        worldId: nearestWorldId(pk.x, pk.z),
        address: 'Nashik Public Green Zone',
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#10b981',
        description: 'Open green square and riverside sparring ground.',
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Gameplay green space.',
      });
    }

    // 7. Village Settlements & Rural Areas
    for (const vl of VILLAGE_LANDMARKS) {
      const approx = cityXYToApproxLatLon(vl.x, vl.z);
      items.push({
        id: vl.id,
        name: vl.name,
        shortName: vl.name.split(' Chowk')[0].split(' Farmstead')[0],
        mapBadge: 'VILLAGE',
        category: 'village',
        categoryLabel: 'Rural Village & Agricultural Zone',
        cityX: vl.x,
        cityZ: vl.z,
        worldId: nearestWorldId(vl.x, vl.z),
        address: `${vl.subtitle}, Nashik District`,
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#84cc16',
        description: `Rural Nashik village area with tiled cottages, banyan tree ota chowk, ${vl.hasTemple ? 'village mandir, ' : ''}${vl.hasWaterTank ? 'gram water tank, ' : ''}and surrounding crop/vineyard fields.`,
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Representative Nashik rural village settlement.',
      });
    }

    // 8. All 7 Friend Houses
    for (const fh of FRIEND_HOUSES) {
      const approx = cityXYToApproxLatLon(fh.cityX, fh.cityZ);
      items.push({
        id: `house_${fh.id}`,
        name: `${fh.friendName}’s House`,
        shortName: `${fh.friendName} House`,
        mapBadge: 'FRIEND',
        category: 'friend_house',
        categoryLabel: `${fh.eraLabel} Residence`,
        cityX: fh.cityX,
        cityZ: fh.cityZ,
        worldId: fh.nearestWorldId,
        address: `${fh.neighborhoodLabel}, Nashik`,
        lat: approx.lat,
        lon: approx.lon,
        accentColor: '#f59e0b',
        description: `Fictional open-world residence near World ${fh.nearestWorldId}. ${fh.interiorNote}`,
        verificationStatus: 'layout_confirmation_needed',
        verificationNote: 'Fictional open-world residence placed along the Nashik residential loop.',
      });
    }

    return items;
  }, [anchors, activeBranch, progress.editableConfig]);

  const initialPlaceId = useMemo(() => {
    const match = places.find(
      (p) => p.category === 'institution' && p.worldId === (progress.activeGpsTargetId || progress.currentWorld)
    );
    return match?.id ?? places[0].id;
  }, [places, progress.activeGpsTargetId, progress.currentWorld]);

  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(initialPlaceId);

  const selectedPlace = useMemo(
    () => places.find((p) => p.id === selectedPlaceId) ?? places[0],
    [places, selectedPlaceId]
  );

  const filteredPlaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return places.filter((p) => {
      if (filterTab !== 'all') {
        if (filterTab === 'garage') {
          if (p.category !== 'garage' && p.category !== 'civic') return false;
        } else if (p.category !== filterTab) {
          return false;
        }
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.shortName.toLowerCase().includes(q) ||
        p.mapBadge.toLowerCase().includes(q) ||
        p.categoryLabel.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    });
  }, [places, filterTab, searchQuery]);

  const selectedInstitutionAsset = useMemo(
    () =>
      selectedPlace.institutionAssetId
        ? INSTITUTION_ASSETS.find((a) => a.id === selectedPlace.institutionAssetId) ?? null
        : null,
    [selectedPlace]
  );

  const distanceToSelectedKm = useMemo(() => {
    const src = progress.isDriving ? progress.carPosition : progress.playerPosition;
    if (selectedPlace.category === 'institution') {
      const pts = computeCityGpsRoute(
        src[0],
        src[2],
        selectedPlace.worldId,
        progress.editableConfig.spectrumBranchId
      );
      if (pts.length >= 2) {
        let units = 0;
        for (let i = 0; i < pts.length - 1; i++) {
          units += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        }
        return cityUnitsToRealKm(units);
      }
    }
    return cityUnitsToRealKm(Math.hypot(selectedPlace.cityX - src[0], selectedPlace.cityZ - src[2]));
  }, [progress.isDriving, progress.carPosition, progress.playerPosition, progress.editableConfig.spectrumBranchId, selectedPlace]);

  const focusMapOn = (wx: number, wz: number, targetZoom?: number) => {
    if (mapMode === '2d') {
      view2dRef.current.centerX = wx;
      view2dRef.current.centerZ = wz;
      if (targetZoom) view2dRef.current.pxPerUnit = targetZoom;
      setZoomVersion((v) => v + 1);
    } else {
      focusTarget3dRef.current = { x: wx, z: wz };
    }
  };

  // =========================================================================
  // 2D LABELED GOOGLE-MAPS-STYLE NASHIK CITY & VILLAGE CANVAS
  // =========================================================================
  useEffect(() => {
    if (mapMode !== '2d') return;
    const canvas = map2dCanvasRef.current;
    if (!canvas) return;

    const draw2dMap = () => {
      const parent = canvas.parentElement;
      const cssW = parent?.clientWidth || 720;
      const cssH = parent?.clientHeight || 500;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      const { centerX, centerZ, pxPerUnit } = view2dRef.current;
      const toScreen = (wx: number, wz: number): [number, number] => [
        cssW / 2 + (wx - centerX) * pxPerUnit,
        cssH / 2 + (wz - centerZ) * pxPerUnit,
      ];

      // Background terrain
      ctx.fillStyle = '#0c1824';
      ctx.fillRect(0, 0, cssW, cssH);

      // Subtle map coordinate grid
      ctx.strokeStyle = 'rgba(51, 65, 85, 0.25)';
      ctx.lineWidth = 1;
      const gridStep = 100;
      for (let gx = -900; gx <= 900; gx += gridStep) {
        const [sx] = toScreen(gx, 0);
        if (sx >= 0 && sx <= cssW) {
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx, cssH);
          ctx.stroke();
        }
      }
      for (let gz = -900; gz <= 900; gz += gridStep) {
        const [, sy] = toScreen(0, gz);
        if (sy >= 0 && sy <= cssH) {
          ctx.beginPath();
          ctx.moveTo(0, sy);
          ctx.lineTo(cssW, sy);
          ctx.stroke();
        }
      }

      // 1. Shaded Urban City Districts vs Rural Village & Agricultural Greenbelts
      for (const zReg of CITY_ZONE_REGIONS) {
        const [sx, sy] = toScreen(zReg.x, zReg.z);
        const srx = zReg.rx * pxPerUnit;
        const srz = zReg.rz * pxPerUnit;

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(sx, sy, srx, srz, 0, 0, Math.PI * 2);
        if (zReg.kind === 'village') {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.10)';
          ctx.strokeStyle = 'rgba(132, 204, 22, 0.30)';
        } else if (zReg.kind === 'river') {
          ctx.fillStyle = 'rgba(6, 182, 212, 0.08)';
          ctx.strokeStyle = 'rgba(6, 182, 212, 0.25)';
        } else {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.09)';
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
        }
        ctx.fill();
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();

        // District / Village Zone Title Text
        ctx.save();
        ctx.font = `700 ${Math.max(9, Math.min(13, Math.round(11 * Math.sqrt(pxPerUnit / 0.56))))}px Inter, system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle =
          zReg.kind === 'village'
            ? 'rgba(163, 230, 53, 0.65)'
            : zReg.kind === 'river'
              ? 'rgba(103, 232, 249, 0.65)'
              : 'rgba(186, 230, 253, 0.60)';
        ctx.fillText(zReg.name, sx, sy - srz + 18);
        ctx.restore();
      }

      // 2. Godavari River Channel & Label
      const [, rTop] = toScreen(0, GODAVARI_RIVER_Z - GODAVARI_RIVER_WIDTH / 2);
      const [, rBot] = toScreen(0, GODAVARI_RIVER_Z + GODAVARI_RIVER_WIDTH / 2);
      const [mapLeft] = toScreen(-CITY_HALF_EXTENT_X, 0);
      const [mapRight] = toScreen(CITY_HALF_EXTENT_X, 0);
      ctx.fillStyle = '#075985';
      ctx.fillRect(mapLeft, Math.min(rTop, rBot), mapRight - mapLeft, Math.max(6, Math.abs(rBot - rTop)));
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mapLeft, rTop);
      ctx.lineTo(mapRight, rTop);
      ctx.moveTo(mapLeft, rBot);
      ctx.lineTo(mapRight, rBot);
      ctx.stroke();

      const [rLabelX, rLabelY] = toScreen(-80, GODAVARI_RIVER_Z);
      ctx.font = '700 10px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#bae6fd';
      ctx.textAlign = 'center';
      ctx.fillText('≈ GODAVARI RIVER ≈', rLabelX, rLabelY + 3.5);

      // 3. Roads (Casing + Asphalt Fill)
      const roads = getNashikRoadNetwork(progress.editableConfig.spectrumBranchId);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const r of roads) {
        const wPx = Math.max(2.5, r.width * pxPerUnit);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = wPx + 2.2;
        ctx.beginPath();
        r.points.forEach(([rx, rz], i) => {
          const [sx, sy] = toScreen(rx, rz);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();

        ctx.strokeStyle =
          r.roadClass === 'highway'
            ? '#eab308'
            : r.roadClass === 'bridge'
              ? '#38bdf8'
              : r.roadClass === 'arterial' || r.roadClass === 'secondary'
                ? '#94a3b8'
                : '#475569';
        ctx.lineWidth = wPx;
        ctx.beginPath();
        r.points.forEach(([rx, rz], i) => {
          const [sx, sy] = toScreen(rx, rz);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();

        if (r.hasMedian && wPx >= 5) {
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.lineWidth = Math.max(1, wPx * 0.18);
          ctx.stroke();
        }
      }

      // Street / Highway Names directly on the map
      const streetLabels: Array<{ label: string; x: number; z: number; col: string }> = [
        { label: 'NH-60 HAL OZAR HWY', x: 240, z: -292, col: '#fef08a' },
        { label: 'NASHIK–AURANGABAD HWY', x: 140, z: 242, col: '#fef08a' },
        { label: 'JAIL RD / NASHIK-PUNE RD', x: -165, z: 396, col: '#e2e8f0' },
        { label: 'WADALA / DGP NAGAR AVE', x: -372, z: 382, col: '#cbd5e1' },
        { label: 'GANGAPUR / HOLKAR RD', x: -458, z: 158, col: '#cbd5e1' },
        { label: 'DWARKA CIVIC ST', x: -215, z: 260, col: '#bae6fd' },
        { label: 'ADGAON RING RD', x: 120, z: 75, col: '#cbd5e1' },
      ];
      ctx.font = '700 9.5px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const sl of streetLabels) {
        const [lx, ly] = toScreen(sl.x, sl.z);
        if (lx < -40 || lx > cssW + 40 || ly < -20 || ly > cssH + 20) continue;
        const tw = ctx.measureText(sl.label).width + 8;
        ctx.fillStyle = 'rgba(7, 11, 18, 0.85)';
        ctx.fillRect(lx - tw / 2, ly - 7, tw, 13);
        ctx.fillStyle = sl.col;
        ctx.fillText(sl.label, lx, ly + 3);
      }

      // 4. Active GPS Route Line
      const src = progress.isDriving ? progress.carPosition : progress.playerPosition;
      const gpsPts = computeCityGpsRoute(
        src[0],
        src[2],
        progress.activeGpsTargetId || progress.currentWorld,
        progress.editableConfig.spectrumBranchId
      );
      if (gpsPts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        gpsPts.forEach(([gx, gz], i) => {
          const [sx, sy] = toScreen(gx, gz);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        });
        ctx.stroke();
        ctx.restore();
      }

      // 5. Place Markers + Crisp Readable Text Labels ("Hospital", "Petrol Pump", "Police", "School", "Village", etc.)
      const hitTargets: Array<{ id: string; sx: number; sy: number; r: number }> = [];
      const occupiedLabelBoxes: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

      const activeList = filteredPlaces;
      // Draw selected last so it's always on top
      const ordered = [...activeList].sort((a, b) =>
        a.id === selectedPlaceId ? 1 : b.id === selectedPlaceId ? -1 : a.category === 'institution' ? 1 : -1
      );

      for (const pl of ordered) {
        const [sx, sy] = toScreen(pl.cityX, pl.cityZ);
        if (sx < -40 || sx > cssW + 40 || sy < -40 || sy > cssH + 40) continue;

        const isSel = pl.id === selectedPlaceId;
        const radius = isSel ? 9 : pl.category === 'institution' ? 7 : 5.5;
        hitTargets.push({ id: pl.id, sx, sy, r: Math.max(12, radius + 6) });

        // Outer ring + colored pin circle
        ctx.beginPath();
        ctx.arc(sx, sy, radius + (isSel ? 4 : 1.5), 0, Math.PI * 2);
        ctx.fillStyle = isSel ? 'rgba(52, 211, 153, 0.35)' : 'rgba(9, 15, 26, 0.85)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fillStyle = pl.accentColor;
        ctx.fill();
        ctx.lineWidth = isSel ? 2.2 : 1.3;
        ctx.strokeStyle = isSel ? '#ffffff' : '#090f1a';
        ctx.stroke();

        // Symbol inside marker
        ctx.fillStyle = '#090f1a';
        ctx.font = '800 8.5px Inter, system-ui, sans-serif';
        ctx.textAlign = 'center';
        const glyph =
          pl.category === 'hospital'
            ? '+'
            : pl.category === 'fuel'
              ? 'P'
              : pl.category === 'police'
                ? '★'
                : pl.category === 'garage'
                  ? 'G'
                  : pl.category === 'village'
                    ? 'V'
                    : pl.category === 'institution'
                      ? `${pl.worldId}`
                      : '•';
        ctx.fillText(glyph, sx, sy + 3);

        // Readable Place Name Label with collision-aware spacing (always shown for selected, institutions, hospitals, fuel, police, villages; and all when zoomed in)
        const labelText =
          pl.category === 'hospital' || pl.category === 'fuel' || pl.category === 'police' || pl.category === 'garage'
            ? `${pl.mapBadge}: ${pl.shortName}`
            : pl.category === 'village'
              ? `VILLAGE: ${pl.shortName}`
              : pl.shortName;

        ctx.font = isSel ? '700 11px Inter, system-ui, sans-serif' : '600 10px Inter, system-ui, sans-serif';
        const textW = ctx.measureText(labelText).width;
        const boxW = textW + 10;
        const boxH = 16;
        const boxX = sx + radius + 5;
        const boxY = sy - boxH / 2;

        const overlaps =
          !isSel &&
          pxPerUnit < 1.1 &&
          occupiedLabelBoxes.some(
            (b) => !(boxX + boxW < b.x1 || boxX > b.x2 || boxY + boxH < b.y1 || boxY > b.y2)
          );

        if (!overlaps) {
          occupiedLabelBoxes.push({ x1: boxX - 2, y1: boxY - 2, x2: boxX + boxW + 2, y2: boxY + boxH + 2 });

          ctx.fillStyle = isSel ? '#064e3b' : 'rgba(9, 15, 26, 0.90)';
          ctx.strokeStyle = isSel ? '#34d399' : pl.accentColor;
          ctx.lineWidth = isSel ? 1.5 : 0.9;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, boxW, boxH, 3);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = isSel ? '#ecfdf5' : '#f1f5f9';
          ctx.textAlign = 'left';
          ctx.fillText(labelText, boxX + 5, sy + 3.5);
        }
      }
      hitTargets2dRef.current = hitTargets;

      // 6. Selected Pin Floating Callout ("This place is here")
      {
        const [px, py] = toScreen(selectedPlace.cityX, selectedPlace.cityZ);
        if (px >= -20 && px <= cssW + 20 && py >= -20 && py <= cssH + 20) {
          ctx.fillStyle = '#34d399';
          ctx.beginPath();
          ctx.moveTo(px, py - 12);
          ctx.lineTo(px - 6, py - 24);
          ctx.lineTo(px + 6, py - 24);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 7. Personal Car & Live Player Marker
      const [carX, carY] = toScreen(progress.carPosition[0], progress.carPosition[2]);
      ctx.save();
      ctx.translate(carX, carY);
      ctx.rotate(-progress.carYaw);
      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.fillRect(-4.5, -7, 9, 14);
      ctx.strokeRect(-4.5, -7, 9, 14);
      ctx.restore();

      const [plX, plY] = toScreen(progress.playerPosition[0], progress.playerPosition[2]);
      ctx.save();
      ctx.translate(plX, plY);
      ctx.rotate(-progress.playerYaw);
      ctx.fillStyle = '#22c55e';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(6, 6);
      ctx.lineTo(-6, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.font = '700 10px Inter, system-ui, sans-serif';
      ctx.fillStyle = '#4ade80';
      ctx.textAlign = 'center';
      ctx.fillText('YOU', plX, plY + 17);

      ctx.restore();
    };

    draw2dMap();
    const onResize = () => draw2dMap();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [
    mapMode,
    filteredPlaces,
    selectedPlaceId,
    selectedPlace.cityX,
    selectedPlace.cityZ,
    progress.activeGpsTargetId,
    progress.currentWorld,
    progress.carPosition,
    progress.carYaw,
    progress.playerPosition,
    progress.playerYaw,
    progress.editableConfig.spectrumBranchId,
    progress.isDriving,
    zoomVersion,
  ]);

  // =========================================================================
  // 3D CITY VIEW (Optional Toggle)
  // =========================================================================
  useEffect(() => {
    if (mapMode !== '3d') return;
    const container = canvasHost3dRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 480;

    const renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#09131f');
    scene.fog = new THREE.FogExp2('#09131f', 0.005);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.5, 340);
    camera.position.set(0, 56, 64);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.09;
    controls.minDistance = 14;
    controls.maxDistance = 128;
    controls.maxPolarAngle = Math.PI * 0.45;
    controls.target.set(0, 0, 2);

    const hemi = new THREE.HemisphereLight(0xbae6fd, 0x1e293b, 1.2);
    const dir = new THREE.DirectionalLight(0xfff7ed, 1.4);
    dir.position.set(28, 44, 24);
    scene.add(hemi, dir);

    const basePlane = new THREE.Mesh(
      new THREE.PlaneGeometry(144, 128),
      new THREE.MeshStandardMaterial({ color: 0x111f30, roughness: 0.92, metalness: 0.06 })
    );
    basePlane.rotation.x = -Math.PI / 2;
    scene.add(basePlane);

    const grid = new THREE.GridHelper(138, 42, 0x1e3a5f, 0x152538);
    grid.position.y = 0.04;
    scene.add(grid);

    const riverZ = GODAVARI_RIVER_Z * MAP_SCALE;
    const riverMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(138, Math.max(1.8, GODAVARI_RIVER_WIDTH * MAP_SCALE)),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.45 })
    );
    riverMesh.rotation.x = -Math.PI / 2;
    riverMesh.position.set(0, 0.08, riverZ);
    scene.add(riverMesh);

    const roads = getNashikRoadNetwork(progress.editableConfig.spectrumBranchId);
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });
    for (const r of roads) {
      const pts = r.points.map(([rx, rz]) => {
        const [mx, mz] = cityToMap(rx, rz);
        return new THREE.Vector3(mx, 0.14, mz);
      });
      if (pts.length === 2) {
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.LineCurve3(pts[0], pts[1]), 4, r.width >= 14 ? 0.36 : 0.24, 6, false),
          roadMat
        );
        tube.scale.y = 0.25;
        scene.add(tube);
      }
    }

    const src = progress.isDriving ? progress.carPosition : progress.playerPosition;
    const gpsWaypoints = computeCityGpsRoute(
      src[0],
      src[2],
      progress.activeGpsTargetId || progress.currentWorld,
      progress.editableConfig.spectrumBranchId
    );
    if (gpsWaypoints.length >= 2) {
      const gpsPts = gpsWaypoints.map(([gx, gz]) => {
        const [mx, mz] = cityToMap(gx, gz);
        return new THREE.Vector3(mx, 0.42, mz);
      });
      const gpsMesh = new THREE.Mesh(
        new THREE.TubeGeometry(new THREE.CatmullRomCurve3(gpsPts), 44, 0.22, 6, false),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
      );
      scene.add(gpsMesh);
    }

    const clickableMeshes: Array<{ placeId: string; obj: THREE.Object3D }> = [];
    const beacons: THREE.Mesh[] = [];

    for (const pl of filteredPlaces) {
      const [mx, mz] = cityToMap(pl.cityX, pl.cityZ);
      const isSelected = pl.id === selectedPlaceId;
      const g = new THREE.Group();
      g.position.set(mx, 0, mz);

      if (pl.category === 'institution') {
        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(isSelected ? 1.85 : 1.35, isSelected ? 2.05 : 1.5, 0.32, 20),
          new THREE.MeshStandardMaterial({
            color: pl.accentColor,
            emissive: isSelected ? pl.accentColor : '#000000',
            emissiveIntensity: isSelected ? 0.65 : 0.2,
          })
        );
        pad.position.y = 0.16;
        const b = new THREE.Mesh(
          new THREE.BoxGeometry(1.5, 1.6, 1.1),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0 })
        );
        b.position.y = 1.0;
        const beacon = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.55, 0),
          new THREE.MeshStandardMaterial({
            color: pl.accentColor,
            emissive: pl.accentColor,
            emissiveIntensity: 0.85,
          })
        );
        beacon.position.y = 2.9;
        g.add(pad, b, beacon);
        beacons.push(beacon);
      } else {
        const marker = new THREE.Mesh(
          pl.category === 'fuel'
            ? new THREE.CylinderGeometry(0.45, 0.45, 0.9, 10)
            : new THREE.BoxGeometry(0.95, 0.8, 0.95),
          new THREE.MeshStandardMaterial({
            color: pl.accentColor,
            emissive: isSelected ? pl.accentColor : '#000000',
            emissiveIntensity: isSelected ? 0.75 : 0.25,
          })
        );
        marker.position.y = 0.48;
        g.add(marker);
      }

      scene.add(g);
      clickableMeshes.push({ placeId: pl.id, obj: g });
    }

    const [selMX, selMZ] = cityToMap(selectedPlace.cityX, selectedPlace.cityZ);
    const activePin = new THREE.Group();
    activePin.position.set(selMX, 0, selMZ);
    const pinShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 5.2, 10),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.9 })
    );
    pinShaft.position.y = 2.6;
    const pinTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.75, 1.6, 12),
      new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.9 })
    );
    pinTip.rotation.x = Math.PI;
    pinTip.position.y = 5.6;
    activePin.add(pinShaft, pinTip);
    scene.add(activePin);

    const [pMX, pMZ] = cityToMap(progress.playerPosition[0], progress.playerPosition[2]);
    const playerPin = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x4ade80, emissiveIntensity: 0.9 })
    );
    playerPin.position.set(pMX, 0.85, pMZ);
    scene.add(playerPin);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      for (const item of clickableMeshes) {
        if (raycaster.intersectObject(item.obj, true).length > 0) {
          audioEngine.playUiClick();
          setSelectedPlaceId(item.placeId);
          break;
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    const animate = () => {
      if (disposed) return;
      const t = clock.getElapsedTime();
      if (focusTarget3dRef.current) {
        const [fx, fz] = cityToMap(focusTarget3dRef.current.x, focusTarget3dRef.current.z);
        controls.target.set(fx, 0, fz);
        focusTarget3dRef.current = null;
      }
      beacons.forEach((b, idx) => {
        b.rotation.y = t * 1.4 + idx;
        b.position.y = 2.9 + Math.sin(t * 2.5 + idx) * 0.2;
      });
      pinTip.position.y = 5.6 + Math.sin(t * 3.2) * 0.25;
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        rafId = window.setTimeout(animate, 85);
      } else {
        rafId = requestAnimationFrame(animate);
      }
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          mats.forEach((mat) => mat.dispose());
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [
    mapMode,
    filteredPlaces,
    selectedPlaceId,
    selectedPlace.cityX,
    selectedPlace.cityZ,
    progress.activeGpsTargetId,
    progress.currentWorld,
    progress.carPosition,
    progress.carYaw,
    progress.playerPosition,
    progress.editableConfig.spectrumBranchId,
    progress.isDriving,
  ]);

  const unlocked = progress.unlockedWorlds.includes(selectedPlace.worldId);
  const isCurrent = selectedPlace.category === 'institution' && progress.currentWorld === selectedPlace.worldId;
  const isGpsTarget = progress.activeGpsTargetId === selectedPlace.worldId;

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/85 p-2 sm:p-4">
      <div className="flex flex-col w-full max-w-6xl h-[94dvh] rounded-xl border border-slate-700 bg-[#09101a] shadow-2xl overflow-hidden">
        {/* HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 sm:px-5 py-3 bg-[#070c14]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="w-5 h-5 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Nashik City &amp; Village Interactive Atlas
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Labeled Hospitals, Petrol Pumps, Police Stations, Garages, Schools, Colleges &amp; Rural Villages
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-700 bg-[#0b1320] p-0.5 text-xs">
              <button
                onClick={() => setMapMode('2d')}
                className={`px-2.5 py-1 rounded font-semibold transition-colors ${
                  mapMode === '2d' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                2D Labeled Map
              </button>
              <button
                onClick={() => setMapMode('3d')}
                className={`px-2.5 py-1 rounded font-semibold inline-flex items-center gap-1 transition-colors ${
                  mapMode === '3d' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                3D View
              </button>
            </div>

            <button
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" /> Close (M)
            </button>
          </div>
        </div>

        {/* MAIN SPLIT */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 min-h-0">
          <div className="lg:col-span-2 relative bg-[#070e18] min-h-[280px] overflow-hidden">
            {mapMode === '2d' ? (
              <canvas
                ref={map2dCanvasRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  drag2dRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY };
                }}
                onPointerMove={(e) => {
                  const d = drag2dRef.current;
                  if (!d.active) return;
                  const dx = e.clientX - d.lastX;
                  const dy = e.clientY - d.lastY;
                  if (Math.hypot(dx, dy) > 2) d.moved = true;
                  d.lastX = e.clientX;
                  d.lastY = e.clientY;
                  const v = view2dRef.current;
                  v.centerX -= dx / v.pxPerUnit;
                  v.centerZ -= dy / v.pxPerUnit;
                  setZoomVersion((z) => z + 1);
                }}
                onPointerUp={(e) => {
                  const d = drag2dRef.current;
                  drag2dRef.current.active = false;
                  if (d.moved) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const sx = e.clientX - rect.left;
                  const sy = e.clientY - rect.top;
                  let bestId: string | null = null;
                  let bestDist = Infinity;
                  for (const ht of hitTargets2dRef.current) {
                    const dist = Math.hypot(sx - ht.sx, sy - ht.sy);
                    if (dist <= ht.r && dist < bestDist) {
                      bestDist = dist;
                      bestId = ht.id;
                    }
                  }
                  if (bestId) {
                    audioEngine.playUiClick();
                    setSelectedPlaceId(bestId);
                  }
                }}
                onPointerCancel={() => {
                  drag2dRef.current.active = false;
                }}
                onWheel={(e) => {
                  const factor = e.deltaY < 0 ? 1.15 : 0.87;
                  view2dRef.current.pxPerUnit = Math.max(0.28, Math.min(2.6, view2dRef.current.pxPerUnit * factor));
                  setZoomVersion((z) => z + 1);
                }}
                className="w-full h-full block cursor-grab active:cursor-grabbing touch-none"
              />
            ) : (
              <div ref={canvasHost3dRef} className="w-full h-full" />
            )}

            {/* TOP OVERLAY: "This place is here" + Search & Zoom Controls */}
            <div className="absolute top-3 left-3 right-3 flex flex-wrap items-start justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto max-w-xs sm:max-w-sm rounded-lg border border-emerald-400/60 bg-[#07111a]/95 px-3.5 py-2.5 shadow-lg">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-400">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>This place is here · {selectedPlace.mapBadge}</span>
                </div>
                <div className="mt-0.5 text-sm font-bold text-white leading-tight">{selectedPlace.name}</div>
                <div className="mt-0.5 text-[11px] text-slate-300 truncate">{selectedPlace.address}</div>
                <div className="mt-1 flex items-center gap-2 text-[11px] font-mono tabular-nums text-sky-300">
                  <span>{selectedPlace.lat.toFixed(4)}°N, {selectedPlace.lon.toFixed(4)}°E</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {distanceToSelectedKm >= 1
                      ? `${distanceToSelectedKm.toFixed(2)} km away`
                      : `${Math.round(distanceToSelectedKm * 1000)} m away`}
                  </span>
                </div>
              </div>

              <div className="pointer-events-auto flex flex-col items-end gap-1.5">
                <div className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#09101a]/95 px-2.5 py-1.5 shadow-lg">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search hospital, petrol, police, village..."
                    className="w-44 sm:w-52 bg-transparent text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
                  />
                  {searchQuery && (
                    <button onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-white text-xs">
                      ✕
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums">
                  <span className="px-2 py-1 rounded bg-[#09101a]/95 border border-sky-500/40 text-sky-300 flex items-center gap-1 whitespace-nowrap">
                    <Car className="w-3.5 h-3.5" /> GPS: W{progress.activeGpsTargetId}
                  </span>
                  {mapMode === '2d' && (
                    <>
                      <button
                        onClick={() => {
                          view2dRef.current.pxPerUnit = Math.min(2.6, view2dRef.current.pxPerUnit * 1.25);
                          setZoomVersion((z) => z + 1);
                        }}
                        className="p-1.5 rounded bg-[#09101a]/95 hover:bg-slate-800 border border-slate-700 text-slate-200"
                        title="Zoom In"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          view2dRef.current.pxPerUnit = Math.max(0.28, view2dRef.current.pxPerUnit * 0.8);
                          setZoomVersion((z) => z + 1);
                        }}
                        className="p-1.5 rounded bg-[#09101a]/95 hover:bg-slate-800 border border-slate-700 text-slate-200"
                        title="Zoom Out"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => {
                          view2dRef.current = { centerX: 25, centerZ: 55, pxPerUnit: 0.56 };
                          setZoomVersion((z) => z + 1);
                        }}
                        className="p-1.5 rounded bg-[#09101a]/95 hover:bg-slate-800 border border-slate-700 text-slate-200"
                        title="Reset City View"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => focusMapOn(selectedPlace.cityX, selectedPlace.cityZ, 1.15)}
                    className="px-2 py-1 rounded bg-[#09101a]/95 hover:bg-slate-800 border border-emerald-500/50 text-emerald-300 inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Crosshair className="w-3.5 h-3.5" /> Center Pin
                  </button>
                </div>
              </div>
            </div>

            {/* BOTTOM CATEGORY FILTERS + QUICK PLACE PICKER */}
            <div className="absolute bottom-2.5 left-2.5 right-2.5 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#080f1a]/95 border border-slate-800 w-fit max-w-full">
                {(
                  [
                    { id: 'all', label: 'All Places' },
                    { id: 'institution', label: '8 Schools & Colleges' },
                    { id: 'hospital', label: 'Hospitals' },
                    { id: 'fuel', label: 'Petrol Pumps' },
                    { id: 'police', label: 'Police' },
                    { id: 'garage', label: 'Garages & Shops' },
                    { id: 'village', label: 'Villages & Farms' },
                    { id: 'friend_house', label: '7 Friends' },
                  ] as Array<{ id: FilterTabId; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => {
                      audioEngine.playUiClick();
                      setFilterTab(tab.id);
                    }}
                    className={`px-2 py-1 rounded text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      filterTab === tab.id ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                {filteredPlaces.map((pl) => {
                  const isSel = pl.id === selectedPlaceId;
                  return (
                    <button
                      key={pl.id}
                      onClick={() => {
                        audioEngine.playUiClick();
                        setSelectedPlaceId(pl.id);
                        focusMapOn(pl.cityX, pl.cityZ, 1.15);
                      }}
                      className={`px-2 py-1 rounded text-[11px] font-semibold border whitespace-nowrap transition-colors inline-flex items-center gap-1.5 ${
                        isSel
                          ? 'border-emerald-400 bg-emerald-500/20 text-white'
                          : 'border-slate-700 bg-[#09111d]/95 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: pl.accentColor }}
                      />
                      <span>{pl.shortName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT DETAILS PANEL */}
          <div className="border-t lg:border-t-0 lg:border-l border-slate-800 bg-[#0b121e] p-4 sm:p-5 overflow-y-auto space-y-4">
            <div>
              <div className="text-xs font-mono tabular-nums" style={{ color: selectedPlace.accentColor }}>
                {selectedPlace.categoryLabel}
              </div>
              <h3 className="mt-1 font-display text-xl font-bold text-white">{selectedPlace.name}</h3>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">{selectedPlace.description}</p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#070b12] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between text-sky-300 font-mono tabular-nums font-semibold">
                <span>Distance from You</span>
                <span>
                  {distanceToSelectedKm >= 1
                    ? `${distanceToSelectedKm.toFixed(2)} km`
                    : `${Math.round(distanceToSelectedKm * 1000)} m`}
                </span>
              </div>
              <div className="flex items-center gap-2 text-slate-200 font-semibold">
                <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{selectedPlace.address}</span>
              </div>
              <div className="font-mono tabular-nums text-slate-400">
                Coordinates: {selectedPlace.lat.toFixed(4)}° N, {selectedPlace.lon.toFixed(4)}° E
              </div>
              <div className="flex items-start gap-2 pt-1">
                {selectedPlace.verificationStatus === 'verified_osm' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                )}
                <span
                  className={
                    selectedPlace.verificationStatus === 'verified_osm' ? 'text-emerald-300' : 'text-amber-300'
                  }
                >
                  {selectedPlace.verificationNote}
                </span>
              </div>
            </div>

            {selectedInstitutionAsset && (
              <div className="rounded-lg border border-slate-800 bg-[#070b12] p-3.5 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-sky-300">
                  <Building2 className="w-4 h-4 shrink-0" />
                  <span>3D Model &amp; Reference Status</span>
                </div>
                <p className="text-slate-300 leading-relaxed">{selectedInstitutionAsset.provenanceNote}</p>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  Runtime GLB: {selectedInstitutionAsset.runtimeGlbUrl}
                </div>
                <div className="pt-1">
                  <div className="text-[11px] font-semibold text-amber-300 mb-1">
                    Reference photos needed for exact facade match:
                  </div>
                  <ul className="space-y-1 text-[11px] text-slate-400 list-disc pl-4">
                    {selectedInstitutionAsset.missingReferencePhotos.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {selectedPlace.worldId === 3 && selectedPlace.category === 'institution' && (
              <div className="rounded-lg border border-amber-500/35 bg-amber-500/5 p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-amber-300">Confirm Spectrum Coaching Branch (Nashik)</div>
                <select
                  value={progress.editableConfig.spectrumBranchId}
                  onChange={(e) =>
                    onUpdateSpectrumBranch(
                      e.target.value as SpectrumBranchId,
                      progress.editableConfig.spectrumCustomAddress
                    )
                  }
                  className="w-full rounded bg-[#070b12] border border-slate-700 px-2.5 py-2 text-xs text-slate-100"
                >
                  {SPECTRUM_BRANCHES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Or enter exact street address / Google Maps pin note..."
                  value={progress.editableConfig.spectrumCustomAddress}
                  onChange={(e) =>
                    onUpdateSpectrumBranch(progress.editableConfig.spectrumBranchId, e.target.value)
                  }
                  className="w-full rounded bg-[#070b12] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
            )}

            {selectedPlace.worldId === 5 && selectedPlace.category === 'institution' && (
              <div className="rounded-lg border border-purple-500/35 bg-purple-500/5 p-3.5 space-y-2">
                <div className="text-xs font-semibold text-purple-300">
                  Enter Exact BCS College Name &amp; Address
                </div>
                <input
                  type="text"
                  placeholder="Enter your 4-month BCS college name & address..."
                  value={progress.editableConfig.bcsCollegeNameAndAddress}
                  onChange={(e) => onUpdateBcsAddress(e.target.value)}
                  className="w-full rounded bg-[#070b12] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-100"
                />
              </div>
            )}

            <div className="pt-1 space-y-2">
              <button
                onClick={() => {
                  audioEngine.playUiClick();
                  onSetGpsTarget(selectedPlace.worldId);
                }}
                className={`w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-bold transition-colors ${
                  isGpsTarget
                    ? 'bg-sky-500/20 border border-sky-400 text-sky-300'
                    : 'bg-sky-500 hover:bg-sky-400 text-slate-950'
                }`}
              >
                <Route className="w-4 h-4" />
                <span>
                  {isGpsTarget
                    ? `GPS Route Active to ${selectedPlace.shortName}`
                    : `Set Driving GPS Route to ${selectedPlace.category === 'institution' ? selectedPlace.shortName : `Nearest Campus (W${selectedPlace.worldId})`}`}
                </span>
              </button>

              <button
                disabled={!unlocked || isCurrent}
                onClick={() => {
                  audioEngine.playUiClick();
                  onTravelToWorld(selectedPlace.worldId);
                }}
                className={`w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                  isCurrent
                    ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                    : unlocked
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-600'
                      : 'bg-slate-900 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Navigation className="w-4 h-4" />
                <span>
                  {isCurrent
                    ? 'Currently Inside This Campus'
                    : unlocked
                      ? `Fast Travel to World ${selectedPlace.worldId} (with Personal Car)`
                      : 'Drive Here or Unlock Chapter'}
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  db,
  handleFirestoreError,
  isVerifiedOwnerEmail,
  OperationType,
  OWNER_ADMIN_EMAIL,
  signInOwnerWithGoogle,
  signOutFirebase,
} from '../firebase';
import {
  instantiateCharacterRig,
  parseAndInspectModelBuffer,
  type ParsedModelTemplate,
} from '../engine/modelInspector';
import { isSoftwareGl } from '../engine/GameEngine';
import type { CharacterRecord, ModelFormat, ModelInspectionResult } from '../types/game';

interface OwnerAdminPanelProps {
  open: boolean;
  user: User | null;
  authReady: boolean;
  onClose: () => void;
}

interface StorageStats {
  totalBytes: number;
  fileCount: number;
  activePlayers: number;
}

export const OwnerAdminPanel: React.FC<OwnerAdminPanelProps> = ({
  open,
  user,
  authReady,
  onClose,
}) => {
  const [serverVerified, setServerVerified] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [characters, setCharacters] = useState<CharacterRecord[]>([]);
  const [storageStats, setStorageStats] = useState<StorageStats>({
    totalBytes: 0,
    fileCount: 0,
    activePlayers: 1,
  });

  // Upload & Inspector Form State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [parsedTemplate, setParsedTemplate] = useState<ParsedModelTemplate | null>(null);
  const [inspection, setInspection] = useState<ModelInspectionResult | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [accentColor, setAccentColor] = useState('#10b981');
  const [scaleCorrection, setScaleCorrection] = useState(1);
  const [rotationOffsetY, setRotationOffsetY] = useState(0);
  const [groundOffsetY, setGroundOffsetY] = useState(0);
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);

  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const previewRendererRef = useRef<THREE.WebGLRenderer | null>(null);

  const isClientOwner = Boolean(user && isVerifiedOwnerEmail(user.email, user.emailVerified));

  // Verify owner status with backend server
  useEffect(() => {
    if (!open || !authReady || !user || !isClientOwner) {
      setServerVerified(false);
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/verify', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          if (!cancelled) {
            setServerVerified(false);
            setAuthError(data.error || 'Server rejected owner authorization.');
          }
          return;
        }
        if (!cancelled) {
          setServerVerified(true);
          setAuthError(null);
        }
        const statsRes = await fetch('/api/admin/storage-stats', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (statsRes.ok && !cancelled) {
          setStorageStats(await statsRes.json());
        }
      } catch (err) {
        if (!cancelled) {
          setServerVerified(false);
          setAuthError(err instanceof Error ? err.message : 'Verification failed.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, authReady, user, isClientOwner]);

  // Subscribe to all characters (drafts + published) when owner is verified
  useEffect(() => {
    if (!open || !serverVerified) return;
    const pathStr = 'characters';
    const q = query(collection(db, pathStr), orderBy('updatedAt', 'desc'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: CharacterRecord[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as CharacterRecord);
        });
        setCharacters(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, pathStr),
    );
    return unsub;
  }, [open, serverVerified]);

  // Live 3D Inspector Preview Canvas
  useEffect(() => {
    const mount = previewMountRef.current;
    if (!open || !mount || !parsedTemplate || !inspection?.valid) return;

    const w = 240;
    const h = 240;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(w, h);
    renderer.setPixelRatio(1);
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    previewRendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b111d);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
    camera.position.set(0, 1.15, 3.2);
    camera.lookAt(0, 0.9, 0);

    scene.add(new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 1.3));
    const dir = new THREE.DirectionalLight(0xfff1d6, 1.8);
    dir.position.set(3, 5, 4);
    scene.add(dir);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(1.2, 24).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 }),
    );
    scene.add(floor);

    const rig = instantiateCharacterRig(
      parsedTemplate,
      scaleCorrection,
      rotationOffsetY,
      groundOffsetY,
      false,
    );
    scene.add(rig.root);

    let raf = 0;
    let time = 0;
    const renderPreview = () => {
      time += 0.016;
      rig.root.rotation.y = Math.sin(time * 0.7) * 0.5;
      rig.updateAnimation(0.016, {
        speed: 0,
        isGrounded: true,
        isAiming: false,
        shootRecoil: 0,
        time,
      });
      renderer.render(scene, camera);
      if (!isSoftwareGl) {
        raf = requestAnimationFrame(renderPreview);
      }
    };
    renderPreview();

    // Capture crisp JPEG thumbnail automatically
    try {
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = 160;
      thumbCanvas.height = 160;
      const tCtx = thumbCanvas.getContext('2d');
      if (tCtx) {
        tCtx.drawImage(renderer.domElement, 0, 0, 160, 160);
        setThumbnailDataUrl(thumbCanvas.toDataURL('image/jpeg', 0.78));
      }
    } catch {
      // ignore
    }

    return () => {
      cancelAnimationFrame(raf);
      rig.dispose();
      renderer.dispose();
      previewRendererRef.current = null;
    };
  }, [open, parsedTemplate, inspection, scaleCorrection, rotationOffsetY, groundOffsetY]);

  if (!open) return null;

  const refreshStats = async () => {
    if (!user) return;
    const token = await user.getIdToken();
    const res = await fetch('/api/admin/storage-stats', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) setStorageStats(await res.json());
  };

  const handleFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg('Inspecting 3D model...');
    setSelectedFile(file);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'glb' && ext !== 'gltf' && ext !== 'fbx') {
      setErrorMsg('Unsupported format. Please select a .glb, .gltf, or .fbx file.');
      setStatusMsg(null);
      setParsedTemplate(null);
      setInspection(null);
      return;
    }

    try {
      const buf = await file.arrayBuffer();
      const parsed = await parseAndInspectModelBuffer(buf, ext as ModelFormat);
      setParsedTemplate(parsed);
      setInspection(parsed.inspection);
      setScaleCorrection(parsed.inspection.recommendedScale);
      setRotationOffsetY(parsed.inspection.recommendedRotationOffsetY);
      setGroundOffsetY(parsed.inspection.recommendedGroundOffsetY);
      if (!name) {
        setName(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 48));
      }
      if (!description) {
        setDescription('Custom uploaded 3D playable character.');
      }
      setStatusMsg(parsed.inspection.compatibilityReport);
      if (!parsed.inspection.valid) {
        setErrorMsg(parsed.inspection.compatibilityReport);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to parse model file.';
      setParsedTemplate(null);
      setInspection({
        valid: false,
        format: ext as ModelFormat,
        hasSkeleton: false,
        boneCount: 0,
        boneNames: [],
        matchedHumanoidBones: {},
        hasAnimations: false,
        animationNames: [],
        animationMode: 'incompatible',
        compatibilityStatus: 'incompatible',
        compatibilityReport: `Incompatible model: ${msg}`,
        meshCount: 0,
        triangleCount: 0,
        rawSize: { x: 0, y: 0, z: 0 },
        recommendedScale: 1,
        recommendedGroundOffsetY: 0,
        recommendedRotationOffsetY: 0,
      });
      setErrorMsg(`Incompatible model: ${msg}`);
      setStatusMsg(null);
    }
  };

  const uploadBinaryWithProgress = async (file: File, token: string) => {
    return new Promise<{ modelUrl: string; fileSizeBytes: number; format: ModelFormat }>(
      (resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/admin/models/upload');
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            setUploadPct(Math.round((ev.loaded / ev.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(JSON.parse(xhr.responseText));
          } else {
            try {
              const err = JSON.parse(xhr.responseText);
              reject(new Error(err.error || `Upload failed (${xhr.status})`));
            } catch {
              reject(new Error(`Upload failed (${xhr.status})`));
            }
          }
        };
        xhr.onerror = () => reject(new Error('Network error during upload'));
        const form = new FormData();
        form.append('model', file);
        xhr.send(form);
      },
    );
  };

  const handleSaveCharacter = async (targetStatus: 'draft' | 'published') => {
    if (!user || !serverVerified || !selectedFile || !inspection) return;
    if (!inspection.valid && targetStatus === 'published') {
      setErrorMsg('Cannot publish an incompatible model.');
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      setErrorMsg('Please enter a character name.');
      return;
    }

    setErrorMsg(null);
    setUploadPct(1);
    setStatusMsg('Uploading model binary to cloud storage...');

    try {
      const token = await user.getIdToken();
      const uploaded = await uploadBinaryWithProgress(selectedFile, token);

      const charId =
        replacingId ||
        `char_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      const existingChar = replacingId ? characters.find((c) => c.id === replacingId) : null;
      const docRef = doc(db, 'characters', charId);

      const payload = {
        id: charId,
        name: cleanName.slice(0, 64),
        description: (description.trim() || 'Playable 3D operative.').slice(0, 320),
        format: uploaded.format,
        modelUrl: uploaded.modelUrl,
        thumbnailDataUrl: thumbnailDataUrl.slice(0, 140000),
        status: targetStatus,
        scaleCorrection: Number(scaleCorrection) || 1,
        rotationOffsetY: Number(rotationOffsetY) || 0,
        groundOffsetY: Number(groundOffsetY) || 0,
        hasSkeleton: inspection.hasSkeleton,
        boneCount: Math.round(inspection.boneCount),
        hasAnimations: inspection.hasAnimations,
        animationMode: inspection.animationMode,
        animationNames: inspection.animationNames.slice(0, 24).map((s) => s.slice(0, 64)),
        compatibilityStatus: inspection.compatibilityStatus,
        compatibilityReport: inspection.compatibilityReport.slice(0, 300),
        fileSizeBytes: uploaded.fileSizeBytes,
        accentColor,
        authorUid: existingChar ? existingChar.authorUid : user.uid,
        version: existingChar ? existingChar.version + 1 : 1,
        updatedAt: serverTimestamp(),
      };

      if (replacingId && existingChar) {
        // Delete old model file from server storage
        const oldFile = existingChar.modelUrl.split('/').pop();
        if (oldFile) {
          await fetch(`/api/admin/models/${encodeURIComponent(oldFile)}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          });
        }
        const { id: _id, authorUid: _au, ...updateFields } = payload;
        try {
          await updateDoc(docRef, updateFields);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `characters/${charId}`);
        }
      } else {
        try {
          await setDoc(docRef, {
            ...payload,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `characters/${charId}`);
        }
      }

      setUploadPct(null);
      setSelectedFile(null);
      setParsedTemplate(null);
      setInspection(null);
      setReplacingId(null);
      setName('');
      setDescription('');
      setThumbnailDataUrl('');
      setStatusMsg(
        targetStatus === 'published'
          ? 'Character published globally! All players now see it in the wheel.'
          : 'Character saved as draft.',
      );
      await refreshStats();
    } catch (err) {
      setUploadPct(null);
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save character.');
    }
  };

  const handleTogglePublish = async (char: CharacterRecord) => {
    if (char.compatibilityStatus === 'incompatible' && char.status === 'draft') {
      setErrorMsg('Incompatible characters cannot be published.');
      return;
    }
    const nextStatus = char.status === 'published' ? 'draft' : 'published';
    try {
      await updateDoc(doc(db, 'characters', char.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(
        nextStatus === 'published'
          ? `${char.name} published globally.`
          : `${char.name} unpublished from global wheel.`,
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `characters/${char.id}`);
    }
  };

  const handleDeleteCharacter = async (char: CharacterRecord) => {
    if (!user) return;
    try {
      const token = await user.getIdToken();
      const filename = char.modelUrl.split('/').pop();
      if (filename) {
        await fetch(`/api/admin/models/${encodeURIComponent(filename)}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
      await deleteDoc(doc(db, 'characters', char.id));
      setStatusMsg(`Deleted ${char.name}.`);
      await refreshStats();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `characters/${char.id}`);
    }
  };

  const publishedCount = characters.filter((c) => c.status === 'published').length;
  const draftCount = characters.filter((c) => c.status === 'draft').length;
  const errorCount = characters.filter((c) => c.compatibilityStatus === 'incompatible').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05080f]/92 p-3 sm:p-6 pointer-events-auto"
      role="dialog"
      aria-label="Private Owner Admin Panel"
    >
      <div className="w-full max-w-5xl bg-[#0f172a] border border-slate-700 rounded-2xl p-4 sm:p-6 flex flex-col gap-4 max-h-[94vh] overflow-y-auto">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              PRIVATE OWNER ADMIN PANEL
            </h2>
            <p className="text-xs text-slate-400">
              Global 3D Character Publishing & Server-Verified Asset Manager
            </p>
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <button
                type="button"
                onClick={() => signOutFirebase()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close admin panel"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auth Gate */}
        {!user ? (
          <div className="py-12 flex flex-col items-center text-center gap-4">
            <ShieldAlert className="w-12 h-12 text-emerald-400" />
            <div className="space-y-1 max-w-md">
              <h3 className="font-display text-lg font-bold text-white">
                Owner Authentication Required
              </h3>
              <p className="text-sm text-slate-400">
                Sign in with the verified game owner Google account ({OWNER_ADMIN_EMAIL}) to
                upload, inspect, publish, or manage global character models.
              </p>
            </div>
            <button
              type="button"
              onClick={() => signInOwnerWithGoogle().catch((e) => setAuthError(String(e)))}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Sign In with Google</span>
            </button>
            {authError && <p className="text-xs text-red-400">{authError}</p>}
          </div>
        ) : !isClientOwner || !serverVerified ? (
          <div className="py-10 flex flex-col items-center text-center gap-3">
            <AlertTriangle className="w-10 h-10 text-red-400" />
            <h3 className="font-display text-lg font-bold text-red-300">Access Denied</h3>
            <p className="text-sm text-slate-300 max-w-md">
              Signed in as <span className="font-semibold text-white">{user.email}</span>. Only the
              verified game owner can access global publishing controls.
            </p>
            {authError && <p className="text-xs text-red-400">{authError}</p>}
          </div>
        ) : (
          <>
            {/* Dashboard KPI Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <div className="bg-[#162033] border border-slate-800 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Uploaded</div>
                <div className="font-mono-tabular text-xl font-bold text-white">
                  {characters.length}
                </div>
              </div>
              <div className="bg-[#162033] border border-slate-800 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Published</div>
                <div className="font-mono-tabular text-xl font-bold text-emerald-400">
                  {publishedCount}
                </div>
              </div>
              <div className="bg-[#162033] border border-slate-800 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Drafts</div>
                <div className="font-mono-tabular text-xl font-bold text-amber-300">
                  {draftCount}
                </div>
              </div>
              <div className="bg-[#162033] border border-slate-800 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Storage</div>
                <div className="font-mono-tabular text-xl font-bold text-sky-300">
                  {(storageStats.totalBytes / (1024 * 1024)).toFixed(1)} MB
                </div>
              </div>
              <div className="bg-[#162033] border border-slate-800 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Errors</div>
                <div className="font-mono-tabular text-xl font-bold text-red-400">
                  {errorCount}
                </div>
              </div>
              <div className="bg-[#162033] border border-slate-800 rounded-xl p-3">
                <div className="text-[11px] text-slate-400">Active Players</div>
                <div className="font-mono-tabular text-xl font-bold text-emerald-300">
                  {storageStats.activePlayers}
                </div>
              </div>
            </div>

            {/* Status / Error Banners */}
            {statusMsg && (
              <div className="px-3.5 py-2 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="px-3.5 py-2 rounded-xl bg-red-950/70 border border-red-500/40 text-xs text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Upload + Live 3D Model Inspector */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-[#131b2b] border border-slate-800 rounded-2xl p-4">
              <div className="lg:col-span-5 flex flex-col items-center gap-3">
                <div className="w-[240px] h-[240px] rounded-xl bg-[#0b111d] border border-slate-700 overflow-hidden flex items-center justify-center relative">
                  <div ref={previewMountRef} className="w-full h-full" />
                  {!parsedTemplate && (
                    <span className="text-xs text-slate-500 text-center px-4">
                      Select a .GLB, .GLTF, or .FBX character model to inspect and preview
                    </span>
                  )}
                </div>

                <label className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>
                    {replacingId
                      ? 'Pick Replacement Model (.GLB/.GLTF/.FBX)'
                      : 'Choose 3D Character File (.GLB/.GLTF/.FBX)'}
                  </span>
                  <input
                    type="file"
                    accept=".glb,.gltf,.fbx"
                    onChange={handleFilePicked}
                    className="hidden"
                  />
                </label>

                {inspection && (
                  <div className="w-full bg-[#0b111d] border border-slate-800 rounded-xl p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-400">Compatibility</span>
                      <span
                        className={
                          inspection.valid ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'
                        }
                      >
                        {inspection.compatibilityStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Skeleton / Bones</span>
                      <span className="text-slate-200 font-mono-tabular">
                        {inspection.hasSkeleton ? `${inspection.boneCount} bones` : 'None (Static)'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Animations</span>
                      <span className="text-slate-200 font-mono-tabular">
                        {inspection.hasAnimations
                          ? `${inspection.animationNames.length} clip(s)`
                          : inspection.animationMode}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Triangles</span>
                      <span className="text-slate-200 font-mono-tabular">
                        {inspection.triangleCount.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 flex flex-col justify-between gap-3">
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="sm:col-span-2">
                      <label className="text-xs text-slate-300 font-medium block mb-1">
                        Character Name
                      </label>
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Cyber Knight"
                        maxLength={64}
                        className="w-full px-3 py-2 rounded-lg bg-[#0b111d] border border-slate-700 text-sm text-white"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-slate-300 font-medium block mb-1">
                        Wheel Color
                      </label>
                      <input
                        type="color"
                        value={accentColor}
                        onChange={(e) => setAccentColor(e.target.value)}
                        className="w-full h-9 rounded-lg bg-[#0b111d] border border-slate-700 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 font-medium block mb-1">
                      Description
                    </label>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={2}
                      maxLength={320}
                      placeholder="Character role and abilities..."
                      className="w-full px-3 py-2 rounded-lg bg-[#0b111d] border border-slate-700 text-sm text-white"
                    />
                  </div>

                  {/* Orientation & Scale Calibration */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">
                        Scale ({scaleCorrection.toFixed(3)}x)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.001"
                        max="50"
                        value={scaleCorrection}
                        onChange={(e) => setScaleCorrection(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b111d] border border-slate-700 text-xs text-white font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">
                        Yaw Fix (rad)
                      </label>
                      <input
                        type="number"
                        step="0.785"
                        min="-6.28"
                        max="6.28"
                        value={rotationOffsetY}
                        onChange={(e) => setRotationOffsetY(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b111d] border border-slate-700 text-xs text-white font-mono-tabular"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-400 block mb-1">
                        Ground Y Offset
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="-5"
                        max="5"
                        value={groundOffsetY}
                        onChange={(e) => setGroundOffsetY(Number(e.target.value))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-[#0b111d] border border-slate-700 text-xs text-white font-mono-tabular"
                      />
                    </div>
                  </div>
                </div>

                {uploadPct !== null && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-sky-300">
                      <span>Uploading model...</span>
                      <span className="tabular-nums">{uploadPct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-sky-400" style={{ width: `${uploadPct}%` }} />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={!selectedFile || !inspection || uploadPct !== null}
                    onClick={() => handleSaveCharacter('draft')}
                    className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-xs font-bold text-white cursor-pointer"
                  >
                    Save as Draft
                  </button>
                  <button
                    type="button"
                    disabled={!selectedFile || !inspection?.valid || uploadPct !== null}
                    onClick={() => handleSaveCharacter('published')}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    {replacingId ? 'Replace & Publish Globally' : 'Publish Character Globally'}
                  </button>
                  {replacingId && (
                    <button
                      type="button"
                      onClick={() => setReplacingId(null)}
                      className="px-3 py-2.5 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                    >
                      Cancel Replace
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Global Character Library List */}
            <div className="space-y-2">
              <h3 className="font-display text-sm font-bold text-slate-200 tracking-wide">
                GLOBAL CHARACTER LIBRARY ({characters.length})
              </h3>
              {characters.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 bg-[#131b2b] border border-slate-800 rounded-xl">
                  No custom characters uploaded yet. Upload your first GLB, GLTF, or FBX model above!
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {characters.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#131b2b] border border-slate-800"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-lg bg-[#0b111d] border border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
                          {c.thumbnailDataUrl ? (
                            <img
                              src={c.thumbnailDataUrl}
                              alt={c.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-xs font-bold text-emerald-400">
                              {c.format.toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-sm text-white truncate">{c.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {c.status === 'published' ? 'Published' : 'Draft'} · {c.format.toUpperCase()} ·{' '}
                            {(c.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(c)}
                          title={c.status === 'published' ? 'Unpublish' : 'Publish'}
                          aria-label={
                            c.status === 'published'
                              ? `Unpublish ${c.name}`
                              : `Publish ${c.name}`
                          }
                          className={`p-2 rounded-lg text-xs cursor-pointer ${
                            c.status === 'published'
                              ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {c.status === 'published' ? (
                            <Eye className="w-4 h-4" />
                          ) : (
                            <EyeOff className="w-4 h-4" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setReplacingId(c.id);
                            setName(c.name);
                            setDescription(c.description);
                            setAccentColor(c.accentColor);
                            setStatusMsg(`Select a replacement file for "${c.name}".`);
                          }}
                          title="Replace model"
                          aria-label={`Replace ${c.name}`}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteCharacter(c)}
                          title="Delete character"
                          aria-label={`Delete ${c.name}`}
                          className="p-2 rounded-lg bg-slate-800 hover:bg-red-900/60 text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

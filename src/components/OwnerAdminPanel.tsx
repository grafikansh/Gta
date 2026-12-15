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
  RotateCw,
  Sliders,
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
  const [showFitTools, setShowFitTools] = useState(false);
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState('');
  const [uploadPct, setUploadPct] = useState<number | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replacingId, setReplacingId] = useState<string | null>(null);

  const previewMountRef = useRef<HTMLDivElement | null>(null);
  const previewRendererRef = useRef<THREE.WebGLRenderer | null>(null);

  const isClientOwner = Boolean(user && isVerifiedOwnerEmail(user.email, user.emailVerified));

  // Verify owner status with backend server automatically whenever session is present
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
            setAuthError(data.error || 'Account verification failed.');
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

    const w = 180;
    const h = 180;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setSize(w, h);
    renderer.setPixelRatio(1);
    mount.replaceChildren(renderer.domElement);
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
      // ignore thumbnail fallback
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
    setStatusMsg('Checking 3D model...');
    setSelectedFile(file);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'glb' && ext !== 'gltf' && ext !== 'fbx') {
      setErrorMsg('Please select a .glb, .gltf, or .fbx file.');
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
        setDescription('Custom mobile playable character.');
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
    setStatusMsg('Uploading character...');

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
        description: (description.trim() || 'Custom mobile operative.').slice(0, 320),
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
      setShowFitTools(false);
      setStatusMsg(
        targetStatus === 'published'
          ? `${cleanName} is now live in the Character Wheel!`
          : `${cleanName} saved to drafts.`,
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
          ? `${char.name} is live in the game.`
          : `${char.name} hidden from the wheel.`,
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
      setStatusMsg(`Removed ${char.name}.`);
      await refreshStats();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `characters/${char.id}`);
    }
  };

  const publishedCount = characters.filter((c) => c.status === 'published').length;
  const draftCount = characters.filter((c) => c.status === 'draft').length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05080f]/92 p-2 sm:p-5 safe-inset-hud pointer-events-auto"
      role="dialog"
      aria-label="Character Studio"
    >
      <div className="w-full max-w-4xl bg-[#0f172a] border border-slate-700 rounded-2xl p-3.5 sm:p-5 flex flex-col gap-3 max-h-[95dvh] overflow-y-auto">
        {/* Clean, low-key Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-2.5 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-xl font-bold text-white truncate">
              CHARACTER STUDIO
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 truncate">
              {serverVerified
                ? `${user?.email} · ${publishedCount} Live · ${draftCount} Drafts · ${(storageStats.totalBytes / (1024 * 1024)).toFixed(1)} MB`
                : 'Add & manage 3D characters for mobile players'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {user && (
              <button
                type="button"
                onClick={() => signOutFirebase()}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Switch Account</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close character studio"
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>

        {/* One-time Phone Browser Auto-Detect Link */}
        {!user ? (
          <div className="py-8 flex flex-col items-center text-center gap-3">
            <div className="space-y-1 max-w-sm">
              <h3 className="font-display text-base sm:text-lg font-bold text-white">
                Connect Your Google Account Once
              </h3>
              <p className="text-xs text-slate-400">
                Tap once to auto-link <span className="text-slate-200">{OWNER_ADMIN_EMAIL}</span>.
                Your phone will remember you automatically next time.
              </p>
            </div>
            <button
              type="button"
              onClick={() => signInOwnerWithGoogle().catch((e) => setAuthError(String(e)))}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Continue with Google</span>
            </button>
            {authError && <p className="text-xs text-red-400">{authError}</p>}
          </div>
        ) : !isClientOwner || !serverVerified ? (
          <div className="py-8 flex flex-col items-center text-center gap-3">
            <AlertTriangle className="w-9 h-9 text-amber-400" />
            <p className="text-xs sm:text-sm text-slate-300 max-w-md">
              Signed in as <span className="font-semibold text-white">{user.email}</span>.
              Please switch to <span className="text-emerald-300">{OWNER_ADMIN_EMAIL}</span> to
              publish models.
            </p>
            <button
              type="button"
              onClick={() => signOutFirebase().then(() => signInOwnerWithGoogle()).catch((e) => setAuthError(String(e)))}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold text-xs cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Use {OWNER_ADMIN_EMAIL}</span>
            </button>
            {authError && <p className="text-xs text-red-400">{authError}</p>}
          </div>
        ) : (
          <>
            {statusMsg && (
              <div className="px-3 py-2 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{statusMsg}</span>
              </div>
            )}
            {errorMsg && (
              <div className="px-3 py-2 rounded-xl bg-red-950/70 border border-red-500/40 text-xs text-red-200 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Simple 2-Step Upload & Publish Card */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 bg-[#131b2b] border border-slate-800 rounded-2xl p-3.5">
              {/* Left: Live 3D Preview + Pick File */}
              <div className="sm:col-span-5 flex flex-col items-center gap-2.5">
                <div className="w-[180px] h-[180px] rounded-xl bg-[#0b111d] border border-slate-700 overflow-hidden flex items-center justify-center relative shrink-0">
                  <div ref={previewMountRef} className="w-full h-full" />
                  {!parsedTemplate && (
                    <span className="text-[11px] text-slate-500 text-center px-3">
                      3D Preview appears here after selecting a model
                    </span>
                  )}
                </div>

                <label className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer text-center">
                  <Upload className="w-4 h-4 shrink-0" />
                  <span>
                    {replacingId ? 'Pick Replacement Model' : 'Select Model (.GLB / .FBX)'}
                  </span>
                  <input
                    type="file"
                    accept=".glb,.gltf,.fbx"
                    onChange={handleFilePicked}
                    className="hidden"
                  />
                </label>

                {inspection && (
                  <div className="w-full flex items-center justify-between text-[11px] bg-[#0b111d] border border-slate-800 rounded-lg px-2.5 py-1.5">
                    <span className={inspection.valid ? 'text-emerald-400 font-semibold' : 'text-red-400 font-semibold'}>
                      {inspection.valid ? 'Ready for Mobile' : 'Incompatible'}
                    </span>
                    <span className="text-slate-400 font-mono-tabular">
                      {inspection.boneCount} bones · {(inspection.triangleCount / 1000).toFixed(1)}k tris
                    </span>
                  </div>
                )}
              </div>

              {/* Right: Name + 1-Tap Publish + Optional Fit Tweaks */}
              <div className="sm:col-span-7 flex flex-col justify-between gap-2.5">
                <div className="space-y-2.5">
                  <div>
                    <label className="text-xs text-slate-300 font-medium block mb-1">
                      Character Name
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Cyber Ninja"
                      maxLength={64}
                      className="w-full px-3 py-2 rounded-lg bg-[#0b111d] border border-slate-700 text-sm text-white"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-slate-300 font-medium block mb-1">
                      Short Description
                    </label>
                    <input
                      type="text"
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={160}
                      placeholder="Fast street operative..."
                      className="w-full px-3 py-2 rounded-lg bg-[#0b111d] border border-slate-700 text-xs text-white"
                    />
                  </div>

                  {/* Optional Easy Fit Controls */}
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowFitTools((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs text-sky-400 hover:text-sky-300 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      <span>{showFitTools ? 'Hide Size & Facing Tweaks' : 'Adjust Size, Facing or Color (Optional)'}</span>
                    </button>

                    {showFitTools && (
                      <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#0b111d] border border-slate-800 rounded-xl p-2.5">
                        <div>
                          <div className="text-[10px] text-slate-400 mb-1">
                            Size ({scaleCorrection.toFixed(2)}x)
                          </div>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => setScaleCorrection((s) => Math.max(0.01, Number((s * 0.9).toFixed(3))))}
                              className="flex-1 py-1 rounded bg-slate-800 text-xs text-white cursor-pointer"
                            >
                              -
                            </button>
                            <button
                              type="button"
                              onClick={() => setScaleCorrection((s) => Math.min(50, Number((s * 1.1).toFixed(3))))}
                              className="flex-1 py-1 rounded bg-slate-800 text-xs text-white cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] text-slate-400 mb-1">Facing</div>
                          <button
                            type="button"
                            onClick={() => setRotationOffsetY((r) => Number(((r + Math.PI / 2) % (Math.PI * 2)).toFixed(3)))}
                            className="w-full py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-sky-300 flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <RotateCw className="w-3 h-3" />
                            <span>Turn 90°</span>
                          </button>
                        </div>

                        <div>
                          <div className="text-[10px] text-slate-400 mb-1">
                            Height ({groundOffsetY.toFixed(2)})
                          </div>
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => setGroundOffsetY((g) => Number((g - 0.1).toFixed(2)))}
                              className="flex-1 py-1 rounded bg-slate-800 text-xs text-white cursor-pointer"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => setGroundOffsetY((g) => Number((g + 0.1).toFixed(2)))}
                              className="flex-1 py-1 rounded bg-slate-800 text-xs text-white cursor-pointer"
                            >
                              ↑
                            </button>
                          </div>
                        </div>

                        <div>
                          <div className="text-[10px] text-slate-400 mb-1">Wheel Color</div>
                          <input
                            type="color"
                            value={accentColor}
                            onChange={(e) => setAccentColor(e.target.value)}
                            className="w-full h-7 rounded bg-slate-900 border border-slate-700 cursor-pointer"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {uploadPct !== null && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-sky-300">
                      <span>Uploading...</span>
                      <span className="tabular-nums">{uploadPct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-sky-400" style={{ width: `${uploadPct}%` }} />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={!selectedFile || !inspection?.valid || uploadPct !== null}
                    onClick={() => handleSaveCharacter('published')}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-xs font-bold text-slate-950 cursor-pointer"
                  >
                    {replacingId ? 'Replace & Publish' : 'Publish to Game'}
                  </button>
                  <button
                    type="button"
                    disabled={!selectedFile || !inspection || uploadPct !== null}
                    onClick={() => handleSaveCharacter('draft')}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer"
                  >
                    Draft
                  </button>
                  {replacingId && (
                    <button
                      type="button"
                      onClick={() => setReplacingId(null)}
                      className="px-3 py-2.5 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Clean Character List */}
            <div className="space-y-2">
              <h3 className="font-display text-xs sm:text-sm font-bold text-slate-200 tracking-wide">
                MY CHARACTERS ({characters.length})
              </h3>
              {characters.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-400 bg-[#131b2b] border border-slate-800 rounded-xl">
                  No custom models yet. Select a .GLB, .GLTF, or .FBX file above to add one!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {characters.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-[#131b2b] border border-slate-800"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-11 h-11 rounded-lg bg-[#0b111d] border border-slate-700 overflow-hidden shrink-0 flex items-center justify-center">
                          {c.thumbnailDataUrl ? (
                            <img
                              src={c.thumbnailDataUrl}
                              alt={c.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[11px] font-bold text-emerald-400">
                              {c.format.toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-xs sm:text-sm text-white truncate">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {c.status === 'published' ? 'Live' : 'Draft'} · {c.format.toUpperCase()} ·{' '}
                            {(c.fileSizeBytes / (1024 * 1024)).toFixed(1)} MB
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(c)}
                          title={c.status === 'published' ? 'Hide from game' : 'Publish to game'}
                          aria-label={c.status === 'published' ? `Hide ${c.name}` : `Publish ${c.name}`}
                          className={`p-2 rounded-lg text-xs cursor-pointer ${
                            c.status === 'published'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {c.status === 'published' ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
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

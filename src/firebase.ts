import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import type { QuickCountSummary } from './types/pilkades';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export function subscribeFirebaseAuth(
  cb: (user: FirebaseUser | null, ready: boolean) => void,
): Unsubscribe {
  return onAuthStateChanged(auth, (user) => {
    cb(user, true);
  });
}

export async function signInFirebaseGoogle(): Promise<FirebaseUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function syncSummaryToFirestore(summary: QuickCountSummary): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  const datasetKey = summary.datasetMode === 'demo' ? 'demo' : 'live';
  const batch = writeBatch(db);

  const desaRef = doc(db, 'desa_config', 'main');
  batch.set(desaRef, {
    id: 'main',
    namaDesa: summary.desa.namaDesa.slice(0, 100),
    kecamatan: summary.desa.kecamatan.slice(0, 100),
    kabupaten: summary.desa.kabupaten.slice(0, 100),
    provinsi: summary.desa.provinsi.slice(0, 100),
    tahun: summary.pilkades.tahun,
    tanggalPemilihan: summary.pilkades.tanggalPemilihan.slice(0, 32),
    namaKetuaPanitia: summary.pilkades.namaKetuaPanitia.slice(0, 100),
    informasiPelaksanaan: summary.pilkades.informasiPelaksanaan.slice(0, 1000),
    logoUrl: summary.desa.logoUrl.slice(0, 512),
    bannerUrl: summary.pilkades.bannerUrl.slice(0, 512),
    isPublished: summary.isPublished,
    activeDatasetMode: summary.datasetMode,
    updatedAt: serverTimestamp(),
  });

  const snapshotRef = doc(db, 'public_quick_count', datasetKey);
  batch.set(snapshotRef, {
    id: datasetKey,
    isPublished: summary.isPublished,
    isDemo: summary.datasetMode === 'demo',
    totalDpt: summary.totalDpt,
    totalTps: summary.totalTps,
    verifiedTps: summary.verifiedTpsCount,
    totalSuaraSah: summary.totalSuaraSah,
    totalSuaraTidakSah: summary.totalSuaraTidakSah,
    totalPemilihHadir: summary.totalPemilihHadir,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `public_quick_count/${datasetKey}`);
  }
}

export function subscribePublicSnapshot(
  datasetMode: 'demo' | 'live',
  onUpdate: (exists: boolean, updatedAtMs: number) => void,
): Unsubscribe {
  const docPath = `public_quick_count/${datasetMode}`;
  return onSnapshot(
    doc(db, 'public_quick_count', datasetMode),
    (snap) => {
      onUpdate(snap.exists(), Date.now());
    },
    (error) => {
      // If snapshot doc doesn't exist yet or isn't published, handle safely without crashing public page
      if (error.code === 'permission-denied') {
        console.warn(`Public snapshot (${docPath}) awaiting admin publication.`);
        return;
      }
      handleFirestoreError(error, OperationType.GET, docPath);
    },
  );
}

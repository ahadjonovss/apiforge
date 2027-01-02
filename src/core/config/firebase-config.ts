import type { FirebaseOptions } from 'firebase/app'

const DEV: FirebaseOptions = {
  apiKey: 'AIzaSyC5V8ApA2ueCpASKw1mCH6knKb4SCgd3R0',
  authDomain: 'apiforge-dev.firebaseapp.com',
  projectId: 'apiforge-dev',
  storageBucket: 'apiforge-dev.firebasestorage.app',
  messagingSenderId: '118826558998',
  appId: '1:118826558998:web:a6e7ca03778dd6003d7737',
  measurementId: 'G-QHT48540YC',
}

const PROD: FirebaseOptions = {
  apiKey: 'AIzaSyBtacavMcszYO7ixr2eOvHHDrMFE-qUGyo',
  authDomain: 'apiforge-prod.firebaseapp.com',
  projectId: 'apiforge-prod',
  storageBucket: 'apiforge-prod.firebasestorage.app',
  messagingSenderId: '1053369047632',
  appId: '1:1053369047632:web:d88e3154d15b6e0ca04f55',
  measurementId: 'G-SG9SESTCNP',
}

function pick(value: string | undefined, fallback: string): string {
  const trimmed = value?.trim()
  return trimmed ? trimmed : fallback
}

export const firebaseConfig: FirebaseOptions =
  import.meta.env.MODE === 'production' ? PROD : DEV

export const functionsRegion = pick(import.meta.env.VITE_FUNCTIONS_REGION, 'europe-west3')

export const useEmulators = import.meta.env.VITE_USE_EMULATORS === 'true'

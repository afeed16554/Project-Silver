const PBKDF2_ITERATIONS = 120000;

export interface NoteLockPolicy {
  enabled: boolean;
  passwordHash?: string;
  passwordSalt?: string;
  passwordIterations?: number;
  biometricCredentialId?: string;
  biometricLabel?: string;
  mode: 'password' | 'biometric' | 'either' | 'both';
}

export const DEFAULT_NOTE_LOCK_POLICY: NoteLockPolicy = {
  enabled: false,
  mode: 'either',
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * Validates hyperlink URLs to allow only safe web, mail, or intra-document anchors.
 */
export function sanitizeHrefUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('#')) return trimmed;
  // Auto-prepend https:// for bare domains like "example.com"
  const candidate =
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export async function hashNotePassword(
  password: string,
  saltBase64?: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<{ hash: string; salt: string; iterations: number }> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure Web Crypto API is unavailable in this browser.');
  }
  const saltBytes = saltBase64
    ? base64ToBytes(saltBase64)
    : globalThis.crypto.getRandomValues(new Uint8Array(16));
  const enc = new TextEncoder();
  const baseKey = await subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    256,
  );
  return {
    hash: bytesToBase64(new Uint8Array(derived)),
    salt: bytesToBase64(saltBytes),
    iterations,
  };
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyNotePassword(
  password: string,
  policy: Pick<NoteLockPolicy, 'passwordHash' | 'passwordSalt' | 'passwordIterations'>,
): Promise<boolean> {
  if (!policy.passwordHash || !policy.passwordSalt) return false;
  const derived = await hashNotePassword(
    password,
    policy.passwordSalt,
    policy.passwordIterations ?? PBKDF2_ITERATIONS,
  );
  return timingSafeEqualStr(derived.hash, policy.passwordHash);
}

export async function isPlatformBiometricAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === 'undefined' ||
      !window.isSecureContext ||
      !('PublicKeyCredential' in window) ||
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function'
    ) {
      return false;
    }
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export async function enrollPlatformBiometric(label = 'Silver Note Lock'): Promise<string> {
  const available = await isPlatformBiometricAvailable();
  if (!available) {
    throw new Error('Fingerprint / device biometric lock is unavailable on this browser or device.');
  }
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'Silver Note' },
      user: {
        id: userId,
        name: 'local-owner',
        displayName: label,
      },
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'preferred',
      },
      timeout: 60000,
    },
  })) as PublicKeyCredential | null;

  if (!cred) {
    throw new Error('Biometric enrollment was cancelled.');
  }
  return bytesToBase64(new Uint8Array(cred.rawId));
}

export async function verifyPlatformBiometric(credentialIdBase64: string): Promise<boolean> {
  const available = await isPlatformBiometricAvailable();
  if (!available) {
    throw new Error('Biometric verification is unavailable on this device.');
  }
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const rawId = base64ToBytes(credentialIdBase64);
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge,
      allowCredentials: [
        {
          id: rawId as BufferSource,
          type: 'public-key',
          transports: ['internal'],
        },
      ],
      userVerification: 'required',
      timeout: 60000,
    },
  });
  return assertion !== null;
}

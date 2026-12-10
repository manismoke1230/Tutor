/* STUB — owned by the Platform workstream. Signatures are the contract. */

/** True when running inside a Claude artifact viewer (window.claude exists). */
export function inArtifact(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { claude?: { use?: unknown } }).claude?.use === 'function';
}

/** Resolve an artifact capability namespace, or null (not in an artifact, not granted, or timed out). Never rejects. */
export async function useCapability<T = unknown>(name: string, timeoutMs = 15000): Promise<T | null> {
  void name; void timeoutMs;
  return null;
}

import { formatAddress, parseAddress } from "./subnet";

export type Candidate = { address: string; kind: string };
export type IceResult = {
  status: "complete" | "timeout" | "unsupported" | "failed" | "cancelled";
  candidates: Candidate[];
  truncated: boolean;
};

export function readCandidate(line: string): Candidate | null {
  const parts = line.trim().split(/\s+/);
  if (!parts[0]?.startsWith("candidate:") || parts[6] !== "typ") return null;
  const address = parts[4]?.toLowerCase();
  const type = parts[7];
  if (!address || !["host", "srflx", "prflx", "relay"].includes(type)) return null;
  const ip = parseAddress(address);
  if (ip) {
    return {
      address: formatAddress(ip.value, ip.version),
      kind: `${type} / IPv${ip.version}`,
    };
  }
  if (
    /^[a-z0-9-]{1,63}(\.[a-z0-9-]{1,63})*\.local\.?$/.test(address) &&
    address.length <= 253
  ) {
    return { address, kind: `${type} / mDNS name` };
  }
  return null;
}

function startGathering(peer: RTCPeerConnection, fail: () => void) {
  void (async () => {
    try {
      peer.createDataChannel("diagnostics");
      const offer = await peer.createOffer();
      if (peer.signalingState !== "closed") await peer.setLocalDescription(offer);
    } catch {
      fail();
    }
  })();
}

function observePeer(peer: RTCPeerConnection, signal: AbortSignal): Promise<IceResult> {
  return new Promise((resolve) => {
    const candidates = new Map<string, Candidate>();
    let truncated = false;
    let settled = false;
    const timer = setTimeout(() => finish("timeout"), 5000);
    function cancel() {
      finish("cancelled");
    }
    function finish(status: IceResult["status"]) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
      peer.onicecandidate = null;
      peer.onicegatheringstatechange = null;
      try {
        peer.close();
      } catch {
        /* Browser may already have closed it. */
      }
      resolve({ status, candidates: [...candidates.values()], truncated });
    }
    peer.onicecandidate = (event) => {
      if (!event.candidate) return finish("complete");
      const candidate = readCandidate(event.candidate.candidate);
      if (!candidate) return;
      const key = `${candidate.kind}:${candidate.address}`;
      if (candidates.has(key)) return;
      if (candidates.size < 32) candidates.set(key, candidate);
      else truncated = true;
    };
    peer.onicegatheringstatechange = () => {
      if (peer.iceGatheringState === "complete") finish("complete");
    };
    signal.addEventListener("abort", cancel, { once: true });
    if (signal.aborted) return cancel();
    startGathering(peer, () => finish("failed"));
  });
}

export async function gatherLocalCandidates(signal: AbortSignal): Promise<IceResult> {
  const empty = (status: IceResult["status"]): IceResult => ({
    status,
    candidates: [],
    truncated: false,
  });
  if (signal.aborted) return empty("cancelled");
  if (typeof RTCPeerConnection !== "function") return empty("unsupported");
  try {
    return await observePeer(
      new RTCPeerConnection({ iceServers: [], iceCandidatePoolSize: 0 }),
      signal,
    );
  } catch {
    return empty("failed");
  }
}

export type PrivacySignals = {
  secureContext: string;
  cookies: string;
  doNotTrack: string;
  globalPrivacyControl: string;
};

export function readPrivacySignals(): PrivacySignals {
  const dnt = navigator.doNotTrack;
  const gpc =
    "globalPrivacyControl" in navigator ? navigator.globalPrivacyControl : undefined;
  return {
    secureContext: window.isSecureContext ? "Yes" : "No",
    cookies: navigator.cookieEnabled ? "Enabled" : "Disabled",
    doNotTrack:
      dnt === "1" ? "Requested" : dnt === "0" ? "Not requested" : "Not reported",
    globalPrivacyControl:
      gpc === true ? "Requested" : gpc === false ? "Not requested" : "Not reported",
  };
}

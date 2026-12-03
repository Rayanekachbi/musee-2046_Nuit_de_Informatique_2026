/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly RELEASE: string;
}

// Données posées par Express (prod) ou par le middleware Astro (dev)
declare namespace App {
  interface Locals {
    requestId: string;
    ipHash: string;
    sessionId: string | null;
    fromExpress?: boolean;
    admin?: boolean;
  }
}

interface EvenementClient {
  level: string;
  message: string;
  url: string;
  ts: string;
  sessionId: string;
  context?: Record<string, unknown>;
}

interface Window {
  __musee?: {
    log: (niveau: 'warn' | 'error' | 'info', message: string, contexte?: Record<string, unknown>) => void;
    flush: () => void;
    recent: () => EvenementClient[];
    sid: string;
  };
}

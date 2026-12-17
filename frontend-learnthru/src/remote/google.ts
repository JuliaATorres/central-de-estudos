import {CLIENT_ID} from './api'
type Credential = {credential: string}

interface GIS {
  accounts: {
    id: {
      initialize(config: { client_id: string; callback: (response: Credential) => void; auto_select?: boolean; cancel_on_tap_outside?: boolean; use_fedcm_for_prompt?: boolean }): void;
      renderButton(element: HTMLElement, config: { type: 'standard'; theme: 'outline'; size: 'large'; text: 'signin_with'; width: number; locale: string; shape?: string; logo_alignment?: string }): void;
      disableAutoSelect(): void;
    }
  }
}

declare global {
  interface Window {
    google?: GIS;
  }
}

let loading: Promise<GIS> | undefined;
export function loadGoogle(): Promise<GIS> {
  const current = window.google;
  if (current) return Promise.resolve(current);
  if (!loading) loading = new Promise<GIS>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => { const g = window.google; g ? resolve(g) : reject(new Error('Google indisponível')); };
    script.onerror = () => { script.remove(); loading = undefined; reject(new Error('Google indisponível')); };
    document.head.append(script);
  });
  return loading;
}

export function renderGoogle(g: GIS, el: HTMLElement, callback: (credential: string) => void) {
  g.accounts.id.initialize({ client_id: CLIENT_ID, callback: r => callback(r.credential), auto_select: false });
  el.replaceChildren();
  g.accounts.id.renderButton(el, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', width: Math.min(320, Math.max(200, el.clientWidth)), locale: 'pt-BR' });
}

export function disableAutoSelect() { window.google?.accounts.id.disableAutoSelect(); }

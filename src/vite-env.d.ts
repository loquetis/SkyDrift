/// <reference types="vite/client" />

interface SkyDriftDesktop {
  isElectron: boolean;
  toggleFullscreen: () => Promise<boolean>;
  setFullscreen: (enabled: boolean) => Promise<boolean>;
  isFullscreen: () => Promise<boolean>;
  quit: () => Promise<void>;
}

interface Window {
  skydrift?: SkyDriftDesktop;
}

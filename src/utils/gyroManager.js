// Shared Mobile Gyroscope Manager (supports iOS 13+ DeviceOrientationEvent.requestPermission)

class GyroManager {
  constructor() {
    this.enabled = false;
    this.supported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
    this.needsPermission =
      typeof window !== 'undefined' &&
      typeof window.DeviceOrientationEvent !== 'undefined' &&
      typeof window.DeviceOrientationEvent.requestPermission === 'function';
    this.listeners = new Set();
    this.neutralBeta = null;
    this.neutralGamma = null;
    this.handleOrientation = this.handleOrientation.bind(this);
  }

  async requestAndEnable() {
    if (!this.supported) return false;
    if (this.needsPermission) {
      try {
        const res = await window.DeviceOrientationEvent.requestPermission();
        if (res !== 'granted') return false;
      } catch {
        return false;
      }
    }
    this.enable();
    return true;
  }

  enable() {
    if (this.enabled || !this.supported) return;
    this.enabled = true;
    this.neutralBeta = null;
    this.neutralGamma = null;
    window.addEventListener('deviceorientation', this.handleOrientation, true);
  }

  recalibrate() {
    this.neutralBeta = null;
    this.neutralGamma = null;
  }

  handleOrientation(e) {
    if (e.beta == null || e.gamma == null) return;
    if (this.neutralBeta === null) {
      this.neutralBeta = e.beta;
      this.neutralGamma = e.gamma;
    }

    // Clamp relative phone tilt within ±24 degrees for effortless natural viewing in hand
    const dGamma = Math.max(-24, Math.min(24, e.gamma - this.neutralGamma));
    const dBeta = Math.max(-24, Math.min(24, e.beta - this.neutralBeta));

    const nx = dGamma / 24; // -1 .. 1
    const ny = dBeta / 24; // -1 .. 1

    this.listeners.forEach((cb) => cb({ nx, ny }));
  }

  subscribe(callback) {
    // Auto-enable on Android / browsers that don't require explicit permission gesture
    if (this.supported && !this.needsPermission && !this.enabled) {
      this.enable();
    }
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }
}

export const gyroManager = new GyroManager();

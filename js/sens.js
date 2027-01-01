// Rainbow Six Siege sensitivity model. Pure math, no page code, so it can be tested alone.
// Checked against Year 11 Season 4 (Operation Vital Signal) on 2026-12-31.
//
// Sources
//  - Hipfire: input * (MouseSensitivityMultiplierUnit * slider)
//    ubisoft.com "FOV and Input Sensitivity"
//  - ADS: hipfire * slider * XFactorAiming * tan(m*V/2)/tan(V/2), V = vertical FOV
//    ubisoft.com "Guide to ADS Sensitivity in Y5S3" (table and equations)
//  - 0.00572957795 degrees per count at slider 1, multiplier 0.02 = 0.005 rad * multiplier * slider.
//    Community measured; Ubisoft does not publish it.
//  - Scopes: Y11S3 designer's notes moved Kali from 5x/12x to 3.5x/8x, so 1, 2.5, 3.5 and 8 are what
//    exists in game now.

export const RAD_PER_UNIT = 0.005;
export const DEFAULTS = { dpi: 800, h: 6, v: 6, mult: 0.02, xfactor: 0.02, fov: 90, aspect: '16:9', ads: { '1': 50, '2.5': 50, '3.5': 50, '8': 50 } };

// `known` is false where Ubisoft has not published the FOV multiplier.
export const SCOPES = {
  '1': { label: '1.0x', fov: 0.9, known: true, ini: 'ADSMouseSensitivity1x' },
  '2.5': { label: '2.5x', fov: 0.42, known: true, ini: 'ADSMouseSensitivity2xHalf' },
  '3.5': { label: '3.5x', fov: 0.3, known: false, ini: 'ADSMouseSensitivity4x' },
  '8': { label: '8.0x', fov: 0.1376, known: false, ini: 'ADSMouseSensitivity8x' },
};

// Object keys like '8' sort before '2.5', so lists use this order instead.
export const SCOPE_KEYS = ['1', '2.5', '3.5', '8'];

export const ASPECTS = { '4:3': 4 / 3, '5:4': 5 / 4, '3:2': 3 / 2, '16:10': 16 / 10, '5:3': 5 / 3, '16:9': 16 / 9, '19:10': 19 / 10, '21:9': 21 / 9 };

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/** Siege caps horizontal FOV at 150 degrees and lowers vertical FOV to fit. */
export function verticalFov(fov, aspect) {
  const h = 2 * Math.atan(Math.tan(rad(fov) / 2) * aspect);
  return h > rad(150) ? deg(2 * Math.atan(Math.tan(rad(75)) / aspect)) : fov;
}
export const horizontalFov = (vfov, aspect) => deg(2 * Math.atan(Math.tan(rad(vfov) / 2) * aspect));

/** Vertical FOV while aiming through a scope. */
export const scopedFov = (vfov, scope) => vfov * SCOPES[scope].fov;

export const hipRad = (slider, mult = 0.02) => slider * mult * RAD_PER_UNIT;

export function adsRatio(slider, scope, vfov, xfactor = 0.02) {
  return slider * xfactor * (Math.tan(rad(scopedFov(vfov, scope)) / 2) / Math.tan(rad(vfov) / 2));
}

/** Radians turned per mouse count, on each axis. scope is null for hipfire. */
export function radPerCount(s, scope = null) {
  const v = verticalFov(s.fov, ASPECTS[s.aspect]);
  const k = scope ? adsRatio(s.ads[scope], scope, v, s.xfactor) : 1;
  return { x: hipRad(s.h, s.mult) * k, y: hipRad(s.v, s.mult) * k };
}

export const cm360 = (radCount, dpi) => ((2 * Math.PI) / radCount / dpi) * 2.54;
export const cmHip = (s) => cm360(hipRad(s.h, s.mult), s.dpi);
export const cmAds = (s, scope) => cm360(radPerCount(s, scope).x, s.dpi);
export const counts360 = (s) => (2 * Math.PI) / hipRad(s.h, s.mult);

/** Slider that gives a wanted cm/360. Siege only takes whole numbers from 1 to 100. */
export function sliderFor(cm, dpi, mult = 0.02) {
  const exact = (2 * Math.PI * 2.54) / (cm * dpi * mult * RAD_PER_UNIT);
  const slider = Math.min(100, Math.max(1, Math.round(exact)));
  return { exact, slider, cm: cm360(hipRad(slider, mult), dpi) };
}

/** Same feel, finer steps: the multiplier that hits a cm/360 exactly on a whole slider value. */
export function exactMultiplier(cm, dpi, slider = 50) {
  return (2 * Math.PI * 2.54) / (cm * dpi * slider * RAD_PER_UNIT);
}

/** ADS sliders that keep someone's scoped feel after moving to a different FOV or aspect ratio. */
export function convertAds(slider, scope, fromV, toV) {
  return slider * (adsRatio(1, scope, fromV) / adsRatio(1, scope, toV));
}

/** Reads the values that matter out of a GameSettings.ini. Throws if it is not one. */
export function parseIni(text) {
  const get = (k) => {
    const m = text.match(new RegExp(`^\\s*${k}\\s*=\\s*([-\\d.]+)\\s*$`, 'mi'));
    return m ? parseFloat(m[1]) : null;
  };
  const h = get('MouseYawSensitivity');
  const v = get('MousePitchSensitivity');
  const mult = get('MouseSensitivityMultiplierUnit');
  if (h === null || v === null || mult === null) throw new Error('This file has no Siege mouse settings in it. Choose GameSettings.ini.');
  const advanced = get('ADSMouseUseSpecific') === 1;
  const global = get('ADSMouseSensitivityGlobal') ?? 50;
  const ads = {};
  for (const [k, s] of Object.entries(SCOPES)) ads[k] = advanced ? get(s.ini) ?? 50 : global;
  const notes = [];
  if (get('RawInputMouseKeyboard') === 0) notes.push('Raw input is off in this file, so Windows pointer settings change your aim in Siege. Set RawInputMouseKeyboard=1 for a true match.');
  const unit = get('ADSMouseMultiplierUnit');
  if (unit !== null && Math.abs(unit - 0.02) > 1e-9) notes.push(`ADSMouseMultiplierUnit is ${unit}, not the default 0.02. Sensroom has not confirmed how Siege uses a custom value, so check your scopes with the 360 check.`);
  return { h, v, mult, xfactor: get('XFactorAiming') ?? 0.02, fov: get('DefaultFOV') ?? 90, ads, notes };
}

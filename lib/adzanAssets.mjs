// Source of truth for both the server scheduler and the listener's local boundary timer.
// Durations were measured from the two recordings provided by PCM Kembaran.
const ordinary = Object.freeze({
  path: '/audio/adzan.mp3', duration: 204, measuredSeconds: 203.277,
  version: '43ade766272f',
});
const subuh = Object.freeze({
  path: '/audio/adzan-subuh.mp3', duration: 188, measuredSeconds: 187.271813,
  version: '106a7b2ca4e8',
});
export function adzanAsset(name) {
  return name === 'subuh' ? subuh : ordinary;
}
export function versionedAdzanUrl(path) {
  const asset = path === subuh.path ? subuh : path === ordinary.path ? ordinary : null;
  return asset ? `${asset.path}?v=${asset.version}` : path;
}

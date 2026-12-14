// The GPU catalog (db/seed.sql) and the card a profile has picked, shared by the editor and the dashboard.
// In the prototype a picked card is kept in this browser under bmag-card-<handle>.
export const CATALOG = [
  { id: 'rtx-5090', maker: 'nvidia', gpuName: 'GeForce RTX 5090', shortName: 'RTX 5090', vramGb: 32, priceCents: 199900 },
  { id: 'rtx-4090', maker: 'nvidia', gpuName: 'GeForce RTX 4090', shortName: 'RTX 4090', vramGb: 24, priceCents: 159900 },
  { id: 'rtx-5080', maker: 'nvidia', gpuName: 'GeForce RTX 5080', shortName: 'RTX 5080', vramGb: 16, priceCents: 99900 },
  { id: 'rx-7900-xtx', maker: 'amd', gpuName: 'Radeon RX 7900 XTX', shortName: 'RX 7900 XTX', vramGb: 24, priceCents: 99900 },
  { id: 'rtx-5070-ti', maker: 'nvidia', gpuName: 'GeForce RTX 5070 Ti', shortName: 'RTX 5070 Ti', vramGb: 16, priceCents: 74900 },
  { id: 'rx-9070-xt', maker: 'amd', gpuName: 'Radeon RX 9070 XT', shortName: 'RX 9070 XT', vramGb: 16, priceCents: 59900 },
  { id: 'rtx-5070', maker: 'nvidia', gpuName: 'GeForce RTX 5070', shortName: 'RTX 5070', vramGb: 12, priceCents: 54900 },
  { id: 'rtx-5060-ti', maker: 'nvidia', gpuName: 'GeForce RTX 5060 Ti', shortName: 'RTX 5060 Ti', vramGb: 16, priceCents: 42900 },
];

/** the profile's goal with the card picked on the dashboard's Your card page, if any; money raised stays */
export function withPickedCard(profile) {
  const id = localStorage.getItem(`bmag-card-${profile.handle}`);
  const card = CATALOG.find((c) => c.id === id);
  if (!card) return profile;
  const { id: _id, ...rest } = card;
  return { ...profile, goal: { ...profile.goal, ...rest } };
}

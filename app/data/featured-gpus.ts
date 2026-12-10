/** The three cards on the landing page. Launch list prices until the catalog comes from D1 (milestone 2). */
export type FeaturedGpu = {
  id: string;
  name: string;
  vramGb: number;
  blurb: string;
  listPriceCents: number;
};

export const FEATURED_GPUS: readonly FeaturedGpu[] = [
  { id: "rtx-5090", name: "GeForce RTX 5090", vramGb: 32, blurb: "For training and running large models locally.", listPriceCents: 199_900 },
  { id: "rx-7900-xtx", name: "Radeon RX 7900 XTX", vramGb: 24, blurb: "A lot of memory for the price.", listPriceCents: 99_900 },
  { id: "rtx-5070-ti", name: "GeForce RTX 5070 Ti", vramGb: 16, blurb: "Fine-tuning small models and fast local inference.", listPriceCents: 74_900 },
];

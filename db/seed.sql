-- The first catalog cards: launch list prices, until the daily price check runs (milestone 5).
INSERT OR REPLACE INTO gpus (id, maker, name, vram_gb, list_price_cents, current_price_cents, price_source, price_checked_at, active) VALUES
  ('rtx-5090',    'NVIDIA', 'GeForce RTX 5090',    32, 199900, 199900, 'list', 1796947200000, 1),
  ('rtx-4090',    'NVIDIA', 'GeForce RTX 4090',    24, 159900, 159900, 'list', 1796947200000, 1),
  ('rx-7900-xtx', 'AMD',    'Radeon RX 7900 XTX',  24,  99900,  99900, 'list', 1796947200000, 1),
  ('rtx-5080',    'NVIDIA', 'GeForce RTX 5080',    16,  99900,  99900, 'list', 1796947200000, 1),
  ('rtx-5070-ti', 'NVIDIA', 'GeForce RTX 5070 Ti', 16,  74900,  74900, 'list', 1796947200000, 1),
  ('rx-9070-xt',  'AMD',    'Radeon RX 9070 XT',   16,  59900,  59900, 'list', 1796947200000, 1),
  ('rtx-5070',    'NVIDIA', 'GeForce RTX 5070',    12,  54900,  54900, 'list', 1796947200000, 1),
  ('rtx-5060-ti', 'NVIDIA', 'GeForce RTX 5060 Ti', 16,  42900,  42900, 'list', 1796947200000, 1),
  ('arc-b580',    'Intel',  'Arc B580',            12,  24900,  24900, 'list', 1796947200000, 1);

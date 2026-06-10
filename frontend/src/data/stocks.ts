import type { StockDefinition } from '../types/market'

export const STOCKS: StockDefinition[] = [
  // Technology
  { ticker: 'AAPL',  name: 'Apple',                    sector: 'technology', marketCapTier: 'large' },
  { ticker: 'MSFT',  name: 'Microsoft',                 sector: 'technology', marketCapTier: 'large' },
  { ticker: 'NVDA',  name: 'Nvidia',                    sector: 'technology', marketCapTier: 'large' },
  { ticker: 'GOOGL', name: 'Alphabet',                  sector: 'technology', marketCapTier: 'large' },
  { ticker: 'META',  name: 'Meta Platforms',            sector: 'technology', marketCapTier: 'large' },
  { ticker: 'AMZN',  name: 'Amazon',                    sector: 'technology', marketCapTier: 'large' },
  { ticker: 'TSLA',  name: 'Tesla',                     sector: 'technology', marketCapTier: 'large' },
  { ticker: 'AMD',   name: 'Advanced Micro Devices',    sector: 'technology', marketCapTier: 'mid'   },
  { ticker: 'CRM',   name: 'Salesforce',                sector: 'technology', marketCapTier: 'mid'   },
  { ticker: 'INTC',  name: 'Intel',                     sector: 'technology', marketCapTier: 'mid'   },

  // Finance
  { ticker: 'JPM',   name: 'JPMorgan Chase',            sector: 'finance', marketCapTier: 'large' },
  { ticker: 'BAC',   name: 'Bank of America',           sector: 'finance', marketCapTier: 'large' },
  { ticker: 'GS',    name: 'Goldman Sachs',             sector: 'finance', marketCapTier: 'large' },
  { ticker: 'MS',    name: 'Morgan Stanley',            sector: 'finance', marketCapTier: 'large' },
  { ticker: 'V',     name: 'Visa',                      sector: 'finance', marketCapTier: 'large' },
  { ticker: 'MA',    name: 'Mastercard',                sector: 'finance', marketCapTier: 'large' },
  { ticker: 'BLK',   name: 'BlackRock',                 sector: 'finance', marketCapTier: 'mid'   },
  { ticker: 'C',     name: 'Citigroup',                 sector: 'finance', marketCapTier: 'mid'   },
  { ticker: 'WFC',   name: 'Wells Fargo',               sector: 'finance', marketCapTier: 'mid'   },
  { ticker: 'AXP',   name: 'American Express',          sector: 'finance', marketCapTier: 'mid'   },

  // Healthcare
  { ticker: 'JNJ',   name: 'Johnson & Johnson',         sector: 'healthcare', marketCapTier: 'large' },
  { ticker: 'UNH',   name: 'UnitedHealth Group',        sector: 'healthcare', marketCapTier: 'large' },
  { ticker: 'LLY',   name: 'Eli Lilly',                 sector: 'healthcare', marketCapTier: 'large' },
  { ticker: 'ABBV',  name: 'AbbVie',                    sector: 'healthcare', marketCapTier: 'large' },
  { ticker: 'PFE',   name: 'Pfizer',                    sector: 'healthcare', marketCapTier: 'large' },
  { ticker: 'MRK',   name: 'Merck',                     sector: 'healthcare', marketCapTier: 'mid'   },
  { ticker: 'ABT',   name: 'Abbott Laboratories',       sector: 'healthcare', marketCapTier: 'mid'   },
  { ticker: 'TMO',   name: 'Thermo Fisher Scientific',  sector: 'healthcare', marketCapTier: 'mid'   },
  { ticker: 'DHR',   name: 'Danaher',                   sector: 'healthcare', marketCapTier: 'mid'   },
  { ticker: 'CVS',   name: 'CVS Health',                sector: 'healthcare', marketCapTier: 'mid'   },

  // Energy
  { ticker: 'XOM',   name: 'ExxonMobil',                sector: 'energy', marketCapTier: 'large' },
  { ticker: 'CVX',   name: 'Chevron',                   sector: 'energy', marketCapTier: 'large' },
  { ticker: 'COP',   name: 'ConocoPhillips',            sector: 'energy', marketCapTier: 'large' },
  { ticker: 'SLB',   name: 'SLB',                       sector: 'energy', marketCapTier: 'mid'   },
  { ticker: 'EOG',   name: 'EOG Resources',             sector: 'energy', marketCapTier: 'mid'   },
  { ticker: 'OXY',   name: 'Occidental Petroleum',      sector: 'energy', marketCapTier: 'mid'   },
  { ticker: 'PSX',   name: 'Phillips 66',               sector: 'energy', marketCapTier: 'mid'   },
  { ticker: 'VLO',   name: 'Valero Energy',             sector: 'energy', marketCapTier: 'mid'   },
  { ticker: 'HAL',   name: 'Halliburton',               sector: 'energy', marketCapTier: 'small' },
  { ticker: 'MPC',   name: 'Marathon Petroleum',        sector: 'energy', marketCapTier: 'mid'   },

  // Consumer
  { ticker: 'WMT',   name: 'Walmart',                   sector: 'consumer', marketCapTier: 'large' },
  { ticker: 'HD',    name: 'Home Depot',                sector: 'consumer', marketCapTier: 'large' },
  { ticker: 'MCD',   name: "McDonald's",                sector: 'consumer', marketCapTier: 'large' },
  { ticker: 'NKE',   name: 'Nike',                      sector: 'consumer', marketCapTier: 'large' },
  { ticker: 'COST',  name: 'Costco',                    sector: 'consumer', marketCapTier: 'large' },
  { ticker: 'SBUX',  name: 'Starbucks',                 sector: 'consumer', marketCapTier: 'mid'   },
  { ticker: 'TGT',   name: 'Target',                    sector: 'consumer', marketCapTier: 'mid'   },
  { ticker: 'DIS',   name: 'Walt Disney',               sector: 'consumer', marketCapTier: 'mid'   },
  { ticker: 'KO',    name: 'Coca-Cola',                 sector: 'consumer', marketCapTier: 'mid'   },
  { ticker: 'LOW',   name: "Lowe's",                    sector: 'consumer', marketCapTier: 'mid'   },
]

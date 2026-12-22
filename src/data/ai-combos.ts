export interface AiComboSuggestion {
  id: string;
  name: string;
  tag: string;
  note: string;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
  }>;
  costTotal: number;
  regularTotal: number;
  mrpTotal: number;
  comboPrice: number;
  savings: number;
  estimatedProfit: number;
}

/**
 * Curated, margin-safe combo offers built from the current active Retail IQ inventory.
 * Every combo price is strictly above combined purchase cost and below regular selling total.
 */
export const AI_COMBO_SUGGESTIONS: AiComboSuggestion[] = [
  {
    id: "ai_combo_chai_biscuit",
    name: "Chai & Biscuit Morning Saver",
    tag: "Morning Essential",
    note: "Best-selling morning pairing — moves Good Day biscuits faster before expiry.",
    items: [
      { productId: "prod_10", productName: "Tata Tea Gold 250g", quantity: 1 },
      { productId: "prod_01", productName: "Good Day Butter Biscuits", quantity: 2 },
    ],
    costTotal: 134,
    regularTotal: 162,
    mrpTotal: 165,
    comboPrice: 149,
    savings: 13,
    estimatedProfit: 15,
  },
  {
    id: "ai_combo_parle_tea",
    name: "Classic Tea-Time Parle Duo",
    tag: "High Repeat",
    note: "Everyday value bundle for families and evening tea drinkers.",
    items: [
      { productId: "prod_10", productName: "Tata Tea Gold 250g", quantity: 1 },
      { productId: "prod_02", productName: "Parle-G Gold Glucose Biscuits", quantity: 2 },
    ],
    costTotal: 154,
    regularTotal: 186,
    mrpTotal: 195,
    comboPrice: 172,
    savings: 14,
    estimatedProfit: 18,
  },
  {
    id: "ai_combo_maggi_ketchup",
    name: "Maggi & Ketchup Snack Pack",
    tag: "Kids & Hostel Hit",
    note: "Quick-meal bundle with strong margin on ketchup.",
    items: [
      { productId: "prod_17", productName: "Maggi 2-Minute Masala Noodles", quantity: 2 },
      { productId: "prod_23", productName: "Kissan Fresh Tomato Ketchup 500g", quantity: 1 },
    ],
    costTotal: 106,
    regularTotal: 133,
    mrpTotal: 145,
    comboPrice: 122,
    savings: 11,
    estimatedProfit: 16,
  },
  {
    id: "ai_combo_movie_munchies",
    name: "Evening Movie Munchies Combo",
    tag: "Clearance Boost",
    note: "Moves Lay's chips and Mango Juice together before late-December expiry.",
    items: [
      { productId: "prod_03", productName: "Lay's Classic Salted Chips 52g", quantity: 2 },
      { productId: "prod_12", productName: "Real Fruit Power Mango Juice 1L", quantity: 1 },
    ],
    costTotal: 112,
    regularTotal: 150,
    mrpTotal: 155,
    comboPrice: 135,
    savings: 15,
    estimatedProfit: 23,
  },
  {
    id: "ai_combo_coffee_butter",
    name: "Fresh Butter & Coffee Morning Kit",
    tag: "Premium Pairing",
    note: "Helps clear Amul Gold Butter while driving higher coffee jar basket value.",
    items: [
      { productId: "prod_11", productName: "Nescafe Classic Coffee Jar 50g", quantity: 1 },
      { productId: "prod_05", productName: "Amul Gold Pasteurised Butter 100g", quantity: 1 },
    ],
    costTotal: 203,
    regularTotal: 241,
    mrpTotal: 253,
    comboPrice: 225,
    savings: 16,
    estimatedProfit: 22,
  },
  {
    id: "ai_combo_biryani_staples",
    name: "Family Biryani & Kitchen Staples",
    tag: "Weekend Special",
    note: "High-ticket kitchen bundle pairing Basmati Rice with cooking oil.",
    items: [
      { productId: "prod_21", productName: "India Gate Classic Basmati Rice 1kg", quantity: 1 },
      { productId: "prod_08", productName: "Fortune Sunlite Refined Oil 1L", quantity: 1 },
    ],
    costTotal: 250,
    regularTotal: 298,
    mrpTotal: 315,
    comboPrice: 279,
    savings: 19,
    estimatedProfit: 29,
  },
  {
    id: "ai_combo_monthly_roti",
    name: "Monthly Home & Roti Essentials",
    tag: "Top Basket Value",
    note: "Big monthly-grocery saver generating the highest profit per bundle.",
    items: [
      { productId: "prod_07", productName: "Aashirvaad Whole Wheat Atta 5kg", quantity: 1 },
      { productId: "prod_21", productName: "India Gate Classic Basmati Rice 1kg", quantity: 1 },
    ],
    costTotal: 373,
    regularTotal: 443,
    mrpTotal: 460,
    comboPrice: 415,
    savings: 28,
    estimatedProfit: 42,
  },
  {
    id: "ai_combo_home_care",
    name: "Everyday Care & Clean Pack",
    tag: "Cross-Category",
    note: "Pairs daily personal care and kitchen dishwash into one easy refill pack.",
    items: [
      { productId: "prod_14", productName: "Colgate Strong Teeth Toothpaste 100g", quantity: 1 },
      { productId: "prod_15", productName: "Vim Dishwash Gel Lemon 500ml", quantity: 1 },
      { productId: "prod_13", productName: "Dove Cream Beauty Bathing Bar", quantity: 1 },
    ],
    costTotal: 184,
    regularTotal: 227,
    mrpTotal: 237,
    comboPrice: 209,
    savings: 18,
    estimatedProfit: 25,
  },
];

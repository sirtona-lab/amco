// src/data/inventory-data.ts
export type InventorySeed = {
    id: number | null;
    name_am: string;           // የእቃው ዐይነት
    name_en_guess?: string;    // optional English guess
    default_unit_am: string;   // መለኪያ (Amharic)
    default_unit_en: string;   // unit in English (mapped)
    min_qty?: number | null;   // በቁጥር (interpreted here as minimum/threshold)
  };
  
  export const INVENTORY_SEED: InventorySeed[] = [
    { id: 1,  name_am: "ቻይና ቦርድ",         name_en_guess: "China Board",              default_unit_am: "በቁጥር", default_unit_en: "pcs",   min_qty: 25 },
    { id: 2,  name_am: "ፊሸር ቲኒሻ/ባለ 8",    name_en_guess: "Fischer Anchor (small)",   default_unit_am: "በፓኬት", default_unit_en: "pack",  min_qty: 4  },
    { id: 3,  name_am: "ፊሸር ቲኒሻ/ባለ 6",    name_en_guess: "Fischer Anchor (small)",   default_unit_am: "በፓኬት", default_unit_en: "pack",  min_qty: 4  },
    { id: 4,  name_am: "አጅካ ጥቁር",          name_en_guess: "",                          default_unit_am: "በኪሎ", default_unit_en: "kg",    min_qty: 5  },
    { id: 5,  name_am: "አጅካ ቢጫ",            name_en_guess: "",                          default_unit_am: "በኪሎ", default_unit_en: "kg",    min_qty: 5  },
    // 👉 Add more from the Excel as needed...
  ];
  
  export const UNIT_OPTIONS = [
    { am: "በቁጥር", en: "pcs" },
    { am: "በፓኬት", en: "pack" },
    { am: "በሜትር", en: "meter" },
    { am: "በሳኩ",  en: "sack" },
    { am: "በኪሎ",  en: "kg" },
    { am: "በሊትር", en: "liter" },
    { am: "በዶዝ",  en: "dozen" },
    { am: "በድልድይ", en: "bundle" },
    { am: "በቁራጭ", en: "sheet" },
    { am: "በስኒ",  en: "box" },
  ];
  
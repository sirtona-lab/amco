// src/stores/mrStore.ts
import { create } from "zustand";
import type { MaterialRequest } from "../types/mr";

type MRState = {
  list: MaterialRequest[];
  createMR: (mr: MaterialRequest) => void;
};

export const useMRStore = create<MRState>((set) => ({
  list: [],
  createMR: (mr) =>
    set((s) => ({
      list: [mr, ...s.list],
    })),
}));

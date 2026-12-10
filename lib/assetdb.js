import * as sqlite from "./sqlite-store.js";
import * as json from "./store.js";

let chosen = null;

export function backendName() {
  if (!chosen) {
    try {
      sqlite.probe();
      chosen = sqlite;
    } catch {
      chosen = json;
    }
  }
  return chosen === sqlite ? "sqlite" : "json";
}

const pick = () => {
  backendName();
  return chosen;
};

export const loadStore = (...args) => pick().loadStore(...args);
export const saveStore = (...args) => pick().saveStore(...args);
export const upsertAsset = (...args) => pick().upsertAsset(...args);
export const getAsset = (...args) => pick().getAsset(...args);
export const listAssets = (...args) => pick().listAssets(...args);
export const removeAsset = (...args) => pick().removeAsset(...args);
export const storeStats = (...args) => pick().storeStats(...args);
export const searchAssets = (...args) => pick().searchAssets(...args);
export const importFromPrompts = (...args) => pick().importFromPrompts(...args);
export const exportStore = (...args) => pick().exportStore(...args);
export const importStore = (...args) => pick().importStore(...args);
export const hashText = (...args) => pick().hashText(...args);

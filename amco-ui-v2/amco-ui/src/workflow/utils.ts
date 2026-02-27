// src/lib/util.ts
export const uid = (p = "") =>
    (p ? p + "-" : "") + Math.random().toString(36).slice(2, 9);
  
  export const now = () => new Date().toISOString();
  
  export const toDataUrls = async (files: FileList | null): Promise<string[]> => {
    if (!files || files.length === 0) return [];
    const promises = Array.from(files).map(
      (f) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = (e) => reject(e);
          reader.readAsDataURL(f);
        })
    );
    return Promise.all(promises);
  };
  
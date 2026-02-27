import { useRef, useState, useEffect } from "react";

export type ImageValue = { file?: File; url?: string | null };

export default function ImagePicker({
  value, onChange, label="Image"
}: { value?: ImageValue; onChange: (v: ImageValue) => void; label?: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(value?.url || null);

  useEffect(()=> setPreview(value?.url || null), [value?.url]);

  const handle = (f?: File) => {
    if (!f) { onChange({ file: undefined, url: null }); setPreview(null); return; }
    const url = URL.createObjectURL(f);
    onChange({ file: f, url }); setPreview(url);
  };

  return (
    <div className="space-y-1">
      <label className="text-sm font-medium text-gray-700">{label}</label>
      <div className="flex items-center gap-4">
        <div className="h-20 w-20 overflow-hidden rounded-lg border bg-gray-50">
          {preview ? <img src={preview} alt="preview" className="h-full w-full object-cover"/> : (
            <div className="grid h-full w-full place-items-center text-xs text-gray-400">No image</div>
          )}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={()=>inputRef.current?.click()}
            className="rounded-lg bg-gray-200 px-3 py-2 text-sm hover:bg-gray-300">Upload</button>
          {preview && (
            <button type="button" onClick={()=>handle(undefined)}
              className="rounded-lg bg-gray-200 px-3 py-2 text-sm hover:bg-gray-300">Remove</button>
          )}
        </div>
      </div>
      <input ref={inputRef} type="file" accept="image/*" className="hidden"
        onChange={(e)=>handle(e.target.files?.[0])}/>
    </div>
  );
}

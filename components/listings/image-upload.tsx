"use client";

import { useState, useRef, useEffect } from "react";
import { ImagePlus, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  onChange: (files: File[]) => void;
  onRemoveExisting?: (url: string) => void;
  existingImages?: string[];
  maxImages?: number;
};

export function ImageUpload({
  onChange,
  onRemoveExisting,
  existingImages = [],
  maxImages = 5,
}: Props) {
  const [existingUrls, setExistingUrls] = useState<string[]>(existingImages);
  const [newEntries, setNewEntries] = useState<{ file: File; preview: string }[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      newEntries.forEach((e) => URL.revokeObjectURL(e.preview));
    };
  }, [newEntries]);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    const total = existingUrls.length + newEntries.length;
    const remaining = maxImages - total;
    const toAdd = selected.slice(0, remaining);

    const entries = toAdd.map((file) => ({
      file,
      preview: URL.createObjectURL(file),
    }));

    setNewEntries((prev) => [...prev, ...entries]);
    onChange([...newEntries, ...entries].map((e) => e.file));
  };

  const removeExisting = (index: number) => {
    const url = existingUrls[index];
    setExistingUrls((prev) => prev.filter((_, i) => i !== index));
    onRemoveExisting?.(url);
  };

  const removeNew = (index: number) => {
    const entry = newEntries[index];
    URL.revokeObjectURL(entry.preview);
    const updated = newEntries.filter((_, i) => i !== index);
    setNewEntries(updated);
    onChange(updated.map((e) => e.file));
  };

  const totalImages = existingUrls.length + newEntries.length;
  const canAdd = totalImages < maxImages;

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={handleSelect}
      />

      <div className="flex flex-wrap gap-3">
        {existingUrls.map((url, i) => (
          <div key={`existing-${url}`} className="relative group">
            <img
              src={url}
              alt={`Existing ${i + 1}`}
              className="w-24 h-24 object-cover rounded-md border"
            />
            <button
              type="button"
              onClick={() => removeExisting(i)}
              className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}

        {newEntries.map((entry, i) => (
          <div key={`new-${i}`} className="relative group">
            <img
              src={entry.preview}
              alt={`New ${i + 1}`}
              className="w-24 h-24 object-cover rounded-md border"
            />
            <button
              type="button"
              onClick={() => removeNew(i)}
              className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}

        {canAdd && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className={cn(
              "w-24 h-24 rounded-md border-2 border-dashed border-muted-foreground/25",
              "flex flex-col items-center justify-center gap-1 text-muted-foreground",
              "hover:border-primary hover:text-primary transition-colors",
            )}
          >
            <ImagePlus className="h-6 w-6" />
            <span className="text-[10px]">Add Photo</span>
          </button>
        )}
      </div>

      <p className="text-xs text-muted-foreground">
        Upload up to {maxImages} images. First image will be the cover.
      </p>
    </div>
  );
}

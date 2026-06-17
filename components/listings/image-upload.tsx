"use client";

import { useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { ImagePlus, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  onChange: (files: File[]) => void;
  existingImages?: string[];
  maxImages?: number;
};

export function ImageUpload({
  onChange,
  existingImages = [],
  maxImages = 5,
}: Props) {
  const [previews, setPreviews] = useState<string[]>(existingImages);
  const [files, setFiles] = useState<File[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files || []);
    const remaining = maxImages - previews.length - files.length;
    const toAdd = selected.slice(0, remaining);

    const newFiles = [...files, ...toAdd];
    setFiles(newFiles);
    onChange(newFiles);

    const newPreviews = toAdd.map((f) => URL.createObjectURL(f));
    setPreviews((prev) => [...prev, ...newPreviews]);
  };

  const removeImage = (index: number) => {
    const newFiles = files.filter((_, i) => i !== index);
    const newPreviews = previews.filter((_, i) => i !== index);
    setFiles(newFiles);
    setPreviews(newPreviews);
    onChange(newFiles);
  };

  const canAdd = previews.length < maxImages;

  return (
    <div className="space-y-4">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={handleSelect}
      />

      <div className="flex flex-wrap gap-3">
        {previews.map((preview, i) => (
          <div key={i} className="relative group">
            <img
              src={preview}
              alt={`Preview ${i + 1}`}
              className="w-24 h-24 object-cover rounded-md border"
            />
            <button
              type="button"
              onClick={() => removeImage(i)}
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

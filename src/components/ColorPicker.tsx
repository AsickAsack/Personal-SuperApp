import { Check } from "lucide-react";
import { TAG_COLORS, TAG_LABEL, tagSolid, type TagColor } from "@/lib/tagColors";

export function ColorPicker({ value, onChange }: { value: TagColor; onChange: (color: TagColor) => void }) {
  return (
    <div role="radiogroup" aria-label="색" className="flex flex-wrap gap-1.5">
      {TAG_COLORS.map((color) => (
        <button
          key={color}
          type="button"
          role="radio"
          aria-checked={color === value}
          aria-label={TAG_LABEL[color]}
          title={TAG_LABEL[color]}
          onClick={() => onChange(color)}
          style={{ backgroundColor: tagSolid(color) }}
          className="flex size-5.5 items-center justify-center rounded-full text-white outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover"
        >
          {color === value && <Check className="size-3.5" />}
        </button>
      ))}
    </div>
  );
}

import { useState } from "react";
import { MonthGrid } from "@/components/MonthGrid";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDay, today, type Day } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function DatePicker(props: { value: Day; onChange: (day: Day) => void; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${props.label}: ${formatDay(props.value, true)}`}
          className={cn(
            "h-8 rounded-md border border-input px-2 text-left text-sm whitespace-nowrap tabular-nums outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
            props.className,
          )}
        >
          {formatDay(props.value, props.value.slice(0, 4) !== today().slice(0, 4))}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-2">
        <MonthGrid
          value={props.value}
          onSelect={(day) => {
            props.onChange(day);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DayPicker } from "react-day-picker";

import { cn } from "./utils";
import { buttonVariants } from "./button";

function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  ...props
}: React.ComponentProps<typeof DayPicker>) {
  return (
    <DayPicker
      showOutsideDays={showOutsideDays}
      className={cn("p-2.5 sm:p-3", className)}
      classNames={{
        months: "relative flex flex-col sm:flex-row gap-4",
        month: "space-y-3 sm:space-y-4",
        month_caption: "flex justify-center pt-0.5 pb-1 relative items-center h-8",
        caption_label: "text-sm font-medium",
        nav: "absolute w-full flex items-center justify-between z-10 px-1 top-1 left-0 right-0 pointer-events-none",
        button_previous: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100 relative pointer-events-auto",
        ),
        button_next: cn(
          buttonVariants({ variant: "outline" }),
          "h-7 w-7 bg-transparent p-0 opacity-50 hover:opacity-100 relative pointer-events-auto",
        ),
        month_grid: "w-full border-collapse space-y-1",
        weekdays: "flex",
        weekday:
          "text-muted-foreground rounded-md w-8 sm:w-9 font-normal text-[0.75rem] sm:text-[0.8rem] text-center",
        week: "flex w-full mt-1.5 sm:mt-2 gap-0.5 sm:gap-1",
        day: "h-8 w-8 sm:h-9 sm:w-9 p-0 font-normal text-center aria-selected:opacity-100",
        day_button: cn(
          buttonVariants({ variant: "ghost" }),
          "h-8 w-8 sm:h-9 sm:w-9 p-0 font-normal hover:bg-[#C41E3A]/10 hover:text-[#C41E3A] transition-colors",
        ),
        range_start: "day-range-start",
        range_end: "day-range-end",
        selected:
          "bg-[#C41E3A] text-white hover:bg-[#A01830] hover:text-white focus:bg-[#C41E3A] focus:text-white rounded-md",
        today:
          "bg-accent text-accent-foreground border-2 border-[#C41E3A] rounded-md",
        outside:
          "day-outside text-muted-foreground aria-selected:bg-accent/50 aria-selected:text-muted-foreground opacity-50",
        disabled:
          "text-muted-foreground opacity-30 cursor-not-allowed line-through",
        range_middle:
          "aria-selected:bg-accent aria-selected:text-accent-foreground",
        hidden: "invisible",
        ...classNames,
      }}
      components={{
        Chevron: ({ ...props }) => {
          if (props.orientation === "left") {
            return <ChevronLeft className="h-4 w-4" />;
          }
          return <ChevronRight className="h-4 w-4" />;
        },
      }}
      {...props}
    />
  );
}

export { Calendar };

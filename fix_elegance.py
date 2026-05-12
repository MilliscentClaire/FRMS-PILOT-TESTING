import sys

with open('components/CalendarView.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Monthly view by default
content = content.replace("useState<ViewMode>('week')", "useState<ViewMode>('month')")

# 2. Make Monthly view events clickable like Google Calendar
old_event_monthly = """<div
                              key={eventIndex}
                              className="bg-[#C41E3A] text-white text-[10px] px-1.5 py-0.5 rounded truncate"
                              title={`${event.purpose} - ${event.facility}`}
                            >"""

new_event_monthly = """<div
                              key={eventIndex}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedEvent(event);
                                setIsModalOpen(true);
                              }}
                              className="bg-[#C41E3A] hover:bg-rose-700 cursor-pointer text-white text-[10px] px-1.5 py-0.5 rounded truncate transition-colors shadow-sm"
                              title={`${event.purpose} - ${event.facility}`}
                            >"""
content = content.replace(old_event_monthly, new_event_monthly)

# 3. Add subtle reddish black to calendar cards/outlines
content = content.replace('<Card>', '<Card className="border-rose-950/10 shadow-sm shadow-rose-900/5 bg-white/95 backdrop-blur">')
content = content.replace('bg-gray-200 border border-gray-200', 'bg-rose-950/5 border border-rose-950/10')
content = content.replace('border-x border-b border-gray-200', 'border-x border-b border-rose-950/10')
content = content.replace('grid-cols-7 gap-px bg-gray-200', 'grid-cols-7 gap-px bg-rose-950/10')
content = content.replace('grid-cols-8 gap-px bg-gray-200', 'grid-cols-8 gap-px bg-rose-950/10')

with open('components/CalendarView.tsx', 'w', encoding='utf-8') as f:
    f.write(content)

# Now fix Layout.tsx contrast
with open('components/Layout.tsx', 'r', encoding='utf-8') as f:
    layout_content = f.read()

# Soften the black - zinc-900 (#18181b) is standard, let's use zinc-800 (#27272a) and add a reddish tint using a very specific elegant color: #1e1b1b
layout_content = layout_content.replace('bg-zinc-900', 'bg-[#1e1b1e]')
layout_content = layout_content.replace('bg-zinc-800', 'bg-[#2a2426]')
layout_content = layout_content.replace('hover:bg-zinc-800', 'hover:bg-[#2a2426]')
layout_content = layout_content.replace('border-zinc-800', 'border-[#2a2426]')

with open('components/Layout.tsx', 'w', encoding='utf-8') as f:
    f.write(layout_content)


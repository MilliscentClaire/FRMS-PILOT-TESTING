import sys

with open('components/Layout.tsx', 'r', encoding='utf-8') as f:
    content = f.read()

# 1. Hide the scrollbar
content = content.replace(
    'className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden no-scrollbar pb-8"',
    'className="flex flex-col flex-1 overflow-y-auto overflow-x-hidden pb-8 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"'
)

# 2. Compact the tabs
content = content.replace('className="space-y-2 w-full"', 'className="space-y-0.5 w-full"')
content = content.replace('gap-3 py-3 rounded-lg', 'gap-3 py-2.5 rounded-lg')

# 3. Move the collapsible arrow to the middle
content = content.replace(
    'className="absolute -right-3 top-6 bg-zinc-800',
    'className="absolute -right-3 top-1/2 -translate-y-1/2 bg-zinc-800'
)

# Also ensure main scrollbar is less ugly if possible, but the user specifically pointed to the sidebar 
# "it;s a bit okay now but look at the one with the picture... make the scroll button not visible, it makes it look a bit ugly, or just compact all the tabs"
# We're doing both compacting and hiding the scrollbar track on the sidebar!

with open('components/Layout.tsx', 'w', encoding='utf-8') as f:
    f.write(content)
